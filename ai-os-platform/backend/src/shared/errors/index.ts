/**
 * Error Handling Module
 * 
 * Custom error classes and error handling utilities.
 * Provides structured error responses for API consumers.
 */

import { FastifyReply } from 'fastify';
import { logger } from '@shared/logger';

// ============================================
// CUSTOM ERROR CLASSES
// ============================================

export class AppError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly isOperational: boolean;
  public readonly details?: Record<string, unknown>;

  constructor(
    message: string,
    code: string = 'INTERNAL_ERROR',
    statusCode: number = 500,
    isOperational: boolean = true,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
    this.isOperational = isOperational;
    this.details = details;
    
    Error.captureStackTrace(this, this.constructor);
  }
}

export class BadRequestError extends AppError {
  constructor(
    message: string = 'Bad Request',
    code: string = 'BAD_REQUEST',
    details?: Record<string, unknown>
  ) {
    super(message, code, 400, true, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(
    message: string = 'Unauthorized',
    code: string = 'UNAUTHORIZED'
  ) {
    super(message, code, 401, true);
  }
}

export class ForbiddenError extends AppError {
  constructor(
    message: string = 'Forbidden',
    code: string = 'FORBIDDEN',
    details?: Record<string, unknown>
  ) {
    super(message, code, 403, true, details);
  }
}

export class NotFoundError extends AppError {
  constructor(
    resource: string = 'Resource',
    code: string = 'NOT_FOUND'
  ) {
    super(`${resource} not found`, code, 404, true);
  }
}

export class ConflictError extends AppError {
  constructor(
    message: string = 'Conflict',
    code: string = 'CONFLICT'
  ) {
    super(message, code, 409, true);
  }
}

export class ValidationError extends AppError {
  public readonly errors: Array<{ field: string; message: string }>;

  constructor(
    errors: Array<{ field: string; message: string }>,
    message: string = 'Validation failed'
  ) {
    super(message, 'VALIDATION_ERROR', 422, true, { errors });
    this.errors = errors;
  }
}

export class RateLimitError extends AppError {
  public readonly retryAfter: number;

  constructor(
    retryAfter: number,
    message: string = 'Rate limit exceeded'
  ) {
    super(message, 'RATE_LIMIT_EXCEEDED', 429, true, { retryAfter });
    this.retryAfter = retryAfter;
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(
    service: string = 'Service',
    message?: string
  ) {
    super(
      message || `${service} is temporarily unavailable`,
      'SERVICE_UNAVAILABLE',
      503,
      true
    );
  }
}

export class ExternalServiceError extends AppError {
  constructor(
    service: string,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(
      `${service} error: ${message}`,
      'EXTERNAL_SERVICE_ERROR',
      502,
      true,
      { service, ...details }
    );
  }
}

export class DatabaseError extends AppError {
  constructor(
    message: string = 'Database operation failed',
    details?: Record<string, unknown>
  ) {
    super(message, 'DATABASE_ERROR', 500, false, details);
  }
}

export class AIServiceError extends AppError {
  public readonly provider: string;

  constructor(
    provider: string,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(
      `AI service error: ${message}`,
      'AI_SERVICE_ERROR',
      502,
      true,
      { provider, ...details }
    );
    this.provider = provider;
  }
}

// ============================================
// ERROR HANDLING UTILITIES
// ============================================

export interface ErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
    stack?: string;
  };
}

/**
 * Format error for API response
 */
export const formatErrorResponse = (
  error: Error,
  includeStack: boolean = false
): ErrorResponse => {
  if (error instanceof AppError) {
    return {
      success: false,
      error: {
        code: error.code,
        message: error.message,
        details: error.details,
        ...(includeStack && { stack: error.stack }),
      },
    };
  }

  // Unknown error
  return {
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred',
      ...(includeStack && { stack: error.stack }),
    },
  };
};

/**
 * Send error response
 */
