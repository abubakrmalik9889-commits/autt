/**
 * Logging Module
 * 
 * Structured logging using Winston with multiple transports.
 * Supports JSON output for production and pretty print for development.
 */

import winston from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';
import path from 'path';
import { config, isDevelopment } from '@config/index';

// Custom format for development
const devFormat = winston.format.combine(
  winston.format.timestamp(),
  winston.format.colorize(),
  winston.format.printf(({ level, message, timestamp, ...metadata }) => {
    let msg = `${timestamp} [${level}]: ${message}`;
    if (Object.keys(metadata).length > 0) {
      msg += ` ${JSON.stringify(metadata, null, 2)}`;
    }
    return msg;
  })
);

// Custom format for production (structured JSON)
const prodFormat = winston.format.combine(
  winston.format.timestamp(),
  winston.format.errors({ stack: true }),
  winston.format.json()
);

// Create transports array
const transports: winston.transport[] = [
  // Console transport
  new winston.transports.Console({
    format: isDevelopment() ? devFormat : prodFormat,
  }),
];

// Add file transports in production
if (!isDevelopment()) {
  const logDir = config.logFilePath;
  
  // Combined logs
  transports.push(
    new DailyRotateFile({
      filename: path.join(logDir, 'combined-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      maxSize: '20m',
      maxFiles: '14d',
      format: prodFormat,
    })
  );
  
  // Error logs
  transports.push(
    new DailyRotateFile({
      filename: path.join(logDir, 'error-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      maxSize: '20m',
      maxFiles: '30d',
      level: 'error',
      format: prodFormat,
    })
  );
}

// Create logger instance
export const logger = winston.createLogger({
  level: config.logLevel,
  defaultMeta: {
    service: 'ai-os-platform',
    environment: config.nodeEnv,
  },
  transports,
  // Don't exit on uncaught errors
  exitOnError: false,
});

// Stream for Morgan HTTP logging
export const httpLogStream = {
  write: (message: string): void => {
    logger.http(message.trim());
  },
};

// Request context logger (adds request ID)
export const createRequestLogger = (requestId: string, tenantId?: string, userId?: string) => {
  return logger.child({
    requestId,
    tenantId,
    userId,
  });
};

// Performance logger
export const logPerformance = (
  operation: string,
  durationMs: number,
  metadata?: Record<string, unknown>
): void => {
  logger.debug(`Performance: ${operation}`, {
    operation,
    durationMs,
    ...metadata,
  });
};

// Error logger with context
export const logError = (
  error: Error,
  context?: Record<string, unknown>
): void => {
  logger.error(error.message, {
    error: {
      name: error.name,
      message: error.message,
      stack: error.stack,
    },
    ...context,
  });
};

// Audit logger
export const logAudit = (
  action: string,
  entityType: string,
  entityId?: string,
  metadata?: Record<string, unknown>
): void => {
  logger.info(`Audit: ${action}`, {
    audit: true,
    action,
    entityType,
    entityId,
    ...metadata,
  });
};
