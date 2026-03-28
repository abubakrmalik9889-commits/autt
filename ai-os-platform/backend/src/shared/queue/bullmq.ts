/**
 * BullMQ Queue Module
 * 
 * Manages background job processing with BullMQ.
 * Provides queues for different job types with priority handling.
 */

import { Queue, Worker, Job, QueueEvents } from 'bullmq';
import { config } from '@config/index';
import { logger } from '@shared/logger';
import { redis } from '@shared/cache/redis';

// Queue names
export const QUEUE_NAMES = {
  WHATSAPP: 'whatsapp',
  EMAIL: 'email',
  CALENDAR: 'calendar',
  DOCUMENT: 'document',
  KNOWLEDGE: 'knowledge',
  WORKFLOW: 'workflow',
  AI: 'ai',
  NOTIFICATION: 'notification',
  DEAD_LETTER: 'dead-letter',
} as const;

// Queue priorities
const QUEUE_PRIORITIES: Record<string, number> = {
  [QUEUE_NAMES.WHATSAPP]: 1,    // Highest priority - real-time messaging
  [QUEUE_NAMES.NOTIFICATION]: 2,
  [QUEUE_NAMES.EMAIL]: 3,
  [QUEUE_NAMES.CALENDAR]: 4,
  [QUEUE_NAMES.AI]: 5,
  [QUEUE_NAMES.DOCUMENT]: 6,
  [QUEUE_NAMES.WORKFLOW]: 7,
  [QUEUE_NAMES.KNOWLEDGE]: 8,   // Lowest priority - background processing
};

// Queue instances
const queues: Map<string, Queue> = new Map();

// Worker instances
const workers: Map<string, Worker> = new Map();

// Queue events
const queueEvents: Map<string, QueueEvents> = new Map();

// Job handlers registry
const jobHandlers: Map<string, (job: Job) => Promise<unknown>> = new Map();

/**
 * Get or create queue instance
 */
export const getQueue = (name: string): Queue => {
  if (!queues.has(name)) {
    const queue = new Queue(name, {
      connection: redis,
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 1000,
        },
        removeOnComplete: {
          age: 24 * 3600, // Keep for 24 hours
          count: 1000,
        },
        removeOnFail: {
          age: 7 * 24 * 3600, // Keep for 7 days
        },
      },
    });
    
    queues.set(name, queue);
    
    // Create queue events
    const events = new QueueEvents(name, { connection: redis });
    queueEvents.set(name, events);
    
    // Log queue events
    events.on('completed', ({ jobId }) => {
      logger.debug(`Job ${jobId} completed in queue ${name}`);
    });
    
    events.on('failed', ({ jobId, failedReason }) => {
      logger.error(`Job ${jobId} failed in queue ${name}`, { error: failedReason });
    });
    
    events.on('stalled', ({ jobId }) => {
      logger.warn(`Job ${jobId} stalled in queue ${name}`);
    });
  }
  
  return queues.get(name)!;
};

/**
 * Register job handler for a queue
 */
export const registerJobHandler = (
  queueName: string,
  handler: (job: Job) => Promise<unknown>
): void => {
  jobHandlers.set(queueName, handler);
};

/**
 * Start worker for a queue
 */
export const startWorker = (
  queueName: string,
  concurrency: number = 5
): Worker => {
  if (workers.has(queueName)) {
    return workers.get(queueName)!;
  }
  
  const handler = jobHandlers.get(queueName);
  if (!handler) {
    throw new Error(`No job handler registered for queue: ${queueName}`);
  }
  
  const worker = new Worker(
    queueName,
    async (job) => {
      const startTime = Date.now();
      logger.info(`Processing job ${job.id} in queue ${queueName}`, {
        jobId: job.id,
        queue: queueName,
        name: job.name,
        attempt: job.attemptsMade + 1,
      });
      
      try {
        const result = await handler(job);
        const duration = Date.now() - startTime;
        
        logger.info(`Job ${job.id} completed in ${duration}ms`, {
          jobId: job.id,
          queue: queueName,
          duration,
        });
        
        return result;
      } catch (error) {
        const duration = Date.now() - startTime;
        logger.error(`Job ${job.id} failed after ${duration}ms`, {
          jobId: job.id,
          queue: queueName,
          duration,
          error: error instanceof Error ? error.message : String(error),
        });
        throw error;
      }
    },
    {
      connection: redis,
      concurrency,
      limiter: {
        max: 100,
        duration: 1000,
      },
    }
  );
  
  worker.on('error', (error) => {
    logger.error(`Worker error in queue ${queueName}`, { error });
  });
  
  workers.set(queueName, worker);
  logger.info(`Worker started for queue ${queueName} with concurrency ${concurrency}`);
  
  return worker;
};

