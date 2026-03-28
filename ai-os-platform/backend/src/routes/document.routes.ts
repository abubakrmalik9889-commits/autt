/**
 * Document Routes
 * 
 * Handles document creation, management, and export.
 */

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import {
  createDocument,
  createDocumentWithAI,
  exportToPDF,
  exportToText,
  listTemplates,
  submitForApproval,
} from '@modules/documents/document.service';
import { addJob, QUEUE_NAMES } from '@shared/queue/bullmq';
import { logger } from '@shared/logger';

/**
 * Register document routes
 */
export const documentRoutes = async (app: FastifyInstance): Promise<void> => {
  // List templates
  app.get('/templates', async (request: FastifyRequest<{
    Querystring: { category?: string };
  }>, reply: FastifyReply) => {
    const tenantId = (request.user as { tenantId: string }).tenantId;
    const templates = await listTemplates(tenantId, request.query);

    return reply.send({
      success: true,
      data: { templates },
    });
  });

  // Get single template
  app.get('/templates/:slug', async (request: FastifyRequest<{
    Params: { slug: string };
  }>, reply: FastifyReply) => {
    const { slug } = request.params;
    const tenantId = (request.user as { tenantId: string }).tenantId;

    return reply.send({
      success: true,
      data: {
        slug,
        name: 'Template Name',
        description: 'Template description',
        variables: [],
      },
    });
  });

  // List documents
  app.get('/', async (request: FastifyRequest<{
    Querystring: {
      page?: number;
      limit?: number;
      status?: string;
    };
  }>, reply: FastifyReply) => {
    const { page = 1, limit = 20, status } = request.query;

    return reply.send({
      success: true,
      data: {
        items: [],
        meta: {
          page,
          limit,
          total: 0,
          totalPages: 0,
        },
      },
    });
  });

  // Create document
  app.post('/', {
    schema: {
      body: {
        type: 'object',
        required: ['templateSlug', 'variables'],
        properties: {
          templateSlug: { type: 'string' },
          variables: { type: 'object' },
          title: { type: 'string' },
        },
      },
    },
  }, async (request: FastifyRequest<{
    Body: {
      templateSlug: string;
      variables: Record<string, unknown>;
      title?: string;
    };
  }>, reply: FastifyReply) => {
    const tenantId = (request.user as { tenantId: string }).tenantId;
    const userId = (request.user as { userId: string }).userId;

    const document = await createDocument({
      tenantId,
      userId,
      templateSlug: request.body.templateSlug,
      variables: request.body.variables,
      title: request.body.title,
    });

    return reply.status(201).send({
      success: true,
      data: { document },
    });
  });

  // Create document with AI
  app.post('/ai-generate', {
    schema: {
      body: {
        type: 'object',
        required: ['templateSlug', 'prompt'],
        properties: {
          templateSlug: { type: 'string' },
          prompt: { type: 'string' },
          variables: { type: 'object' },
        },
      },
    },
  }, async (request: FastifyRequest<{
    Body: {
      templateSlug: string;
      prompt: string;
      variables?: Record<string, unknown>;
    };
  }>, reply: FastifyReply) => {
    const tenantId = (request.user as { tenantId: string }).tenantId;
    const userId = (request.user as { userId: string }).userId;

    await addJob(QUEUE_NAMES.DOCUMENT, 'ai_generate', {
      tenantId,
      userId,
      ...request.body,
    });

    return reply.send({
      success: true,
      data: { message: 'AI document generation started' },
    });
  });

  // Get single document
  app.get('/:documentId', async (request: FastifyRequest<{
    Params: { documentId: string };
  }>, reply: FastifyReply) => {
    const { documentId } = request.params;

    return reply.send({
      success: true,
      data: {
        id: documentId,
        title: 'Document Title',
        content: 'Document content...',
        status: 'draft',
        version: 1,
      },
    });
  });

  // Update document
  app.patch('/:documentId', async (request: FastifyRequest<{
    Params: { documentId: string };
    Body: { content?: string; title?: string };
  }>, reply: FastifyReply) => {
    const { documentId } = request.params;

    return reply.send({
      success: true,
      data: { message: 'Document updated' },
    });
  });

  // Submit for approval
  app.post('/:documentId/approve', async (request: FastifyRequest<{
    Params: { documentId: string };
    Body: { approverId: string; notes?: string };
  }>, reply: FastifyReply) => {
    const { documentId } = request.params;
    const userId = (request.user as { userId: string }).userId;

    const approval = await submitForApproval({
      documentId,
      approverId: request.body.approverId,
      requestedBy: userId,
      notes: request.body.notes,
    });

    return reply.send({
      success: true,
      data: { approval },
    });
  });

  // Export document
  app.get('/:documentId/export', async (request: FastifyRequest<{
    Params: { documentId: string };
    Querystring: { format: 'pdf' | 'txt' };
  }>, reply: FastifyReply) => {
    const { documentId } = request.params;
    const { format = 'pdf' } = request.query;

    const mockDocument = {
      id: documentId,
      tenantId: 'tenant_123',
      createdBy: 'user_123',
      title: 'Example Document',
      content: 'This is the document content...',
      variables: {},
      status: 'approved' as const,
      version: 1,
    };

    if (format === 'pdf') {
      const { buffer, filename } = await exportToPDF(mockDocument);
      
      reply.header('Content-Type', 'application/pdf');
      reply.header('Content-Disposition', `attachment; filename="${filename}"`);
      return reply.send(buffer);
    } else {
      const { buffer, filename } = await exportToText(mockDocument);
      
      reply.header('Content-Type', 'text/plain');
      reply.header('Content-Disposition', `attachment; filename="${filename}"`);
      return reply.send(buffer);
    }
  });
};
