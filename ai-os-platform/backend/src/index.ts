/**
 * AI Operating System - Main Entry Point
 * 
 * Production-grade Fastify server with:
 * - Modular plugin architecture
 * - Comprehensive middleware stack
 * - Graceful shutdown handling
 * - Health checks and monitoring
 */

import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import multipart from '@fastify/multipart';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { config, isDevelopment } from '@config/index';
import { logger, httpLogStream } from '@shared/logger';
import { checkDatabaseHealth, closeDatabase } from '@shared/database/connection';
import { checkRedisHealth, closeRedis } from '@shared/cache/redis';
import { closeAllQueues, stopAllWorkers } from '@shared/queue/bullmq';
import { registerRoutes } from './routes';
import { registerWorkers } from './workers';

// ============================================
// SERVER INITIALIZATION
// ============================================

const app = Fastify({
  logger: isDevelopment()
    ? {
        level: config.logLevel,
        transport: {
          target: 'pino-pretty',
          options: {
            colorize: true,
          },
        },
      }
    : false, // Use Winston in production
  trustProxy: true,
  connectionTimeout: 30000,
  keepAliveTimeout: 60000,
});

// ============================================
// PLUGINS & MIDDLEWARE
// ============================================

async function registerPlugins(): Promise<void> {
  // Security headers
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        scriptSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'https:'],
      },
    },
  });

  // CORS
  await app.register(cors, {
    origin: [config.frontendUrl, config.appUrl],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-ID'],
  });

  // JWT authentication
  await app.register(jwt, {
    secret: config.jwtSecret,
    sign: {
      expiresIn: config.jwtExpiresIn,
    },
    verify: {
      extractToken: (request) => {
        // Extract from Authorization header or cookie
        const authHeader = request.headers.authorization;
        if (authHeader?.startsWith('Bearer ')) {
          return authHeader.slice(7);
        }
        return request.cookies?.token;
      },
    },
  });

  // Rate limiting
  await app.register(rateLimit, {
    max: config.rateLimitMaxRequests,
    timeWindow: config.rateLimitWindowMs,
    keyGenerator: (request) => {
      // Use user ID if authenticated, otherwise IP
      return (request.user as { userId?: string })?.userId || request.ip;
    },
    errorResponseBuilder: (req, context) => ({
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: `Rate limit exceeded. Retry after ${Math.ceil(context.after / 1000)}s`,
        retryAfter: Math.ceil(context.after / 1000),
      },
    }),
  });

  // File upload support
  await app.register(multipart, {
    limits: {
      fileSize: 50 * 1024 * 1024, // 50MB
      files: 5,
    },
  });

  // API Documentation (Swagger)
  await app.register(swagger, {
    openapi: {
      info: {
        title: 'AI Operating System API',
        description: 'WhatsApp-based Business Automation Platform',
        version: '1.0.0',
      },
      servers: [
        {
          url: `${config.appUrl}/api/${config.apiVersion}`,
        },
      ],
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
          },
        },
      },
    },
  });

  await app.register(swaggerUi, {
    routePrefix: '/docs',
    uiConfig: {
      docExpansion: 'list',
      deepLinking: true,
    },
  });
}

// ============================================
// HOOKS
// ============================================

function registerHooks(): void {
  // Request ID generation
  app.addHook('onRequest', async (request, reply) => {
    request.id = request.headers['x-request-id'] as string || `req_${Date.now()}`;
    reply.header('x-request-id', request.id);
  });

  // Request logging
  app.addHook('onRequest', async (request) => {
    logger.debug(`${request.method} ${request.url}`, {
      requestId: request.id,
      ip: request.ip,
    });
  });

  // Response logging
  app.addHook('onSend', async (request, reply, payload) => {
    logger.debug(`Response ${reply.statusCode}`, {
      requestId: request.id,
      duration: Date.now() - (request as unknown as { startTime: number }).startTime,
    });
    return payload;
  });

  // Error handling
  app.setErrorHandler((error, request, reply) => {
    logger.error('Request error', {
      requestId: request.id,
      error: error.message,
      stack: error.stack,
    });

    // Send error response
    reply.status(error.statusCode || 500).send({
      success: false,
      error: {
        code: error.code || 'INTERNAL_ERROR',
        message: isDevelopment() ? error.message : 'Internal server error',
        ...(isDevelopment() && { stack: error.stack }),
      },
    });
  });

  // Not found handler
  app.setNotFoundHandler((request, reply) => {
    reply.status(404).send({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: `Route ${request.method} ${request.url} not found`,
      },
    });
  });
}

// ============================================
// HEALTH CHECKS
// ============================================

function registerHealthChecks(): void {
  // Liveness probe
  app.get('/health/live', async (_, reply) => {
    reply.status(200).send({ status: 'alive' });
  });

  // Readiness probe
  app.get('/health/ready', async (_, reply) => {
    try {
      const [dbHealth, redisHealth] = await Promise.all([
        checkDatabaseHealth(),
        checkRedisHealth(),
      ]);

      if (dbHealth.healthy && redisHealth.healthy) {
        reply.status(200).send({
          status: 'ready',
          services: {
            database: { healthy: true, latencyMs: dbHealth.latencyMs },
            redis: { healthy: true, latencyMs: redisHealth.latencyMs },
          },
        });
      } else {
        reply.status(503).send({
          status: 'not_ready',
          services: {
            database: { healthy: dbHealth.healthy },
            redis: { healthy: redisHealth.healthy },
          },
        });
      }
    } catch (error) {
      reply.status(503).send({
        status: 'not_ready',
        error: error instanceof Error ? error.message : 'Health check failed',
      });
    }
  });

  // Metrics endpoint (basic)
  app.get('/metrics', async (_, reply) => {
    // In production, expose Prometheus metrics
    reply.status(200).send({
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      cpu: process.cpuUsage(),
    });
  });
}

// ============================================
// GRACEFUL SHUTDOWN
// ============================================

function setupGracefulShutdown(): void {
  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}, starting graceful shutdown...`);

    // Stop accepting new connections
    app.server.close(async () => {
      logger.info('HTTP server closed');

      // Stop workers
      await stopAllWorkers();

      // Close queues
      await closeAllQueues();

      // Close database
      await closeDatabase();

      // Close Redis
      await closeRedis();

      logger.info('Graceful shutdown complete');
      process.exit(0);
    });

    // Force shutdown after 30 seconds
    setTimeout(() => {
      logger.error('Forced shutdown due to timeout');
      process.exit(1);
    }, 30000);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  // Handle uncaught errors
  process.on('uncaughtException', (error) => {
    logger.error('Uncaught exception', { error });
    shutdown('uncaughtException');
  });

  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled rejection', { reason });
  });
}

// ============================================
// MAIN STARTUP
// ============================================

async function start(): Promise<void> {
  try {
    logger.info('Starting AI Operating System...');
    logger.info(`Environment: ${config.nodeEnv}`);

    // Register plugins
    await registerPlugins();

    // Register hooks
    registerHooks();

    // Register health checks
    registerHealthChecks();

    // Register API routes
    await registerRoutes(app);

    // Register background workers
    await registerWorkers();

    // Start server
    const host = '0.0.0.0';
    const port = config.port;

    await app.listen({ host, port });

    logger.info(`🚀 Server running at http://${host}:${port}`);
    logger.info(`📚 API Documentation at http://${host}:${port}/docs`);

    // Setup graceful shutdown
    setupGracefulShutdown();
  } catch (error) {
    logger.error('Failed to start server', { error });
    process.exit(1);
  }
}

// Start the server
start();

export { app };