/**
 * Add job to queue
 */
export const addJob = async <T = unknown>(
  queueName: string,
  name: string,
  data: T,
  options?: {
    priority?: number;
    delay?: number;
    attempts?: number;
    jobId?: string;
  }
): Promise<Job<T>> => {
  const queue = getQueue(queueName);
  
  const priority = options?.priority ?? QUEUE_PRIORITIES[queueName] ?? 5;
  
  const job = await queue.add(name, data, {
    priority,
    delay: options?.delay,
    attempts: options?.attempts,
    jobId: options?.jobId,
  });
  
  logger.debug(`Job ${job.id} added to queue ${queueName}`, {
    jobId: job.id,
    queue: queueName,
    name,
    priority,
  });
  
  return job;
};

/**
 * Get queue metrics
 */
export const getQueueMetrics = async (queueName: string): Promise<{
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
}> => {
  const queue = getQueue(queueName);
  
  const [waiting, active, completed, failed, delayed] = await Promise.all([
    queue.getWaitingCount(),
    queue.getActiveCount(),
    queue.getCompletedCount(),
    queue.getFailedCount(),
    queue.getDelayedCount(),
  ]);
  
  return {
    waiting,
    active,
    completed,
    failed,
    delayed,
  };
};

/**
 * Get all queues metrics
 */
export const getAllQueueMetrics = async (): Promise<
  Record<string, {
    waiting: number;
    active: number;
    completed: number;
    failed: number;
    delayed: number;
  }>
> => {
  const metrics: Record<string, typeof metrics[string]> = {};
  
  for (const name of Object.values(QUEUE_NAMES)) {
    metrics[name] = await getQueueMetrics(name);
  }
  
  return metrics;
};

/**
 * Retry failed job
 */
export const retryJob = async (
  queueName: string,
  jobId: string
): Promise<void> => {
  const queue = getQueue(queueName);
  const job = await queue.getJob(jobId);
  
  if (job) {
    await job.retry();
    logger.info(`Job ${jobId} scheduled for retry in queue ${queueName}`);
  }
};

/**
 * Move job to dead letter queue
 */
export const moveToDeadLetter = async <T>(
  originalQueue: string,
  job: Job<T>,
  error: Error
): Promise<void> => {
  const deadLetterQueue = getQueue(QUEUE_NAMES.DEAD_LETTER);
  
  await deadLetterQueue.add('failed-job', {
    originalQueue,
    originalJobId: job.id,
    name: job.name,
    data: job.data,
    failedReason: error.message,
    stack: error.stack,
    failedAt: new Date().toISOString(),
    attemptsMade: job.attemptsMade,
  });
  
  logger.warn(`Job ${job.id} moved to dead letter queue`, {
    originalQueue,
    jobId: job.id,
    error: error.message,
  });
};

/**
 * Clean old jobs from queue
 */
export const cleanQueue = async (
  queueName: string,
  gracePeriodMs: number = 24 * 3600 * 1000,
  status: ('completed' | 'failed')[] = ['completed']
): Promise<void> => {
  const queue = getQueue(queueName);
  
  for (const s of status) {
    await queue.clean(gracePeriodMs, 100, s);
  }
  
  logger.info(`Cleaned ${status.join(', ')} jobs from queue ${queueName}`);
};

/**
 * Pause queue
 */
export const pauseQueue = async (queueName: string): Promise<void> => {
  const queue = getQueue(queueName);
  await queue.pause();
  logger.info(`Queue ${queueName} paused`);
};

/**
 * Resume queue
 */
export const resumeQueue = async (queueName: string): Promise<void> => {
  const queue = getQueue(queueName);
  await queue.resume();
  logger.info(`Queue ${queueName} resumed`);
};

/**
 * Stop all workers gracefully
 */
export const stopAllWorkers = async (): Promise<void> => {
  logger.info('Stopping all workers...');
  
  for (const [name, worker] of workers) {
    await worker.close();
    logger.info(`Worker for queue ${name} stopped`);
  }
  
  workers.clear();
};

/**
 * Close all queues
 */
export const closeAllQueues = async (): Promise<void> => {
  logger.info('Closing all queues...');
  
  for (const [name, queue] of queues) {
    await queue.close();
    logger.info(`Queue ${name} closed`);
  }
  
  queues.clear();
};
