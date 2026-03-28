/**
 * Message Router
 * 
 * Routes incoming WhatsApp messages to appropriate handlers based on
 * intent recognition results. Acts as the central dispatcher for
 * all message processing.
 */

import { logger } from '@shared/logger';
import { cache } from '@shared/cache/redis';
import { addJob, QUEUE_NAMES } from '@shared/queue/bullmq';
import { sendTextMessage, sendInteractiveMessage, markMessageAsRead } from './whatsapp.service';
import { recognizeIntent, IntentResult } from '@modules/ai/intent.service';
import type { WhatsAppMessage, WhatsAppSession, Conversation } from '@types/index';

// Handler registry
interface MessageHandler {
  name: string;
  description: string;
  requiredEntities?: string[];
  handler: (
    message: WhatsAppMessage,
    session: WhatsAppSession,
    intent: IntentResult,
    conversation: Conversation
  ) => Promise<void>;
}

const handlers: Map<string, MessageHandler> = new Map();

/**
 * Register a message handler
 */
export const registerHandler = (intent: string, handler: MessageHandler): void => {
  handlers.set(intent, handler);
  logger.info(`Registered handler for intent: ${intent}`);
};

/**
 * Main message processing entry point
 */
export const processMessage = async (params: {
  phoneNumberId: string;
  from: string;
  messageId: string;
  message: WhatsAppMessage;
  profileName?: string;
  timestamp: number;
  tenantId: string;
}): Promise<void> => {
  const { phoneNumberId, from, messageId, message, profileName, timestamp, tenantId } = params;

  logger.info(`Processing message from ${from}`, {
    messageId,
    type: message.type,
    profileName,
  });

  try {
    // Mark message as read immediately
    await markMessageAsRead(messageId);

    // Get or create session
    const session = await getOrCreateSession(tenantId, from, from, profileName);

    // Get or create conversation
    const conversation = await getOrCreateConversation(tenantId, session, messageId);

    // Extract message content
    const messageContent = extractMessageContent(message);

    // Store message in database
    const storedMessage = await storeMessage({
      tenantId,
      conversationId: conversation.id,
      direction: 'inbound',
      type: message.type,
      content: messageContent,
      waMessageId: messageId,
      metadata: {
        phoneNumberId,
        profileName,
        rawMessage: message,
      },
    });

    // Recognize intent
    const intentResult = await recognizeIntent(messageContent, {
      sessionContext: session.context,
      conversationHistory: await getConversationHistory(conversation.id, 10),
      messageType: message.type,
    });

    // Update message with intent
    await updateMessageIntent(storedMessage.id, intentResult);

    // Route to appropriate handler
    await routeMessage(message, session, intentResult, conversation);

    // Update session last interaction
    await updateSessionInteraction(tenantId, from);

  } catch (error) {
    logger.error('Error processing message', {
      messageId,
      error: error instanceof Error ? error.message : String(error),
    });

    // Send error message to user
    await sendTextMessage(
      from,
      "I'm sorry, I encountered an error processing your message. Please try again."
    );

    throw error;
  }
};

/**
 * Route message to appropriate handler
 */
const routeMessage = async (
  message: WhatsAppMessage,
  session: WhatsAppSession,
  intent: IntentResult,
  conversation: Conversation
): Promise<void> => {
  const handler = handlers.get(intent.intent);

  if (handler) {
    logger.info(`Routing to handler: ${handler.name}`, {
      intent: intent.intent,
      confidence: intent.confidence,
    });

    await handler.handler(message, session, intent, conversation);
  } else {
    // Default handler - use AI to generate response
    await handleDefaultIntent(message, session, intent, conversation);
  }
};

/**
 * Extract message content based on type
 */
const extractMessageContent = (message: WhatsAppMessage): string => {
  switch (message.type) {
    case 'text':
      return message.text?.body || '';
    case 'image':
      return message.image?.caption || '[Image received]';
    case 'document':
      return message.document?.caption || `[Document: ${message.document?.filename}]`;
    case 'audio':
      return '[Audio message received]';
    case 'video':
      return message.video?.caption || '[Video received]';
    case 'location':
      return `[Location: ${message.location?.latitude}, ${message.location?.longitude}]`;
    default:
      return '[Unknown message type]';
  }
};

/**
 * Default intent handler - uses AI for general conversation
 */
const handleDefaultIntent = async (
  message: WhatsAppMessage,
  session: WhatsAppSession,
  intent: IntentResult,
  conversation: Conversation
): Promise<void> => {
  const from = message.from;
  const content = extractMessageContent(message);

  // Generate AI response
  const { generateResponse } = await import('@modules/ai/llm.service');
  
  const response = await generateResponse({
    messages: [
      {
        role: 'system',
        content: `You are an AI assistant for a business automation platform. You help users with:
- Managing emails and communications
- Scheduling meetings and calendar events
- Creating and managing documents
- Accessing knowledge base information

Be helpful, concise, and professional. If you can't help with something, suggest they contact support.`,
      },
      {
        role: 'user',
        content,
      },
    ],
    temperature: 0.7,
  });

  // Send response
  await sendTextMessage(from, response.content);

  // If intent confidence is low, offer help options
  if (intent.confidence < 0.5) {
    await sendInteractiveMessage(from, {
      body: 'Was this helpful? Here are some things I can help with:',
      buttons: [
        { id: 'help_email', title: '📧 Email Help' },
        { id: 'help_calendar', title: '📅 Calendar' },
        { id: 'help_documents', title: '📄 Documents' },
      ],
    });
  }
};