export const sendErrorResponse = (
  reply: FastifyReply,
  error: Error,
  includeStack: boolean = false
): FastifyReply => {
  const statusCode = error instanceof AppError ? error.statusCode : 500;
  const response = formatErrorResponse(error, includeStack);
  
  return reply.status(statusCode).send(response);
};

/**
 * Global error handler
 */
export const globalErrorHandler = (
  error: Error,
  requestId?: string
): void => {
  // Log error
  logger.error('Unhandled error', {
    requestId,
    error: {
      name: error.name,
      message: error.message,
      stack: error.stack,
    },
  });

  // Handle operational errors differently
  if (error instanceof AppError && error.isOperational) {
    logger.info('Operational error handled', {
      code: error.code,
      message: error.message,
    });
    return;
  }

  // Programming or unknown errors - might need process restart
  logger.error('Critical error - may require restart', {
    error: error.message,
  });

  // In production, you might want to:
  // 1. Send alert to monitoring service
  // 2. Gracefully shutdown and restart
  // 3. Notify on-call engineer
};

/**
 * Async error wrapper
 */
export const asyncHandler = <T extends (...args: unknown[]) => Promise<unknown>>(
  fn: T
): ((...args: Parameters<T>) => Promise<ReturnType<T>>) => {
  return async (...args: Parameters<T>): Promise<ReturnType<T>> => {
    try {
      return (await fn(...args)) as ReturnType<T>;
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      
      // Wrap unknown errors
      throw new AppError(
        error instanceof Error ? error.message : 'Unknown error',
        'INTERNAL_ERROR',
        500,
        false
      );
    }
  };
};

/**
 * Retry function with exponential backoff
 */
export const withRetry = async <T>(
  fn: () => Promise<T>,
  options: {
    maxAttempts?: number;
    initialDelay?: number;
    maxDelay?: number;
    backoffMultiplier?: number;
    retryableErrors?: string[];
  } = {}
): Promise<T> => {
  const {
    maxAttempts = 3,
    initialDelay = 1000,
    maxDelay = 30000,
    backoffMultiplier = 2,
    retryableErrors = ['ECONNRESET', 'ETIMEDOUT', 'ECONNREFUSED'],
  } = options;

  let lastError: Error | undefined;
  
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      
      // Check if error is retryable
      const isRetryable = retryableErrors.some(
        (errCode) => lastError?.message.includes(errCode)
      );
      
      if (!isRetryable || attempt === maxAttempts) {
        throw lastError;
      }
      
      // Calculate delay with exponential backoff
      const delay = Math.min(
        initialDelay * Math.pow(backoffMultiplier, attempt - 1),
        maxDelay
      );
      
      logger.warn(`Retry attempt ${attempt}/${maxAttempts} after ${delay}ms`, {
        error: lastError.message,
      });
      
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  
  throw lastError;
};

/**
 * Circuit breaker pattern
 */
export class CircuitBreaker {
  private state: 'CLOSED' | 'OPEN' | 'HALF_OPEN' = 'CLOSED';
  private failureCount = 0;
  private lastFailureTime?: number;
  private readonly failureThreshold: number;
  private readonly resetTimeout: number;

  constructor(
    failureThreshold: number = 5,
    resetTimeout: number = 30000
  ) {
    this.failureThreshold = failureThreshold;
    this.resetTimeout = resetTimeout;
  }

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === 'OPEN') {
      if (Date.now() - (this.lastFailureTime || 0) > this.resetTimeout) {
        this.state = 'HALF_OPEN';
        this.failureCount = 0;
      } else {
        throw new ServiceUnavailableError('Circuit breaker is open');
      }
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  private onSuccess(): void {
    this.failureCount = 0;
    this.state = 'CLOSED';
  }

  private onFailure(): void {
    this.failureCount++;
    this.lastFailureTime = Date.now();

    if (this.failureCount >= this.failureThreshold) {
      this.state = 'OPEN';
    }
  }

  getState(): string {
    return this.state;
  }
}
