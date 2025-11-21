const Queue = require('bull');
const Redis = require('ioredis');
const logger = require('../../utils/logger');

/**
 * Queue Manager for handling background jobs and event processing
 * Uses Redis and Bull for reliable job processing
 */
class QueueManager {
  constructor() {
    this.redis = null;
    this.queues = new Map();
    this.isInitialized = false;
    this.disabled = false;
  }

  /**
   * Initialize Redis connection and create queues
   */
  async initialize() {
    try {
      // Allow disabling Redis/Queues via environment flag for local/dev scenarios
      const redisEnabled = String(process.env.REDIS_ENABLED || 'true').toLowerCase();
      if (redisEnabled === 'false' || redisEnabled === '0' || redisEnabled === 'no') {
        this.disabled = true;
        this.isInitialized = true;
        logger.warn('Queue Manager is disabled via REDIS_ENABLED env flag; skipping Redis connection and queue setup');
        return true;
      }

      // Build Redis options without forcing a password (avoid warning spam)
      const redisOptions = {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379', 10),
        db: 0,
        retryDelayOnFailover: 100,
        connectTimeout: 10000,
        retryStrategy(times) {
          const delay = Math.min(times * 50, 2000);
          return delay;
        }
      };
      if (process.env.REDIS_PASSWORD && process.env.REDIS_PASSWORD.trim() !== '') {
        redisOptions.password = process.env.REDIS_PASSWORD.trim();
      }

      this.redis = new Redis(redisOptions);

      // Attach defensive event handlers to reduce unhandled promise rejections
      this.redis.on('error', (err) => {
        logger.error('QueueManager Redis error:', err.message);
      });
      this.redis.on('end', () => {
        logger.warn('QueueManager Redis connection ended');
      });
      this.redis.on('close', () => {
        logger.warn('QueueManager Redis connection closed');
      });
      this.redis.on('reconnecting', () => {
        logger.warn('QueueManager Redis reconnecting...');
      });
      this.redis.on('connect', () => {
        logger.info('QueueManager Redis connected');
      });
      this.redis.on('ready', () => {
        logger.info('QueueManager Redis ready');
      });

      // Wait for ready event with timeout (ioredis auto-connects on instantiation)
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          reject(new Error('Redis connection timeout'));
        }, 15000);
        
        this.redis.once('ready', () => {
          clearTimeout(timeout);
          resolve();
        });
        
