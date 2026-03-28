/**
 * Knowledge Base Routes
 * 
 * Handles knowledge collection and document management.
 */

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { queryKnowledge, createCollection, deleteDocument } from '@modules/knowledge/rag.service';
import { addJob, QUEUE_NAMES } from '@shared/queue/bullmq';
import { logger } from '@shared/logger';

/**
 * Register knowledge base routes
 */
export const knowledgeRoutes = async (app: FastifyInstance): Promise<void> => {
  // List collections
  app.get('/collections', async (request: FastifyRequest, reply: FastifyReply) => {
    const tenantId = (request.user as { tenantId: string }).tenantId;

    // In production, fetch from database
    return reply.send({
      success: true,
      data: {
        collections: [
          {
            id: 'coll_123',
            name: 'General Knowledge',
            description: 'Company policies and procedures',
            documentCount: 15,
            totalChunks: 150,
          },
        ],
      },
    });
  });

  // Create collection
  app.post('/collections', {
    schema: {
      body: {
        type: 'object',
        required: ['name', 'slug'],
        properties: {
          name: { type: 'string' },
          description: { type: 'string' },
          slug: { type: 'string' },
          config: { type: 'object' },
        },
      },
    },
  }, async (request: FastifyRequest<{
    Body: {
      name: string;
      description?: string;
      slug: string;
      config?: Record<string, unknown>;
    };
  }>, reply: FastifyReply) => {
    const tenantId = (request.user as { tenantId: string }).tenantId;
    const userId = (request.user as { userId: string }).userId;

    const collection = await createCollection({
      tenantId,
      createdBy: userId,
      ...request.body,
    });

    return reply.status(201).send({
      success: true,
      data: { collection },
    });
  });

  // Get collection
  app.get('/collections/:collectionId', async (request: FastifyRequest<{
    Params: { collectionId: string };
  }>, reply: FastifyReply) => {
    const { collectionId } = request.params;

    // In production, fetch from database
    return reply.send({
      success: true,
      data: {
        id: collectionId,
        name: 'Collection Name',
        description: 'Description',
        documentCount: 10,
        totalChunks: 100,
      },
    });
  });

  // List documents in collection
  app.get('/collections/:collectionId/documents', async (request: FastifyRequest<{
    Params: { collectionId: string };
    Querystring: { page?: number; limit?: number };
  }>, reply: FastifyReply) => {
    const { collectionId } = request.params;
    const { page = 1, limit = 20 } = request.query;

    // In production, fetch from database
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

  // Upload document
  app.post('/collections/:collectionId/documents', async (request: FastifyRequest<{
    Params: { collectionId: string };
  }>, reply: FastifyReply) => {
    const { collectionId } = request.params;
    const tenantId = (request.user as { tenantId: string }).tenantId;
    const userId = (request.user as { userId: string }).userId;

    // Handle file upload
    const data = await request.file();
    
    if (!data) {
      return reply.status(400).send({
        success: false,
        error: { code: 'NO_FILE', message: 'No file uploaded' },
      });
    }

    const buffer = await data.toBuffer();

    // Queue document processing
    await addJob(QUEUE_NAMES.KNOWLEDGE, 'process_document', {
      tenantId,
      userId,
      collectionId,
      fileName: data.filename,
      fileBuffer: buffer.toString('base64'),
      mimeType: data.mimetype,
    });

    return reply.send({
      success: true,
      data: { message: 'Document upload started' },
    });
  });

  // Delete document
  app.delete('/documents/:documentId', async (request: FastifyRequest<{
    Params: { documentId: string };
  }>, reply: FastifyReply) => {
    const { documentId } = request.params;
    const tenantId = (request.user as { tenantId: string }).tenantId;

    await deleteDocument(tenantId, documentId);

    return reply.send({
      success: true,
      data: { message: 'Document deleted' },
    });
  });

  // Query knowledge base
  app.post('/query', {
    schema: {
      body: {
        type: 'object',
        required: ['query'],
        properties: {
          query: { type: 'string' },
          collectionIds: { type: 'array', items: { type: 'string' } },
          topK: { type: 'number', default: 5 },
        },
      },
    },
  }, async (request: FastifyRequest<{
    Body: {
      query: string;
      collectionIds?: string[];
      topK?: number;
    };
  }>, reply: FastifyReply) => {
    const tenantId = (request.user as { tenantId: string }).tenantId;
    const userId = (request.user as { userId: string }).userId;

    const result = await queryKnowledge({
      tenantId,
      userId,
      ...request.body,
    });

    return reply.send({
      success: true,
      data: result,
    });
  });

  // Get query stats
  app.get('/stats', async (request: FastifyRequest, reply: FastifyReply) => {
    return reply.send({
      success: true,
      data: {
        totalQueries: 0,
        avgLatencyMs: 0,
        satisfactionRate: 0,
        topQueries: [],
      },
    });
  });
};
