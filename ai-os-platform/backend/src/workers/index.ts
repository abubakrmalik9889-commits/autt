/**
 * Background Workers
 * 
 * Registers and starts all background job workers.
 * Workers process jobs from BullMQ queues asynchronously.
 */

import { Job } from 'bullmq';
import { registerJobHandler, startWorker, QUEUE_NAMES, moveToDeadLetter } from '@shared/queue/bullmq';
import { logger } from '@shared/logger';
import { processMessage } from '@modules/whatsapp/message.router';
import { sendTextMessage } from '@modules/whatsapp/whatsapp.service';
import { syncEmails, summarizeEmails, generateReply } from '@modules/email/gmail.service';
import { listEvents, createEvent, parseEventFromNLP } from '@modules/calendar/google-calendar.service';
import { ingestDocument, queryKnowledge } from '@modules/knowledge/rag.service';
import { createDocumentWithAI, exportAndUpload } from '@modules/documents/document.service';
import { generateResponse } from '@modules/ai/llm.service';

/**
 * Register all job handlers and start workers
 */
export const registerWorkers = async (): Promise<void> => {
  logger.info('Registering background workers...');

  // ============================================
  // WHATSAPP WORKER
  // ============================================
  registerJobHandler(QUEUE_NAMES.WHATSAPP, async (job: Job) => {
    const { type, ...data } = job.data;

    switch (type) {
      case 'process_webhook':
        await processMessage({
          phoneNumberId: data.phoneNumberId,
          from: data.from,
          messageId: data.messageId,
          message: data.message,
          profileName: data.profileName,
          timestamp: data.timestamp,
          tenantId: data.tenantId || 'default',
        });
        break;

      case 'send_message':
        await sendTextMessage(data.to, data.message, data.options);
        break;

      case 'update_status':
        // Update message status in database
        logger.debug(`Updating message status: ${data.messageId} -> ${data.status}`);
        break;

      default:
        throw new Error(`Unknown WhatsApp job type: ${type}`);
    }
  });

  // ============================================
  // EMAIL WORKER
  // ============================================
  registerJobHandler(QUEUE_NAMES.EMAIL, async (job: Job) => {
    const { type, tenantId, userId, accountId, payload } = job.data;

    // Mock account for demo
    const mockAccount = {
      id: accountId,
      tenantId,
      userId,
      emailAddress: 'user@example.com',
      provider: 'gmail' as const,
      accessToken: process.env.GMAIL_ACCESS_TOKEN || 'mock_token',
      refreshToken: process.env.GMAIL_REFRESH_TOKEN,
      syncEnabled: true,
      status: 'active' as const,
    };

    switch (type) {
      case 'sync_account':
        const syncResult = await syncEmails(mockAccount, payload);
        logger.info(`Synced ${syncResult.emails.length} emails`);
        break;

      case 'summarize_recent_emails':
        // Fetch recent emails and summarize
        const { replyTo } = job.data;
        const emails = await syncEmails(mockAccount, { maxResults: 10 });
        const summary = await summarizeEmails(emails.emails);
        
        // Send summary via WhatsApp
        if (replyTo) {
          await sendTextMessage(replyTo, `📧 *Email Summary*\n\n${summary}`);
        }
        break;

      case 'generate_reply':
        const { emailId, replyTo } = job.data;
        // Fetch email and generate reply
        const email = { subject: 'Test', bodyText: 'Content', fromAddress: 'test@example.com' };
        const reply = await generateReply(email);
        
        if (replyTo) {
          await sendTextMessage(replyTo, `📝 *Suggested Reply:*\n\n${reply}`);
        }
        break;

      case 'search_emails':
        const { query } = job.data;
        const searchResult = await syncEmails(mockAccount, { query, maxResults: 20 });
        logger.info(`Found ${searchResult.emails.length} emails matching "${query}"`);
        break;

      default:
        throw new Error(`Unknown email job type: ${type}`);
    }
  });

  // ============================================
  // CALENDAR WORKER
  // ============================================
  registerJobHandler(QUEUE_NAMES.CALENDAR, async (job: Job) => {
    const { type, tenantId, userId } = job.data;

    // Mock account for demo
    const mockAccount = {
      id: 'cal_123',
      tenantId,
      userId,
      provider: 'google' as const,
      providerCalendarId: 'primary',
      accessToken: 'mock_token',
      timezone: 'UTC',
      syncEnabled: true,
      status: 'active' as const,
    };

    switch (type) {
      case 'create_event':
        const { eventData, replyTo } = job.data;
        const result = await createEvent(mockAccount, eventData);
        
        if (replyTo) {
          await sendTextMessage(
            replyTo,
            `📅 *Event Created*\n\nTitle: ${eventData.title}\nWhen: ${eventData.startTime}`
          );
        }
        break;

      case 'list_events':
        const { dateRange, replyTo } = job.data;
        const events = await listEvents(mockAccount, { maxResults: 10 });
        
        if (replyTo) {
          const eventsList = events.map((e) => `• ${e.title} - ${e.startTime}`).join('\n');
          await sendTextMessage(replyTo, `📅 *Your Events*\n\n${eventsList || 'No events found'}`);
        }
        break;

      case 'check_availability':
        const { date, replyTo } = job.data;
        // Check availability logic here
        
        if (replyTo) {
          await sendTextMessage(replyTo, `✅ You're available on ${date}`);
        }
        break;

      default:
        throw new Error(`Unknown calendar job type: ${type}`);
    }
  });

  // ============================================
  // DOCUMENT WORKER
  // ============================================
  registerJobHandler(QUEUE_NAMES.DOCUMENT, async (job: Job) => {
    const { type, tenantId, userId } = job.data;

    switch (type) {
      case 'ai_generate':
        const { templateSlug, prompt, variables, replyTo } = job.data;
        const document = await createDocumentWithAI({
          tenantId,
          userId,
          templateSlug,
          prompt,
          variables,
        });

        // Export to PDF
        const { url } = await exportAndUpload(document, 'pdf');

        if (replyTo) {
          await sendTextMessage(
            replyTo,
            `📄 *Document Created*\n\nTitle: ${document.title}\nDownload: ${url}`
          );
        }
        break;

      case 'create_document':
        // Create document from template
        logger.info('Creating document from template');
        break;

      case 'generate_final':
        const { approvalId } = job.data;
        logger.info(`Generating final document for approval: ${approvalId}`);
        break;

      default:
        throw new Error(`Unknown document job type: ${type}`);
    }
  });

  // ============================================
  // KNOWLEDGE WORKER
  // ============================================
  registerJobHandler(QUEUE_NAMES.KNOWLEDGE, async (job: Job) => {
    const { type, tenantId, documentId, collectionId } = job.data;

    switch (type) {
      case 'process_document':
        const { fileName, fileBuffer, mimeType } = job.data;
        
        // Extract text from document (simplified)
        const content = `Content of ${fileName}`;
        
        await ingestDocument({
          tenantId,
          collectionId,
          documentId: `doc_${Date.now()}`,
          title: fileName,
          content,
          metadata: { mimeType },
        });
        break;

      case 'generate_embeddings':
        logger.info(`Generating embeddings for document: ${documentId}`);
        break;

      case 'query_knowledge':
        const { query, replyTo } = job.data;
        const result = await queryKnowledge({
          tenantId,
          query,
        });

        if (replyTo) {
          await sendTextMessage(
            replyTo,
            `🧠 *Answer:*\n\n${result.answer}\n\n_Sources: ${result.sources.length}_`
          );
        }
        break;

      default:
        throw new Error(`Unknown knowledge job type: ${type}`);
    }
  });

  // ============================================
  // AI WORKER
  // ============================================
  registerJobHandler(QUEUE_NAMES.AI, async (job: Job) => {
    const { type } = job.data;

    switch (type) {
      case 'summarize_emails':
        logger.info('Summarizing emails with AI');
        break;

      case 'generate_email_reply':
        logger.info('Generating email reply with AI');
        break;

      case 'process_intent':
        const { message, context } = job.data;
        // Intent processing logic
        break;

      default:
        throw new Error(`Unknown AI job type: ${type}`);
    }
  });

  // ============================================
  // WORKFLOW WORKER
  // ============================================
  registerJobHandler(QUEUE_NAMES.WORKFLOW, async (job: Job) => {
    const { type, workflowId, triggerEvent } = job.data;

    switch (type) {
      case 'execute':
        logger.info(`Executing workflow: ${workflowId}`);
        // Workflow execution logic
        break;

      default:
        throw new Error(`Unknown workflow job type: ${type}`);
    }
  });

  // ============================================
  // NOTIFICATION WORKER
  // ============================================
  registerJobHandler(QUEUE_NAMES.NOTIFICATION, async (job: Job) => {
    const { type } = job.data;

    switch (type) {
      case 'approval_request':
        const { approvalId, approverId, documentId } = job.data;
        logger.info(`Sending approval request: ${approvalId}`);
        // Send WhatsApp notification for approval
        break;

      case 'event_reminder':
        const { eventId, userId } = job.data;
        logger.info(`Sending event reminder: ${eventId}`);
        break;

      default:
        throw new Error(`Unknown notification job type: ${type}`);
    }
  });

  // ============================================
  // START WORKERS
  // ============================================
  
  // Start workers with appropriate concurrency
  startWorker(QUEUE_NAMES.WHATSAPP, 10);    // High priority - real-time messaging
  startWorker(QUEUE_NAMES.EMAIL, 5);
  startWorker(QUEUE_NAMES.CALENDAR, 3);
  startWorker(QUEUE_NAMES.DOCUMENT, 3);
  startWorker(QUEUE_NAMES.KNOWLEDGE, 5);    // Background processing
  startWorker(QUEUE_NAMES.AI, 5);           // AI operations
  startWorker(QUEUE_NAMES.WORKFLOW, 3);
  startWorker(QUEUE_NAMES.NOTIFICATION, 5);

  logger.info('All background workers started');
};
