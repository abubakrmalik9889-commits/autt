/**
 * WhatsApp Webhook Handler
 * 
 * Handles incoming webhooks from Meta WhatsApp Business API.
 * Implements verification, message processing, and status updates.
 * 
 * Security:
 * - Signature verification using app secret
 * - Rate limiting per phone number
 * - Idempotency via message ID tracking
 */

import { FastifyRequest, FastifyReply } from 'fastify';
import crypto from 'crypto';
import { config } from '@config/index';
import { logger } from '@shared/logger';
import { cache, rateLimiter } from '@shared/cache/redis';
import { addJob, QUEUE_NAMES } from '@shared/queue/bullmq';
import {
  BadRequestError,
  UnauthorizedError,
  RateLimitError,
} from '@shared/errors';
import type {
  WhatsAppWebhookEntry,
  WhatsAppWebhookChange,
  WhatsAppWebhookValue,
  WhatsAppMessage,
  WhatsAppStatus,
} from '@types/index';

// Webhook verification token
const VERIFY_TOKEN = config.whatsappWebhookVerifyToken;
const APP_SECRET = config.whatsappAppSecret;

/**
 * Verify webhook signature from Meta
 */
const verifySignature = (body: string, signature: string): boolean => {
  if (!APP_SECRET) {
    logger.warn('WhatsApp app secret not configured, skipping signature verification');
    return true;
  }

  const expectedSignature = crypto
    .createHmac('sha256', APP_SECRET)
    .update(body, 'utf8')
    .digest('hex');

  return crypto.timingSafeEqual(
    Buffer.from(signature),
    Buffer.from(expectedSignature)
  );
};

/**
 * Handle webhook verification (GET request)
 * Meta sends this to verify the webhook endpoint
 */
export const handleWebhookVerification = async (
  request: FastifyRequest<{
    Querystring: {
      'hub.mode': string;
      'hub.verify_token': string;
      'hub.challenge': string;
    };
  }>,
  reply: FastifyReply
): Promise<FastifyReply> => {
  const mode = request.query['hub.mode'];
  const token = request.query['hub.verify_token'];
  const challenge = request.query['hub.challenge'];

  logger.debug('Webhook verification request', { mode, token });

  // Check mode and token
  if (mode === 'subscribe' && token === VERIFY_TOKEN) {
    logger.info('Webhook verified successfully');
    return reply.status(200).send(challenge);
  }

  logger.error('Webhook verification failed', { mode, token });
  return reply.status(403).send({ error: 'Verification failed' });
};

/**
 * Handle incoming webhook events (POST request)
 */
export const handleWebhookEvent = async (
  request: FastifyRequest,
  reply: FastifyReply
): Promise<FastifyReply> => {
  const startTime = Date.now();
  const signature = request.headers['x-hub-signature-256'] as string;

  // Verify signature in production
  if (config.nodeEnv === 'production' && signature) {
    const body = JSON.stringify(request.body);
    const isValid = verifySignature(body, signature.replace('sha256=', ''));
    
    if (!isValid) {
      logger.error('Invalid webhook signature');
      throw new UnauthorizedError('Invalid signature');
    }
  }

  const body = request.body as { object: string; entry: WhatsAppWebhookEntry[] };

  // Validate webhook payload
  if (body.object !== 'whatsapp_business_account') {
    throw new BadRequestError('Invalid webhook object type');
  }

  // Process each entry
  for (const entry of body.entry) {
    for (const change of entry.changes) {
      await processWebhookChange(change);
    }
  }

  const duration = Date.now() - startTime;
  logger.debug(`Webhook processed in ${duration}ms`);

  // Always return 200 to Meta to prevent retries
  return reply.status(200).send({ success: true });
};

/**
 * Process individual webhook change
 */
const processWebhookChange = async (
  change: WhatsAppWebhookChange
): Promise<void> => {
  const value = change.value;

  try {
    // Process messages
    if (value.messages && value.messages.length > 0) {
      for (const message of value.messages) {
        await processIncomingMessage(value, message);
      }
    }

    // Process status updates
    if (value.statuses && value.statuses.length > 0) {
      for (const status of value.statuses) {
        await processStatusUpdate(value, status);
      }
    }
  } catch (error) {
    logger.error('Error processing webhook change', {
      error: error instanceof Error ? error.message : String(error),
      change,
    });
    // Don't throw - we don't want to fail the entire webhook
  }
};

/**
 * Process incoming WhatsApp message
 */
const processIncomingMessage = async (
  value: WhatsAppWebhookValue,
  message: WhatsAppMessage
): Promise<void> => {
  const phoneNumberId = value.metadata.phone_number_id;
  const from = message.from;
  const messageId = message.id;

  // Check for duplicate message (idempotency)
  const processedKey = `whatsapp:processed:${messageId}`;
  const isProcessed = await cache.exists(processedKey);
  
  if (isProcessed) {
    logger.debug(`Message ${messageId} already processed, skipping`);
    return;
  }

  // Rate limiting per phone number
  const rateLimitKey = `whatsapp:ratelimit:${from}`;
  const rateLimit = await rateLimiter.isAllowed(rateLimitKey, 60, 60); // 60 messages per minute
  
  if (!rateLimit.allowed) {
    logger.warn(`Rate limit exceeded for ${from}`);
    throw new RateLimitError(rateLimit.resetTime - Date.now());
  }

  // Mark message as processed
  await cache.set(processedKey, true, 86400); // 24 hours

  // Extract contact info
  const contact = value.contacts?.[0];
  const profileName = contact?.profile.name;

  // Queue message for processing
  await addJob(QUEUE_NAMES.WHATSAPP, 'process_incoming_message', {
    type: 'process_webhook',
    phoneNumberId,
    from,
    messageId,
    message,
    profileName,
    timestamp: parseInt(message.timestamp) * 1000,
  }, {
    priority: 1, // Highest priority
    jobId: `msg:${messageId}`, // Idempotent job ID
  });

  logger.info(`Incoming message queued`, {
    messageId,
    from,
    type: message.type,
    profileName,
  });
};

/**
 * Process message status update
 */
const processStatusUpdate = async (
  value: WhatsAppWebhookValue,
  status: WhatsAppStatus
): Promise<void> => {
  const messageId = status.id;
  const newStatus = status.status;
  const recipientId = status.recipient_id;

  // Queue status update
  await addJob(QUEUE_NAMES.WHATSAPP, 'update_message_status', {
    type: 'update_status',
    messageId,
    status: newStatus,
    recipientId,
    timestamp: parseInt(status.timestamp) * 1000,
    conversation: status.conversation,
    errors: status.errors,
  }, {
    priority: 2,
  });

  logger.debug(`Status update queued`, {
    messageId,
    status: newStatus,
    recipientId,
  });
};

/**
 * Webhook health check
 */
export const checkWebhookHealth = async (): Promise<{
  healthy: boolean;
  lastWebhookReceived?: Date;
  messagesProcessed24h: number;
}> => {
  const lastWebhookKey = 'whatsapp:last_webhook';
  const lastWebhook = await cache.get<number>(lastWebhookKey);
  
  // Count processed messages (simplified - in production use metrics)
  const messagesProcessed24h = 0; // Would come from metrics

  return {
    healthy: !!lastWebhook && Date.now() - lastWebhook < 300000, // 5 minutes
    lastWebhookReceived: lastWebhook ? new Date(lastWebhook) : undefined,
    messagesProcessed24h,
  };
};
