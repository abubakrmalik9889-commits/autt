/**
 * Redis Cache Module
 * 
 * Provides caching, session storage, and pub/sub capabilities.
 * Uses ioredis for high-performance Redis operations.
 */

import Redis from 'ioredis';
import { config } from '@config/index';
import { logger } from '@shared/logger';

// Redis client configuration
const redisConfig: Redis.RedisOptions = {
  host: config.redisUrl.replace('redis://', '').split(':')[0],
  port: parseInt(config.redisUrl.split(':')[1] || '6379'),
  db: config.redisDb,
  password: config.redisPassword || undefined,
  retryStrategy: (times: number) => {
    const delay = Math.min(times * 50, 2000);
    return delay;
  },
  maxRetriesPerRequest: 3,
  enableReadyCheck: true,
  lazyConnect: true,
};

// Create Redis clients
export const redis = new Redis(redisConfig);
export const redisPub = new Redis(redisConfig);
export const redisSub = new Redis(redisConfig);

// Connection handlers
redis.on('connect', () => {
  logger.info('Redis connected');
});

redis.on('ready', () => {
  logger.info('Redis ready');
});

redis.on('error', (err) => {
  logger.error('Redis error', { error: err.message });
});

redis.on('reconnecting', () => {
  logger.warn('Redis reconnecting...');
});

// Cache utilities
export const cache = {
  /**
   * Get value from cache
   */
  async get<T>(key: string): Promise<T | null> {
    try {
      const value = await redis.get(key);
      return value ? JSON.parse(value) : null;
    } catch (error) {
      logger.error('Cache get error', { key, error });
      return null;
    }
  },

  /**
   * Set value in cache with optional TTL
   */
  async set<T>(
    key: string,
    value: T,
    ttlSeconds?: number
  ): Promise<void> {
    try {
      const serialized = JSON.stringify(value);
      if (ttlSeconds) {
        await redis.setex(key, ttlSeconds, serialized);
      } else {
        await redis.set(key, serialized);
      }
    } catch (error) {
      logger.error('Cache set error', { key, error });
    }
  },

  /**
   * Delete value from cache
   */
  async del(key: string): Promise<void> {
    try {
      await redis.del(key);
    } catch (error) {
      logger.error('Cache delete error', { key, error });
    }
  },

  /**
   * Delete multiple keys by pattern
   */
  async delPattern(pattern: string): Promise<void> {
    try {
      const keys = await redis.keys(pattern);
      if (keys.length > 0) {
        await redis.del(...keys);
      }
    } catch (error) {
      logger.error('Cache delete pattern error', { pattern, error });
    }
  },

  /**
   * Check if key exists
   */
  async exists(key: string): Promise<boolean> {
    try {
      const result = await redis.exists(key);
      return result === 1;
    } catch (error) {
      logger.error('Cache exists error', { key, error });
      return false;
    }
  },

  /**
   * Increment counter
   */
  async increment(key: string, amount: number = 1): Promise<number> {
    try {
      return await redis.incrby(key, amount);
    } catch (error) {
      logger.error('Cache increment error', { key, error });
      return 0;
    }
  },

  /**
   * Set expiry on key
   */
  async expire(key: string, seconds: number): Promise<void> {
    try {
      await redis.expire(key, seconds);
    } catch (error) {
      logger.error('Cache expire error', { key, error });
    }
  },

  /**
   * Get TTL of key
   */
  async ttl(key: string): Promise<number> {
    try {
      return await redis.ttl(key);
    } catch (error) {
      logger.error('Cache TTL error', { key, error });
      return -1;
    }
  },
};

// Session storage utilities
export const sessionStore = {
  /**
   * Store session data
   */
  async setSession(
    sessionId: string,
    data: Record<string, unknown>,
    ttlSeconds: number = 86400 // 24 hours
  ): Promise<void> {
    const key = `session:${sessionId}`;
    await cache.set(key, data, ttlSeconds);
  },

  /**
   * Get session data
   */
  async getSession<T = Record<string, unknown>>(
    sessionId: string
  ): Promise<T | null> {
    const key = `session:${sessionId}`;
    return cache.get<T>(key);
  },

  /**
   * Delete session
   */
  async deleteSession(sessionId: string): Promise<void> {
    const key = `session:${sessionId}`;
    await cache.del(key);
  },

  /**
   * Refresh session TTL
   */
  async refreshSession(sessionId: string, ttlSeconds: number = 86400): Promise<void> {
    const key = `session:${sessionId}`;
    await cache.expire(key, ttlSeconds);
  },
};

// Rate limiting utilities
export const rateLimiter = {
  /**
   * Check if request is within rate limit
   */
  async isAllowed(
    key: string,
    limit: number,
    windowSeconds: number
  ): Promise<{ allowed: boolean; remaining: number; resetTime: number }> {
    const windowKey = `ratelimit:${key}:${Math.floor(Date.now() / (windowSeconds * 1000))}`;
    
    try {
      const current = await redis.incr(windowKey);
      
      // Set expiry on first request
      if (current === 1) {
        await redis.expire(windowKey, windowSeconds);
      }
      
      const ttl = await redis.ttl(windowKey);
      const remaining = Math.max(0, limit - current);
      const resetTime = Date.now() + ttl * 1000;
      
      return {
        allowed: current <= limit,
        remaining,
        resetTime,
      };
    } catch (error) {
      logger.error('Rate limit check error', { key, error });
      // Fail open in case of Redis error
      return { allowed: true, remaining: limit, resetTime: Date.now() + windowSeconds * 1000 };
    }
  },
};

// Pub/Sub utilities
export const pubSub = {
  /**
   * Subscribe to channel
   */
  subscribe(channel: string, callback: (message: string) => void): void {
    redisSub.subscribe(channel);
    redisSub.on('message', (ch, message) => {
      if (ch === channel) {
        callback(message);
      }
    });
  },

  /**
   * Publish message to channel
   */
  async publish(channel: string, message: string): Promise<void> {
    await redisPub.publish(channel, message);
  },

  /**
   * Unsubscribe from channel
   */
  unsubscribe(channel: string): void {
    redisSub.unsubscribe(channel);
  },
};

// Health check
export const checkRedisHealth = async (): Promise<{
  healthy: boolean;
  latencyMs: number;
}> => {
  const startTime = Date.now();
  
  try {
    await redis.ping();
    const latencyMs = Date.now() - startTime;
    
    return {
      healthy: true,
      latencyMs,
    };
  } catch (error) {
    logger.error('Redis health check failed', { error });
    throw error;
  }
};

// Graceful shutdown
export const closeRedis = async (): Promise<void> => {
  logger.info('Closing Redis connections...');
  await redis.quit();
  await redisPub.quit();
  await redisSub.quit();
  logger.info('Redis connections closed');
};
