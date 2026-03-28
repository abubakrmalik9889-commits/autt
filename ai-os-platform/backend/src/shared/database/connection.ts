/**
 * Database Connection Module
 * 
 * Manages PostgreSQL connection pool using Drizzle ORM.
 * Provides typed database access across the application.
 */

import { Pool, PoolConfig } from 'pg';
import { drizzle, NodePgDatabase } from 'drizzle-orm/node-postgres';
import { config } from '@config/index';
import { logger } from '@shared/logger';

// Database configuration
const poolConfig: PoolConfig = {
  connectionString: config.databaseUrl,
  max: config.databasePoolSize,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
  ssl: config.databaseSsl ? { rejectUnauthorized: false } : false,
};

// Create connection pool
const pool = new Pool(poolConfig);

// Pool event handlers
pool.on('connect', () => {
  logger.debug('New database connection established');
});

pool.on('error', (err) => {
  logger.error('Unexpected database pool error', { error: err.message });
});

pool.on('acquire', () => {
  logger.debug('Client acquired from pool');
});

// Initialize Drizzle ORM
export const db: NodePgDatabase = drizzle(pool);

// Health check function
export const checkDatabaseHealth = async (): Promise<{
  healthy: boolean;
  latencyMs: number;
  activeConnections: number;
  idleConnections: number;
  waitingClients: number;
}> => {
  const startTime = Date.now();
  
  try {
    await pool.query('SELECT 1');
    const latencyMs = Date.now() - startTime;
    
    return {
      healthy: true,
      latencyMs,
      activeConnections: pool.totalCount - pool.idleCount,
      idleConnections: pool.idleCount,
      waitingClients: pool.waitingCount,
    };
  } catch (error) {
    logger.error('Database health check failed', { error });
    throw error;
  }
};

// Graceful shutdown
export const closeDatabase = async (): Promise<void> => {
  logger.info('Closing database connections...');
  await pool.end();
  logger.info('Database connections closed');
};

// Transaction helper
export const withTransaction = async <T>(
  callback: (trx: NodePgDatabase) => Promise<T>
): Promise<T> => {
  return db.transaction(async (trx) => {
    return callback(trx as unknown as NodePgDatabase);
  });
};

// Query builder helpers
export const buildPagination = (
  page: number = 1,
  limit: number = 20
): { offset: number; limit: number } => ({
  offset: (page - 1) * limit,
  limit,
});

export const buildOrderBy = (
  sortBy: string = 'createdAt',
  sortOrder: 'asc' | 'desc' = 'desc'
): { column: string; order: 'asc' | 'desc' } => ({
  column: sortBy,
  order: sortOrder,
});

// Export pool for direct access if needed
export { pool };
