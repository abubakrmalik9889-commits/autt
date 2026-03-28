/**
 * Admin Routes
 * 
 * Administrative endpoints for system management.
 */

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { getAllQueueMetrics } from '@shared/queue/bullmq';
import { checkDatabaseHealth } from '@shared/database/connection';
import { checkRedisHealth } from '@shared/cache/redis';
import { getUsageStats } from '@modules/ai/llm.service';
import { ForbiddenError } from '@shared/errors';

/**
 * Register admin routes
 */
export const adminRoutes = async (app: FastifyInstance): Promise<void> => {
  // Admin middleware - check for admin role
  app.addHook('onRequest', async (request, reply) => {
    const user = request.user as { roles?: string[] };
    
    if (!user?.roles?.includes('admin')) {
      throw new ForbiddenError('Admin access required');
    }
  });

  // Dashboard stats
  app.get('/dashboard', async (request: FastifyRequest, reply: FastifyReply) => {
    const [queueMetrics, dbHealth, redisHealth] = await Promise.all([
      getAllQueueMetrics(),
      checkDatabaseHealth(),
      checkRedisHealth(),
    ]);

    return reply.send({
      success: true,
      data: {
        queues: queueMetrics,
        database: dbHealth,
        redis: redisHealth,
        ai: getUsageStats(),
      },
    });
  });

  // Queue management
  app.get('/queues', async (request: FastifyRequest, reply: FastifyReply) => {
    const metrics = await getAllQueueMetrics();

    return reply.send({
      success: true,
      data: { queues: metrics },
    });
  });

  // User management
  app.get('/users', async (request: FastifyRequest<{
    Querystring: { page?: number; limit?: number; tenantId?: string };
  }>, reply: FastifyReply) => {
    const { page = 1, limit = 20, tenantId } = request.query;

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

  // Tenant management
  app.get('/tenants', async (request: FastifyRequest<{
    Querystring: { page?: number; limit?: number };
  }>, reply: FastifyReply) => {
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

  // System settings
  app.get('/settings', async (request: FastifyRequest, reply: FastifyReply) => {
    return reply.send({
      success: true,
      data: {
        settings: {
          enableWhatsapp: true,
          enableEmailSync: true,
          enableCalendarSync: true,
          enableDocumentAi: true,
          enableKnowledgeBase: true,
        },
      },
    });
  });

  // Update settings
  app.patch('/settings', async (request: FastifyRequest<{
    Body: Record<string, unknown>;
  }>, reply: FastifyReply) => {
    // In production, update in database
    return reply.send({
      success: true,
      data: { message: 'Settings updated' },
    });
  });

  // Audit logs
  app.get('/audit-logs', async (request: FastifyRequest<{
    Querystring: { page?: number; limit?: number; entityType?: string };
  }>, reply: FastifyReply) => {
    const { page = 1, limit = 50, entityType } = request.query;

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
};
