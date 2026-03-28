/**
 * API Routes Registration
 * 
 * Central router that registers all API routes.
 * Organized by domain for maintainability.
 */

import { FastifyInstance } from 'fastify';
import { config } from '@config/index';

// Import route modules
import { authRoutes } from './auth.routes';
import { whatsappRoutes } from './whatsapp.routes';
import { emailRoutes } from './email.routes';
import { calendarRoutes } from './calendar.routes';
import { documentRoutes } from './document.routes';
import { knowledgeRoutes } from './knowledge.routes';
import { workflowRoutes } from './workflow.routes';
import { adminRoutes } from './admin.routes';

const API_PREFIX = `/api/${config.apiVersion}`;

/**
 * Register all routes
 */
export const registerRoutes = async (app: FastifyInstance): Promise<void> => {
  // Health and public routes (no auth required)
  await app.register(authRoutes, { prefix: `${API_PREFIX}/auth` });
  
  // WhatsApp webhook (public for Meta verification)
  await app.register(whatsappRoutes, { prefix: `${API_PREFIX}/whatsapp` });

  // Protected routes (require authentication)
  await app.register(async (protectedApp) => {
    // JWT authentication hook
    protectedApp.addHook('onRequest', async (request, reply) => {
      try {
        await request.jwtVerify();
      } catch {
        reply.status(401).send({
          success: false,
          error: {
            code: 'UNAUTHORIZED',
            message: 'Authentication required',
          },
        });
      }
    });

    // Register protected routes
    await protectedApp.register(emailRoutes, { prefix: `${API_PREFIX}/email` });
    await protectedApp.register(calendarRoutes, { prefix: `${API_PREFIX}/calendar` });
    await protectedApp.register(documentRoutes, { prefix: `${API_PREFIX}/documents` });
    await protectedApp.register(knowledgeRoutes, { prefix: `${API_PREFIX}/knowledge` });
    await protectedApp.register(workflowRoutes, { prefix: `${API_PREFIX}/workflows` });
    await protectedApp.register(adminRoutes, { prefix: `${API_PREFIX}/admin` });
  });

  // Log registered routes in development
  if (config.nodeEnv === 'development') {
    console.log('\n📋 Registered Routes:');
    app.printRoutes();
  }
};