// ============================================
// INTENT HANDLERS
// ============================================

/**
 * Email intent handler
 */
registerHandler('email_query', {
  name: 'Email Handler',
  description: 'Handles email-related queries and actions',
  handler: async (message, session, intent, conversation) => {
    const from = message.from;
    const { generateResponse } = await import('@modules/ai/llm.service');

    // Check if user has connected email
    const hasEmail = await checkUserHasEmail(session.tenantId, session.userId);

    if (!hasEmail) {
      await sendTextMessage(
        from,
        "You haven't connected your email yet. Please connect your Gmail account through the web dashboard to use email features."
      );
      return;
    }

    const action = intent.entities.action as string;

    switch (action) {
      case 'summarize':
        // Queue email summarization job
        await addJob(QUEUE_NAMES.EMAIL, 'summarize_recent_emails', {
          tenantId: session.tenantId,
          userId: session.userId,
          replyTo: from,
        });
        await sendTextMessage(from, 'Fetching and summarizing your recent emails...');
        break;

      case 'reply':
        // Queue AI reply generation
        await addJob(QUEUE_NAMES.EMAIL, 'generate_reply', {
          tenantId: session.tenantId,
          userId: session.userId,
          emailId: intent.entities.emailId,
          replyTo: from,
        });
        await sendTextMessage(from, 'Generating a professional reply...');
        break;

      case 'search':
        await addJob(QUEUE_NAMES.EMAIL, 'search_emails', {
          tenantId: session.tenantId,
          userId: session.userId,
          query: intent.entities.query,
          replyTo: from,
        });
        await sendTextMessage(from, `Searching for emails about "${intent.entities.query}"...`);
        break;

      default:
        // General email help
        await sendInteractiveMessage(from, {
          body: 'What would you like to do with your emails?',
          buttons: [
            { id: 'email_summarize', title: '📋 Summarize Recent' },
            { id: 'email_search', title: '🔍 Search Emails' },
            { id: 'email_priority', title: '⭐ Show Priority' },
          ],
        });
    }
  },
});

/**
 * Calendar intent handler
 */
registerHandler('calendar_query', {
  name: 'Calendar Handler',
  description: 'Handles calendar and scheduling queries',
  handler: async (message, session, intent, conversation) => {
    const from = message.from;
    const action = intent.entities.action as string;

    switch (action) {
      case 'create_event':
        // Extract event details from entities
        const eventDetails = intent.entities.eventDetails as {
          title?: string;
          date?: string;
          time?: string;
          duration?: number;
          attendees?: string[];
        };

        if (eventDetails.title && eventDetails.date) {
          await addJob(QUEUE_NAMES.CALENDAR, 'create_event', {
            tenantId: session.tenantId,
            userId: session.userId,
            eventDetails,
            replyTo: from,
          });
          await sendTextMessage(
            from,
            `Creating event "${eventDetails.title}" for ${eventDetails.date}...`
          );
        } else {
          await sendTextMessage(
            from,
            'I need more details to create the event. Please provide a title and date/time.'
          );
        }
        break;

      case 'list_events':
        const dateRange = intent.entities.dateRange as string || 'today';
        await addJob(QUEUE_NAMES.CALENDAR, 'list_events', {
          tenantId: session.tenantId,
          userId: session.userId,
          dateRange,
          replyTo: from,
        });
        await sendTextMessage(from, `Fetching your events for ${dateRange}...`);
        break;

      case 'availability':
        await addJob(QUEUE_NAMES.CALENDAR, 'check_availability', {
          tenantId: session.tenantId,
          userId: session.userId,
          date: intent.entities.date,
          replyTo: from,
        });
        await sendTextMessage(from, 'Checking your availability...');
        break;

      default:
        await sendInteractiveMessage(from, {
          body: 'What would you like to do with your calendar?',
          buttons: [
            { id: 'cal_today', title: '📅 Today\'s Events' },
            { id: 'cal_create', title: '➕ Create Event' },
            { id: 'cal_avail', title: '✅ Check Availability' },
          ],
        });
    }
  },
});

/**
 * Document intent handler
 */
