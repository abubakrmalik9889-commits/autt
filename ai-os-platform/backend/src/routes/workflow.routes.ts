/**
 * Workflow Routes
 * 
 * Handles workflow management and execution.
 */

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { addJob, QUEUE_NAMES } from '@shared/queue/bullmq';

/**
 * Register workflow routes
 */
export const workflowRoutes = async (app: FastifyInstance): Promise<void> => {
  // List workflows
  app.get('/', async (request: FastifyRequest<{
    Querystring: { page?: number; limit?: number; active?: boolean };
  }>, reply: FastifyReply) => {
    const { page = 1, limit = 20, active } = request.query;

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

  // Create workflow
  app.post('/', {
    schema: {
      body: {
        type: 'object',
        required: ['name', 'triggerType', 'steps'],
        properties: {
          name: { type: 'string' },
          description: { type: 'string' },
          triggerType: { type: 'string', enum: ['webhook', 'schedule', 'message', 'email', 'manual', 'event'] },
          triggerConfig: { type: 'object' },
          steps: { type: 'array' },
        },
      },
    },
  }, async (request: FastifyRequest<{
    Body: {
      name: string;
      description?: string;
      triggerType: string;
      triggerConfig?: Record<string, unknown>;
      steps: unknown[];
    };
  }>, reply: FastifyReply) => {
    const tenantId = (request.user as { tenantId: string }).tenantId;
    const userId = (request.user as { userId: string }).userId;

    // In production, save to database
    return reply.status(201).send({
      success: true,
      data: {
        id: 'wf_' + Date.now(),
        ...request.body,
        tenantId,
        createdBy: userId,
        isActive: true,
      },
    });
  });

  // Get workflow
  app.get('/:workflowId', async (request: FastifyRequest<{
    Params: { workflowId: string };
  }>, reply: FastifyReply) => {
    const { workflowId } = request.params;

    // In production, fetch from database
    return reply.send({
      success: true,
      data: {
        id: workflowId,
        name: 'Example Workflow',
        triggerType: 'manual',
        steps: [],
        isActive: true,
      },
    });
  });

  // Execute workflow
  app.post('/:workflowId/execute', async (request: FastifyRequest<{
    Params: { workflowId: string };
    Body: Record<string, unknown>;
  }>, reply: FastifyReply) => {
    const { workflowId } = request.params;
    const tenantId = (request.user as { tenantId: string }).tenantId;
    const userId = (request.user as { userId: string }).userId;

    // Queue workflow execution
    await addJob(QUEUE_NAMES.WORKFLOW, 'execute', {
      tenantId,
      userId,
      workflowId,
      triggerEvent: request.body,
    });

    return reply.send({
      success: true,
      data: { message: 'Workflow execution started' },
    });
  });

  // Get workflow executions
  app.get('/:workflowId/executions', async (request: FastifyRequest<{
    Params: { workflowId: string };
    Querystring: { page?: number; limit?: number };
  }>, reply: FastifyReply) => {
    const { workflowId } = request.params;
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
};
