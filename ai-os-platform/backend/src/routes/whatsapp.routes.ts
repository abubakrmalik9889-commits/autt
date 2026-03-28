/**
 * WhatsApp Routes
 * 
 * Handles WhatsApp webhook endpoints and message management.
 */

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { handleWebhookVerification, handleWebhookEvent } from '@modules/whatsapp/webhook.handler';
import { sendTextMessage, sendTemplateMessage } from '@modules/whatsapp/whatsapp.service';
import { logger } from '@shared/logger';

/**
 * Register WhatsApp routes
 */
export const whatsappRoutes = async (app: FastifyInstance): Promise<void> => {
  // Webhook verification (GET) - for Meta verification
  app.get('/webhook', async (request: FastifyRequest, reply: FastifyReply) => {
    return handleWebhookVerification(request, reply);
  });

  // Webhook events (POST) - for receiving messages
  app.post('/webhook', async (request: FastifyRequest, reply: FastifyReply) => {
    return handleWebhookEvent(request, reply);
  });

  // Send message (protected route)
  app.post('/send', {
    schema: {
      description: 'Send WhatsApp message',
      tags: ['WhatsApp'],
      body: {
        type: 'object',
        required: ['to', 'message'],
        properties: {
          to: { type: 'string', description: 'Recipient phone number' },
          message: { type: 'string', description: 'Message text' },
          type: { type: 'string', enum: ['text', 'template'], default: 'text' },
          templateName: { type: 'string' },
        },
      },
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: {
              type: 'object',
              properties: {
                messageId: { type: 'string' },
                status: { type: 'string' },
              },
            },
          },
        },
      },
    },
  }, async (request: FastifyRequest<{
    Body: {
      to: string;
      message: string;
      type?: 'text' | 'template';
      templateName?: string;
    };
  }>, reply: FastifyReply) => {
    const { to, message, type, templateName } = request.body;

    try {
      let result;

      if (type === 'template' && templateName) {
        result = await sendTemplateMessage(to, templateName);
      } else {
        result = await sendTextMessage(to, message);
      }

      return reply.send({
        success: true,
        data: result,
      });
    } catch (error) {
      logger.error('Failed to send WhatsApp message', { error });
      return reply.status(500).send({
        success: false,
        error: {
          code: 'SEND_FAILED',
          message: error instanceof Error ? error.message : 'Failed to send message',
        },
      });
    }
  });

  // Get session info
  app.get('/sessions/:phoneNumber', async (request: FastifyRequest<{
    Params: { phoneNumber: string };
  }>, reply: FastifyReply) => {
    // In production, fetch from database
    return reply.send({
      success: true,
      data: {
        phoneNumber: request.params.phoneNumber,
        status: 'active',
      },
    });
  });
};
