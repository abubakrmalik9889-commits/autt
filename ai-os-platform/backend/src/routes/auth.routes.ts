/**
 * Authentication Routes
 * 
 * Handles user authentication, registration, and OAuth flows.
 */

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import bcrypt from 'bcryptjs';
import { getAuthUrl, exchangeCode } from '@modules/email/gmail.service';
import { logger } from '@shared/logger';
import { BadRequestError, UnauthorizedError } from '@shared/errors';

/**
 * Register authentication routes
 */
export const authRoutes = async (app: FastifyInstance): Promise<void> => {
  // Login
  app.post('/login', {
    schema: {
      description: 'User login',
      tags: ['Authentication'],
      body: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
          email: { type: 'string', format: 'email' },
          password: { type: 'string', minLength: 6 },
        },
      },
    },
  }, async (request: FastifyRequest<{
    Body: { email: string; password: string };
  }>, reply: FastifyReply) => {
    const { email, password } = request.body;

    // In production, validate against database
    // For now, mock authentication
    if (email === 'admin@example.com' && password === 'password') {
      const token = app.jwt.sign({
        userId: 'user_123',
        tenantId: 'tenant_123',
        email,
        roles: ['admin'],
      });

      return reply.send({
        success: true,
        data: {
          token,
          user: {
            id: 'user_123',
            email,
            firstName: 'Admin',
            lastName: 'User',
          },
        },
      });
    }

    throw new UnauthorizedError('Invalid credentials');
  });

  // Register
  app.post('/register', {
    schema: {
      description: 'User registration',
      tags: ['Authentication'],
      body: {
        type: 'object',
        required: ['email', 'password', 'firstName', 'lastName'],
        properties: {
          email: { type: 'string', format: 'email' },
          password: { type: 'string', minLength: 8 },
          firstName: { type: 'string' },
          lastName: { type: 'string' },
          phoneNumber: { type: 'string' },
        },
      },
    },
  }, async (request: FastifyRequest<{
    Body: {
      email: string;
      password: string;
      firstName: string;
      lastName: string;
      phoneNumber?: string;
    };
  }>, reply: FastifyReply) => {
    const { email, password, firstName, lastName } = request.body;

    // In production:
    // 1. Check if email exists
    // 2. Hash password
    // 3. Create user in database
    // 4. Send verification email

    const hashedPassword = await bcrypt.hash(password, 10);

    logger.info(`New user registered: ${email}`);

    return reply.status(201).send({
      success: true,
      data: {
        message: 'Registration successful. Please verify your email.',
      },
    });
  });

  // Google OAuth initiation
  app.get('/google', {
    schema: {
      description: 'Initiate Google OAuth flow',
      tags: ['Authentication'],
    },
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const state = (request.query as { state?: string }).state;
    const authUrl = getAuthUrl(state);

    return reply.redirect(authUrl);
  });

  // Google OAuth callback
  app.get('/google/callback', async (request: FastifyRequest<{
    Querystring: { code: string; state?: string; error?: string };
  }>, reply: FastifyReply) => {
    const { code, error } = request.query;

    if (error) {
      logger.error('Google OAuth error', { error });
      return reply.redirect('/login?error=oauth_failed');
    }

    try {
      const tokens = await exchangeCode(code);

      // In production:
      // 1. Find or create user
      // 2. Store OAuth tokens
      // 3. Generate JWT

      logger.info(`Google OAuth success: ${tokens.email}`);

      return reply.redirect('/dashboard?connected=true');
    } catch (err) {
      logger.error('Google OAuth callback error', { error: err });
      return reply.redirect('/login?error=oauth_failed');
    }
  });

  // Refresh token
  app.post('/refresh', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      await request.jwtVerify();
      
      const payload = request.user as { userId: string; tenantId: string; email: string };
      
      const newToken = app.jwt.sign({
        userId: payload.userId,
        tenantId: payload.tenantId,
        email: payload.email,
      });

      return reply.send({
        success: true,
        data: { token: newToken },
      });
    } catch {
      throw new UnauthorizedError('Invalid token');
    }
  });

  // Logout
  app.post('/logout', async (request: FastifyRequest, reply: FastifyReply) => {
    // In production, invalidate token in Redis
    return reply.send({
      success: true,
      data: { message: 'Logged out successfully' },
    });
  });

  // Get current user
  app.get('/me', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      await request.jwtVerify();
      const user = request.user;

      return reply.send({
        success: true,
        data: { user },
      });
    } catch {
      throw new UnauthorizedError('Not authenticated');
    }
  });
};