        this.redis.once('error', (err) => {
          clearTimeout(timeout);
          reject(err);
        });
      });
      logger.info('Redis connection established');

      // Create queues
      await this.createQueues();
      
      this.isInitialized = true;
      logger.info('Queue Manager initialized successfully');
      
      return true;
    } catch (error) {
      logger.error('Failed to initialize Queue Manager:', error);
      return false;
    }
  }

  /**
   * Create all required queues
   */
  async createQueues() {
    const queueConfigs = [
      {
        name: 'analytics-processing',
        description: 'Process analytics data and metrics calculations',
        concurrency: 5,
        defaultJobOptions: {
          removeOnComplete: 10,
          removeOnFail: 20,
          attempts: 3,
          backoff: {
            type: 'exponential',
            delay: 2000
          }
        }
      },
      {
        name: 'webhook-processing',
        description: 'Process incoming webhooks from external systems',
        concurrency: 10,
        defaultJobOptions: {
          removeOnComplete: 50,
          removeOnFail: 100,
          attempts: 5,
          backoff: {
            type: 'exponential',
            delay: 1000
          }
        }
      },
      {
        name: 'report-generation',
        description: 'Generate and export reports (PDF, CSV)',
        concurrency: 3,
        defaultJobOptions: {
          removeOnComplete: 5,
          removeOnFail: 10,
          attempts: 2,
          backoff: {
            type: 'fixed',
            delay: 5000
          }
        }
      },
      {
        name: 'notification-delivery',
        description: 'Send notifications via email, Slack, etc.',
        concurrency: 15,
        defaultJobOptions: {
          removeOnComplete: 20,
          removeOnFail: 50,
          attempts: 3,
          backoff: {
            type: 'exponential',
            delay: 1500
          }
        }
      },
      {
        name: 'data-sync',
        description: 'Sync data between MongoDB and ClickHouse',
        concurrency: 3,
        defaultJobOptions: {
          removeOnComplete: 5,
          removeOnFail: 15,
          attempts: 3,
          backoff: {
            type: 'exponential',
            delay: 3000
          }
        }
      },
      {
        name: 'integration-polling',
        description: 'Poll external systems for data updates',
        concurrency: 2,
        defaultJobOptions: {
          removeOnComplete: 3,
          removeOnFail: 10,
          attempts: 3,
          backoff: {
            type: 'fixed',
            delay: 10000
          }
        }
      }
    ];

    for (const config of queueConfigs) {
      try {
        const queueRedis = {
          host: process.env.REDIS_HOST || 'localhost',
          port: parseInt(process.env.REDIS_PORT || '6379', 10),
          connectTimeout: 10000,
          retryStrategy(times) {
            const delay = Math.min(times * 50, 2000);
            return delay;
          }
        };
        if (process.env.REDIS_PASSWORD && process.env.REDIS_PASSWORD.trim() !== '') {
          queueRedis.password = process.env.REDIS_PASSWORD.trim();
        }

        const queue = new Queue(config.name, {
          redis: queueRedis,
          defaultJobOptions: config.defaultJobOptions
        });

        // Set up event listeners
        this.setupQueueEventListeners(queue, config.name);
        
        // Add connection error handler
        queue.on('error', (err) => {
          if (err && err.message && !err.message.includes('Connection is closed')) {
            logger.error(`Queue ${config.name} error:`, err.message);
          }
        });
        
        this.queues.set(config.name, {
          queue,
          config
        });

        logger.info(`Queue '${config.name}' created with concurrency ${config.concurrency}`);
      } catch (error) {
        logger.error(`Failed to create queue '${config.name}':`, error.message);
        throw error;
      }
    }
  }

  /**
   * Set up event listeners for queue monitoring
   */
  setupQueueEventListeners(queue, queueName) {
    queue.on('completed', (job, result) => {
      logger.debug(`Job ${job.id} completed in queue ${queueName}`);
    });

    queue.on('failed', (job, err) => {
      logger.error(`Job ${job.id} failed in queue ${queueName}:`, err);
    });

    queue.on('stalled', (job) => {
      logger.warn(`Job ${job.id} stalled in queue ${queueName}`);
    });

    queue.on('error', (error) => {
      logger.error(`Queue ${queueName} error:`, error);
    });
  }

  /**
   * Add job to queue
   */
  async addJob(queueName, jobType, data, options = {}) {
    if (!this.isInitialized) {
      throw new Error('Queue Manager not initialized');
    }

    if (this.disabled) {
      throw new Error('Queues are disabled (REDIS_ENABLED=false)');
    }

    const queueInfo = this.queues.get(queueName);
    if (!queueInfo) {
      throw new Error(`Queue '${queueName}' not found`);
    }

    try {
      const job = await queueInfo.queue.add(jobType, data, {
        ...queueInfo.config.defaultJobOptions,
        ...options
      });

      logger.debug(`Job ${job.id} added to queue ${queueName} with type ${jobType}`);
      return job;
    } catch (error) {
      logger.error(`Failed to add job to queue ${queueName}:`, error);
      throw error;
    }
  }

  /**
   * Add analytics processing job
   */
  async addAnalyticsJob(type, data, options = {}) {
    return await this.addJob('analytics-processing', type, data, options);
  }

  /**
   * Add webhook processing job
   */
  async addWebhookJob(source, payload, options = {}) {
    return await this.addJob('webhook-processing', 'process-webhook', {
      source,
      payload,
      receivedAt: new Date()
    }, options);
  }

  /**
   * Add report generation job
   */
  async addReportJob(reportType, parameters, options = {}) {
    return await this.addJob('report-generation', reportType, {
      ...parameters,
      requestedAt: new Date()
    }, options);
  }

  /**
   * Add notification job
   */
  async addNotificationJob(type, recipient, content, options = {}) {
    return await this.addJob('notification-delivery', type, {
      recipient,
      content,
      scheduledAt: new Date()
    }, options);
  }

  /**
   * Add data sync job
   */
  async addDataSyncJob(type, entityId, options = {}) {
    return await this.addJob('data-sync', type, {
      entityId,
      syncType: type,
      triggeredAt: new Date()
    }, options);
  }

  /**
   * Add integration polling job
   */
  async addPollingJob(integration, lastPollTime, options = {}) {
    return await this.addJob('integration-polling', 'poll-integration', {
      integration,
      lastPollTime,
      scheduledAt: new Date()
    }, options);
  }

  /**
   * Schedule recurring job
   */
  async scheduleRecurringJob(queueName, jobType, data, cronPattern, options = {}) {
    if (this.disabled) {
      throw new Error('Cannot schedule recurring job: queues are disabled (REDIS_ENABLED=false)');
    }
    const queueInfo = this.queues.get(queueName);
    if (!queueInfo) {
      throw new Error(`Queue '${queueName}' not found`);
    }

    try {
      const job = await queueInfo.queue.add(jobType, data, {
        repeat: { cron: cronPattern },
        ...options
      });

      logger.info(`Recurring job scheduled in queue ${queueName} with pattern ${cronPattern}`);
      return job;
    } catch (error) {
      logger.error(`Failed to schedule recurring job in queue ${queueName}:`, error);
      throw error;
    }
  }

  /**
   * Get queue statistics
   */
  async getQueueStats(queueName) {
    const queueInfo = this.queues.get(queueName);
    if (!queueInfo) {
      throw new Error(`Queue '${queueName}' not found`);
    }

    try {
      const waiting = await queueInfo.queue.getWaiting();
      const active = await queueInfo.queue.getActive();
      const completed = await queueInfo.queue.getCompleted();
      const failed = await queueInfo.queue.getFailed();
      const delayed = await queueInfo.queue.getDelayed();

      return {
        name: queueName,
        waiting: waiting.length,
        active: active.length,
        completed: completed.length,
        failed: failed.length,
        delayed: delayed.length,
        total: waiting.length + active.length + completed.length + failed.length + delayed.length
      };
    } catch (error) {
      logger.error(`Failed to get stats for queue ${queueName}:`, error);
      throw error;
    }
  }

  /**
   * Get all queue statistics
   */
  async getAllQueueStats() {
    if (this.disabled || !this.isInitialized) {
      return { disabled: true };
    }

    const stats = {};
    
    for (const queueName of this.queues.keys()) {
      try {
        stats[queueName] = await this.getQueueStats(queueName);
      } catch (error) {
        logger.error(`Failed to get stats for queue ${queueName}:`, error);
        stats[queueName] = { error: error.message };
      }
    }

    return stats;
  }

  /**
   * Clean old jobs from queue
   */
  async cleanQueue(queueName, grace = 24 * 60 * 60 * 1000) { // 24 hours default
    const queueInfo = this.queues.get(queueName);
    if (!queueInfo) {
      throw new Error(`Queue '${queueName}' not found`);
    }

    try {
      await queueInfo.queue.clean(grace, 'completed');
      await queueInfo.queue.clean(grace, 'failed');
      
      logger.info(`Cleaned old jobs from queue ${queueName}`);
    } catch (error) {
      logger.error(`Failed to clean queue ${queueName}:`, error);
      throw error;
    }
  }

  /**
   * Pause queue
   */
  async pauseQueue(queueName) {
    const queueInfo = this.queues.get(queueName);
    if (!queueInfo) {
      throw new Error(`Queue '${queueName}' not found`);
    }

    await queueInfo.queue.pause();
    logger.info(`Queue ${queueName} paused`);
  }

  /**
   * Resume queue
   */
  async resumeQueue(queueName) {
    const queueInfo = this.queues.get(queueName);
    if (!queueInfo) {
      throw new Error(`Queue '${queueName}' not found`);
    }

    await queueInfo.queue.resume();
    logger.info(`Queue ${queueName} resumed`);
  }

  /**
   * Get queue instance
   */
  getQueue(queueName) {
    const queueInfo = this.queues.get(queueName);
    return queueInfo ? queueInfo.queue : null;
  }

  /**
   * Graceful shutdown
   */
  async shutdown() {
    logger.info('Shutting down Queue Manager...');

    // Close all queues
    for (const [queueName, queueInfo] of this.queues) {
      try {
        await queueInfo.queue.close();
        logger.info(`Queue ${queueName} closed`);
      } catch (error) {
        logger.error(`Error closing queue ${queueName}:`, error);
      }
    }

    // Close Redis connection
    if (this.redis) {
      await this.redis.disconnect();
      logger.info('Redis connection closed');
    }

    this.isInitialized = false;
    logger.info('Queue Manager shutdown complete');
  }

  /**
   * Health check
   */
  async healthCheck() {
    if (!this.isInitialized) {
      return { status: 'error', message: 'Queue Manager not initialized' };
    }

    try {
      if (this.disabled) {
        return { status: 'disabled', message: 'Queues disabled via REDIS_ENABLED=false' };
      }
      // Test Redis connection
      await this.redis.ping();
      
      // Get basic stats
      const stats = await this.getAllQueueStats();
      
      return {
        status: 'healthy',
        redis: 'connected',
        queues: Object.keys(stats).length,
        stats
      };
    } catch (error) {
      return {
        status: 'error',
        message: error.message
      };
    }
  }

  /**
   * Whether queues are disabled via env
   */
  isDisabled() {
    return this.disabled === true;
  }
}

module.exports = new QueueManager();