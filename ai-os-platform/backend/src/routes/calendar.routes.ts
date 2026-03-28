/**
 * Calendar Routes
 * 
 * Handles calendar operations and event management.
 */

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { listEvents, createEvent, findAvailableSlots, parseEventFromNLP } from '@modules/calendar/google-calendar.service';
import { addJob, QUEUE_NAMES } from '@shared/queue/bullmq';

/**
 * Register calendar routes
 */
export const calendarRoutes = async (app: FastifyInstance): Promise<void> => {
  // List connected calendars
  app.get('/accounts', async (request: FastifyRequest, reply: FastifyReply) => {
    return reply.send({
      success: true,
      data: {
        accounts: [
          {
            id: 'cal_123',
            provider: 'google',
            calendarName: 'Primary Calendar',
            timezone: 'UTC',
            status: 'active',
          },
        ],
      },
    });
  });

  // List events
  app.get('/events', async (request: FastifyRequest<{
    Querystring: {
      start?: string;
      end?: string;
      accountId?: string;
    };
  }>, reply: FastifyReply) => {
    const { start, end, accountId } = request.query;

    // In production, fetch from Google Calendar API
    return reply.send({
      success: true,
      data: {
        events: [],
      },
    });
  });

  // Create event
  app.post('/events', {
    schema: {
      body: {
        type: 'object',
        required: ['title', 'startTime', 'endTime'],
        properties: {
          title: { type: 'string' },
          description: { type: 'string' },
          location: { type: 'string' },
          startTime: { type: 'string', format: 'date-time' },
          endTime: { type: 'string', format: 'date-time' },
          attendees: { type: 'array', items: { type: 'string' } },
        },
      },
    },
  }, async (request: FastifyRequest<{
    Body: {
      title: string;
      description?: string;
      location?: string;
      startTime: string;
      endTime: string;
      attendees?: string[];
    };
  }>, reply: FastifyReply) => {
    // Queue event creation
    await addJob(QUEUE_NAMES.CALENDAR, 'create_event', {
      tenantId: (request.user as { tenantId: string }).tenantId,
      userId: (request.user as { userId: string }).userId,
      eventData: request.body,
    });

    return reply.send({
      success: true,
      data: { message: 'Event creation started' },
    });
  });

  // Parse natural language event
  app.post('/parse', {
    schema: {
      body: {
        type: 'object',
        required: ['text'],
        properties: {
          text: { type: 'string' },
        },
      },
    },
  }, async (request: FastifyRequest<{
    Body: { text: string };
  }>, reply: FastifyReply) => {
    const result = await parseEventFromNLP(request.body.text);

    return reply.send({
      success: true,
      data: result,
    });
  });

  // Check availability
  app.get('/availability', async (request: FastifyRequest<{
    Querystring: {
      date: string;
      duration: string;
      accountId?: string;
    };
  }>, reply: FastifyReply) => {
    const { date, duration = '60' } = request.query;

    // In production, check actual availability
    return reply.send({
      success: true,
      data: {
        availableSlots: [
          { start: '09:00', end: '09:30' },
          { start: '10:00', end: '10:30' },
          { start: '14:00', end: '14:30' },
        ],
      },
    });
  });
};