registerHandler('document_query', {
  name: 'Document Handler',
  description: 'Handles document creation and management',
  handler: async (message, session, intent, conversation) => {
    const from = message.from;
    const action = intent.entities.action as string;

    switch (action) {
      case 'create':
        const template = intent.entities.template as string;
        const variables = intent.entities.variables as Record<string, string>;

        await addJob(QUEUE_NAMES.DOCUMENT, 'create_document', {
          tenantId: session.tenantId,
          userId: session.userId,
          template,
          variables,
          replyTo: from,
        });
        await sendTextMessage(from, `Creating document using template "${template}"...`);
        break;

      case 'list_templates':
        await addJob(QUEUE_NAMES.DOCUMENT, 'list_templates', {
          tenantId: session.tenantId,
          userId: session.userId,
          replyTo: from,
        });
        await sendTextMessage(from, 'Fetching available document templates...');
        break;

      case 'status':
        await addJob(QUEUE_NAMES.DOCUMENT, 'document_status', {
          tenantId: session.tenantId,
          userId: session.userId,
          documentId: intent.entities.documentId,
          replyTo: from,
        });
        await sendTextMessage(from, 'Checking document status...');
        break;

      default:
        await sendInteractiveMessage(from, {
          body: 'What would you like to do with documents?',
          buttons: [
            { id: 'doc_create', title: '📝 Create Document' },
            { id: 'doc_templates', title: '📋 View Templates' },
            { id: 'doc_pending', title: '⏳ Pending Approvals' },
          ],
        });
    }
  },
});

/**
 * Knowledge base intent handler
 */
registerHandler('knowledge_query', {
  name: 'Knowledge Handler',
  description: 'Handles knowledge base queries',
  handler: async (message, session, intent, conversation) => {
    const from = message.from;
    const query = intent.entities.query as string;

    await addJob(QUEUE_NAMES.KNOWLEDGE, 'query_knowledge', {
      tenantId: session.tenantId,
      userId: session.userId,
      query,
      collectionIds: intent.entities.collectionIds,
      replyTo: from,
    });

    await sendTextMessage(from, 'Searching our knowledge base for an answer...');
  },
});

/**
 * Help intent handler
 */
registerHandler('help_request', {
  name: 'Help Handler',
  description: 'Provides help and guidance',
  handler: async (message, session, intent, conversation) => {
    const from = message.from;

    await sendInteractiveMessage(from, {
      header: '🤖 AI Operating System',
      body: `Hello ${session.profileName || 'there'}! I'm your AI assistant. Here's what I can help you with:`,
      footer: 'Select an option below:',
      buttons: [
        { id: 'menu_email', title: '📧 Email' },
        { id: 'menu_calendar', title: '📅 Calendar' },
        { id: 'menu_documents', title: '📄 Documents' },
      ],
    });
  },
});

// ============================================
// HELPER FUNCTIONS
// ============================================

async function getOrCreateSession(
  tenantId: string,
  phoneNumber: string,
  waId: string,
  profileName?: string
): Promise<WhatsAppSession> {
  const { getOrCreateSession: getSession } = await import('./whatsapp.service');
  return getSession(tenantId, phoneNumber, waId, profileName);
}

async function getOrCreateConversation(
  tenantId: string,
  session: WhatsAppSession,
  messageId: string
): Promise<Conversation> {
  // In production, fetch from database
  // For now, return a mock conversation
  return {
    id: `conv_${Date.now()}`,
    tenantId,
    whatsappSessionId: session.id,
    type: 'whatsapp',
    status: 'active',
    context: {},
    metadata: {},
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

async function storeMessage(params: {
  tenantId: string;
  conversationId: string;
  direction: 'inbound' | 'outbound';
  type: string;
  content: string;
  waMessageId?: string;
  metadata?: Record<string, unknown>;
}): Promise<Message> {
  // In production, store in database
  // For now, return a mock message
  return {
    id: `msg_${Date.now()}`,
    tenantId: params.tenantId,
    conversationId: params.conversationId,
    direction: params.direction,
    type: params.type as Message['type'],
    content: params.content,
    waMessageId: params.waMessageId,
    entities: {},
    actions: [],
    status: 'delivered',
    createdAt: new Date(),
  } as Message;
}

async function updateMessageIntent(
  messageId: string,
  intent: IntentResult
): Promise<void> {
  // In production, update in database
  logger.debug(`Updated message ${messageId} with intent: ${intent.intent}`);
}

async function getConversationHistory(
  conversationId: string,
  limit: number
): Promise<Array<{ role: string; content: string }>> {
  // In production, fetch from database
  return [];
}

async function updateSessionInteraction(
  tenantId: string,
  phoneNumber: string
): Promise<void> {
  const cacheKey = `whatsapp:session:${tenantId}:${phoneNumber}`;
  const session = await cache.get<WhatsAppSession>(cacheKey);
  
  if (session) {
    session.lastInteractionAt = new Date();
    await cache.set(cacheKey, session, 3600);
  }
}

async function checkUserHasEmail(
  tenantId: string,
  userId?: string
): Promise<boolean> {
  if (!userId) return false;
  // In production, check database
  return true;
}
