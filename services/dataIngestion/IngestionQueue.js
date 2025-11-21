const Bull = require('bull');
const logger = require('../../utils/logger');

/**
 * Data ingestion queue for processing transformed data
 */
class IngestionQueue {
  constructor() {
    this.queues = new Map();
    this.processors = new Map();
    this.queueConfig = {
      redis: {
        host: process.env.REDIS_HOST || 'localhost',
        port: process.env.REDIS_PORT || 6379,
        password: process.env.REDIS_PASSWORD,
        db: process.env.REDIS_DB || 0
      },
      defaultJobOptions: {
        removeOnComplete: 100,
        removeOnFail: 50,
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2000
        }
      }
    };
    
    this.metrics = {
      totalJobs: 0,
      completedJobs: 0,
      failedJobs: 0,
      activeJobs: 0,
      delayedJobs: 0,
      waitingJobs: 0
    };
  }

  async initialize() {
    try {
      // Create main ingestion queue
      this.createQueue('data-ingestion', {
        priority: 1,
        concurrency: 5
      });

      // Create priority queue for critical data
      this.createQueue('critical-ingestion', {
        priority: 10,
        concurrency: 2
      });

      // Create batch processing queue
      this.createQueue('batch-processing', {
        priority: 5,
        concurrency: 3
      });

      // Register default processors
      this.registerDefaultProcessors();

      // Start monitoring
      this.startQueueMonitoring();

      logger.info('Ingestion Queue Manager initialized');
    } catch (error) {
      logger.error('Failed to initialize Ingestion Queue:', error);
      throw error;
    }
  }

  /**
   * Create a new queue
   */
  createQueue(name, options = {}) {
    const queue = new Bull(name, {
      redis: this.queueConfig.redis,
      defaultJobOptions: {
        ...this.queueConfig.defaultJobOptions,
        ...options.jobOptions
      }
    });

    // Set up event handlers
    this.setupQueueEventHandlers(queue, name);

    // Configure processing
    if (options.concurrency) {
      queue.concurrency = options.concurrency;
    }

    this.queues.set(name, queue);
    logger.info(`Created queue: ${name} with concurrency: ${options.concurrency || 1}`);

    return queue;
  }

  /**
   * Set up event handlers for queue monitoring
   */
  setupQueueEventHandlers(queue, queueName) {
    queue.on('completed', (job, result) => {
      this.metrics.completedJobs++;
      logger.debug(`Job completed in queue ${queueName}: ${job.id}`);
    });

    queue.on('failed', (job, err) => {
      this.metrics.failedJobs++;
      logger.error(`Job failed in queue ${queueName}: ${job.id}`, err);
    });

    queue.on('active', (job) => {
      this.metrics.activeJobs++;
      logger.debug(`Job started in queue ${queueName}: ${job.id}`);
    });

    queue.on('stalled', (job) => {
      logger.warn(`Job stalled in queue ${queueName}: ${job.id}`);
    });

    queue.on('progress', (job, progress) => {
      logger.debug(`Job progress in queue ${queueName}: ${job.id} - ${progress}%`);
    });

    queue.on('waiting', (jobId) => {
      this.metrics.waitingJobs++;
      logger.debug(`Job waiting in queue ${queueName}: ${jobId}`);
    });

    queue.on('delayed', (jobId) => {
      this.metrics.delayedJobs++;
      logger.debug(`Job delayed in queue ${queueName}: ${jobId}`);
    });
  }

  /**
   * Register default processors
   */
  registerDefaultProcessors() {
    // Main data ingestion processor
    this.registerProcessor('data-ingestion', async (job) => {
      return await this.processDataIngestion(job.data);
    });

    // Critical data processor
    this.registerProcessor('critical-ingestion', async (job) => {
      return await this.processCriticalData(job.data);
    });

    // Batch processing processor
    this.registerProcessor('batch-processing', async (job) => {
      return await this.processBatchData(job.data);
    });

    logger.debug('Registered default queue processors');
  }

  /**
   * Register a processor for a specific queue
   */
  registerProcessor(queueName, processorFunction, concurrency = 1) {
    const queue = this.queues.get(queueName);
    if (!queue) {
      throw new Error(`Queue ${queueName} not found`);
    }

    queue.process(concurrency, processorFunction);
    this.processors.set(queueName, processorFunction);
    
    logger.info(`Registered processor for queue: ${queueName} with concurrency: ${concurrency}`);
  }

  /**
   * Enqueue data for processing
   */
  async enqueue(data, options = {}) {
    try {
      const queueName = this.determineQueue(data, options);
      const queue = this.queues.get(queueName);

      if (!queue) {
        throw new Error(`Queue ${queueName} not found`);
      }

      const jobOptions = {
        priority: options.priority || 0,
        delay: options.delay || 0,
        attempts: options.attempts || 3,
        ...options.jobOptions
      };

      const job = await queue.add(data, jobOptions);
      this.metrics.totalJobs++;

      logger.debug(`Enqueued data to ${queueName}: job ${job.id}`);
      return job;
    } catch (error) {
      logger.error('Failed to enqueue data:', error);
      throw error;
    }
  }

  /**
   * Determine which queue to use based on data and options
   */
  determineQueue(data, options) {
    // Critical data goes to high-priority queue
    if (options.critical || data.priority === 'critical') {
      return 'critical-ingestion';
    }

    // Batch data goes to batch processing queue
    if (options.batch || (Array.isArray(data.data) && data.data.length > 10)) {
      return 'batch-processing';
    }

    // Default to main ingestion queue
    return 'data-ingestion';
  }

  /**
   * Process regular data ingestion
   */
  async processDataIngestion(data) {
    try {
      logger.info(`Processing data ingestion for ${data.dataSourceId}`);

      // Store the transformed data
      await this.storeData(data);

      // Trigger real-time updates
      await this.triggerRealTimeUpdates(data);

      // Update metrics cache
      await this.updateMetricsCache(data);

      return {
        success: true,
        dataSourceId: data.dataSourceId,
        recordsProcessed: this.getRecordCount(data.data),
        timestamp: new Date()
      };
    } catch (error) {
      logger.error(`Failed to process data ingestion for ${data.dataSourceId}:`, error);
      throw error;
    }
  }

  /**
   * Process critical data with higher priority
   */
  async processCriticalData(data) {
    try {
      logger.info(`Processing critical data for ${data.dataSourceId}`);

      // Process immediately without normal queuing delays
      await this.storeData(data, { immediate: true });
      
      // Send immediate notifications
      await this.sendImmediateNotifications(data);

      // Trigger real-time updates with high priority
      await this.triggerRealTimeUpdates(data, { priority: 'high' });

      // Update metrics cache immediately
      await this.updateMetricsCache(data, { immediate: true });

      return {
        success: true,
        dataSourceId: data.dataSourceId,
        recordsProcessed: this.getRecordCount(data.data),
        priority: 'critical',
        timestamp: new Date()
      };
    } catch (error) {
      logger.error(`Failed to process critical data for ${data.dataSourceId}:`, error);
      throw error;
    }
  }

  /**
   * Process batch data efficiently
   */
  async processBatchData(data) {
    try {
      logger.info(`Processing batch data for ${data.dataSourceId}`);

      const batchSize = 50;
      const records = Array.isArray(data.data) ? data.data : [data.data];
      const batches = this.chunkArray(records, batchSize);

      let totalProcessed = 0;
      for (const batch of batches) {
        await this.processBatch(batch, data.dataSourceId);
        totalProcessed += batch.length;
      }

      // Update metrics after all batches
      await this.updateMetricsCache(data);

      return {
        success: true,
        dataSourceId: data.dataSourceId,
        recordsProcessed: totalProcessed,
        batchesProcessed: batches.length,
        timestamp: new Date()
      };
    } catch (error) {
      logger.error(`Failed to process batch data for ${data.dataSourceId}:`, error);
      throw error;
    }
  }

  /**
   * Store data in the analytics database
   */
  async storeData(data, options = {}) {
    try {
      const AnalyticsDB = require('../analytics/AnalyticsDataProvider');
      
      if (options.immediate) {
        // Store immediately for critical data
        await AnalyticsDB.storeIngestedData(data);
      } else {
        // Normal storage process
        await AnalyticsDB.storeIngestedData(data);
      }

      logger.debug(`Stored data for ${data.dataSourceId}: ${this.getRecordCount(data.data)} records`);
    } catch (error) {
      logger.error(`Failed to store data for ${data.dataSourceId}:`, error);
      throw error;
    }
  }

  /**
   * Trigger real-time updates
   */
  async triggerRealTimeUpdates(data, options = {}) {
    try {
      const RealtimeService = require('../realtime/RealtimeService');
      
      // Send updates to connected clients
      await RealtimeService.broadcastDataUpdate({
        dataSourceId: data.dataSourceId,
        updateType: 'data_ingestion',
        recordCount: this.getRecordCount(data.data),
        timestamp: new Date(),
        priority: options.priority || 'normal'
      });

      logger.debug(`Triggered real-time updates for ${data.dataSourceId}`);
    } catch (error) {
      logger.warn(`Failed to trigger real-time updates for ${data.dataSourceId}:`, error);
      // Don't throw - this is not critical for data processing
    }
  }

  /**
   * Update metrics cache
   */
  async updateMetricsCache(data, options = {}) {
    try {
      const MetricsCache = require('../metrics/MetricsCache');
      
      // Invalidate relevant cache entries
      await MetricsCache.invalidateDataSourceCache(data.dataSourceId);
      
      if (options.immediate) {
        // Recalculate metrics immediately for critical data
        await MetricsCache.recalculateMetrics(data.dataSourceId);
      }

      logger.debug(`Updated metrics cache for ${data.dataSourceId}`);
    } catch (error) {
      logger.warn(`Failed to update metrics cache for ${data.dataSourceId}:`, error);
      // Don't throw - this is not critical for data processing
    }
  }

  /**
   * Send immediate notifications for critical data
   */
  async sendImmediateNotifications(data) {
    try {
      const NotificationService = require('../notifications/NotificationService');
      
      await NotificationService.sendCriticalDataAlert({
        dataSourceId: data.dataSourceId,
        recordCount: this.getRecordCount(data.data),
        timestamp: new Date()
      });

      logger.debug(`Sent immediate notifications for ${data.dataSourceId}`);
    } catch (error) {
      logger.warn(`Failed to send immediate notifications for ${data.dataSourceId}:`, error);
      // Don't throw - this is not critical for data processing
    }
  }

  /**
   * Process a batch of records
   */
  async processBatch(batch, dataSourceId) {
    try {
      const AnalyticsDB = require('../analytics/AnalyticsDataProvider');
      await AnalyticsDB.storeBatchData(batch, dataSourceId);
      
      logger.debug(`Processed batch for ${dataSourceId}: ${batch.length} records`);
    } catch (error) {
      logger.error(`Failed to process batch for ${dataSourceId}:`, error);
      throw error;
    }
  }

  /**
   * Get record count from data
   */
  getRecordCount(data) {
    if (Array.isArray(data)) {
      return data.length;
    } else if (typeof data === 'object' && data !== null) {
      // Count all arrays in the object
      let count = 0;
      for (const value of Object.values(data)) {
        if (Array.isArray(value)) {
          count += value.length;
        }
      }
      return count || 1;
    }
    return 1;
  }

  /**
   * Chunk array into smaller batches
   */
  chunkArray(array, chunkSize) {
    const chunks = [];
    for (let i = 0; i < array.length; i += chunkSize) {
      chunks.push(array.slice(i, i + chunkSize));
    }
    return chunks;
  }

  /**
   * Get queue depth (number of waiting jobs)
   */
  async getDepth(queueName = 'data-ingestion') {
    const queue = this.queues.get(queueName);
    if (!queue) {
      return 0;
    }

    return await queue.count();
  }

  /**
   * Get queue statistics
   */
  async getStatistics() {
    const stats = {
      ...this.metrics,
      queues: {},
      timestamp: new Date()
    };

    for (const [queueName, queue] of this.queues) {
      const [waiting, active, completed, failed, delayed] = await Promise.all([
        queue.getWaiting(),
        queue.getActive(),
        queue.getCompleted(),
        queue.getFailed(),
        queue.getDelayed()
      ]);

      stats.queues[queueName] = {
        waiting: waiting.length,
        active: active.length,
        completed: completed.length,
        failed: failed.length,
        delayed: delayed.length,
        total: waiting.length + active.length + completed.length + failed.length + delayed.length
      };
    }

    return stats;
  }

  /**
   * Get queue health status
   */
  async getHealthStatus() {
    const health = {
      status: 'healthy',
      issues: [],
      queues: {},
      timestamp: new Date()
    };

    for (const [queueName, queue] of this.queues) {
      try {
        const [waiting, active, failed] = await Promise.all([
          queue.getWaiting(),
          queue.getActive(),
          queue.getFailed()
        ]);

        const queueHealth = {
          status: 'healthy',
          waiting: waiting.length,
          active: active.length,
          failed: failed.length
        };

        // Check for issues
        if (failed.length > 10) {
          queueHealth.status = 'unhealthy';
          health.issues.push(`High failure rate in queue ${queueName}`);
        }

        if (waiting.length > 1000) {
          queueHealth.status = 'degraded';
          health.issues.push(`High queue depth in ${queueName}`);
        }

        health.queues[queueName] = queueHealth;

        if (queueHealth.status === 'unhealthy') {
          health.status = 'unhealthy';
        } else if (queueHealth.status === 'degraded' && health.status === 'healthy') {
          health.status = 'degraded';
        }
      } catch (error) {
        health.status = 'unhealthy';
        health.issues.push(`Failed to check health of queue ${queueName}: ${error.message}`);
        health.queues[queueName] = { status: 'error', error: error.message };
      }
    }

    return health;
  }

  /**
   * Pause a queue
   */
  async pauseQueue(queueName) {
    const queue = this.queues.get(queueName);
    if (queue) {
      await queue.pause();
      logger.info(`Paused queue: ${queueName}`);
    }
  }

  /**
   * Resume a queue
   */
  async resumeQueue(queueName) {
    const queue = this.queues.get(queueName);
    if (queue) {
      await queue.resume();
      logger.info(`Resumed queue: ${queueName}`);
    }
  }

  /**
   * Clean queue (remove completed/failed jobs)
   */
  async cleanQueue(queueName, grace = 3600000) { // 1 hour default
    const queue = this.queues.get(queueName);
    if (queue) {
      await queue.clean(grace, 'completed');
      await queue.clean(grace, 'failed');
      logger.info(`Cleaned queue: ${queueName}`);
    }
  }

  /**
   * Start queue monitoring
   */
  startQueueMonitoring() {
    // Update metrics every 30 seconds
    setInterval(async () => {
      try {
        await this.updateQueueMetrics();
      } catch (error) {
        logger.error('Failed to update queue metrics:', error);
      }
    }, 30000);

    // Clean queues every hour
    setInterval(async () => {
      try {
        for (const queueName of this.queues.keys()) {
          await this.cleanQueue(queueName);
        }
      } catch (error) {
        logger.error('Failed to clean queues:', error);
      }
    }, 3600000);

    logger.info('Started queue monitoring');
  }

  /**
   * Update queue metrics
   */
  async updateQueueMetrics() {
    let totalActive = 0;
    let totalWaiting = 0;
    let totalDelayed = 0;

    for (const queue of this.queues.values()) {
      const [active, waiting, delayed] = await Promise.all([
        queue.getActive(),
        queue.getWaiting(),
        queue.getDelayed()
      ]);

      totalActive += active.length;
      totalWaiting += waiting.length;
      totalDelayed += delayed.length;
    }

    this.metrics.activeJobs = totalActive;
    this.metrics.waitingJobs = totalWaiting;
    this.metrics.delayedJobs = totalDelayed;
  }

  /**
   * Shutdown all queues
   */
  async shutdown() {
    logger.info('Shutting down Ingestion Queue Manager...');

    const shutdownPromises = Array.from(this.queues.values()).map(queue => queue.close());
    await Promise.all(shutdownPromises);

    this.queues.clear();
    this.processors.clear();

    logger.info('Ingestion Queue Manager shutdown complete');
  }
}

module.exports = IngestionQueue;