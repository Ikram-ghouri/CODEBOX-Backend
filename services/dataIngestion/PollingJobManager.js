const EventEmitter = require('events');
const cron = require('node-cron');
const logger = require('../../utils/logger');

/**
 * Manages polling jobs for data sources
 */
class PollingJobManager extends EventEmitter {
  constructor() {
    super();
    this.jobs = new Map();
    this.isInitialized = false;
    this.globalConfig = {
      maxConcurrentJobs: 10,
      defaultRetryDelay: 5000,
      maxRetryDelay: 300000, // 5 minutes
      retryMultiplier: 2
    };
  }

  async initialize() {
    this.isInitialized = true;
    logger.info('Polling Job Manager initialized');
  }

  /**
   * Create a new polling job
   */
  async createJob(config) {
    const job = new PollingJob(config, this.globalConfig);
    this.jobs.set(config.dataSourceId, job);
    
    // Forward job events
    job.on('data', (data) => this.emit('data', config.dataSourceId, data));
    job.on('error', (error) => this.emit('error', config.dataSourceId, error));
    job.on('status', (status) => this.emit('status', config.dataSourceId, status));

    logger.info(`Created polling job for data source: ${config.dataSourceId}`);
    return job;
  }

  /**
   * Get a job by data source ID
   */
  getJob(dataSourceId) {
    return this.jobs.get(dataSourceId);
  }

  /**
   * Remove a job
   */
  async removeJob(dataSourceId) {
    const job = this.jobs.get(dataSourceId);
    if (job) {
      await job.stop();
      this.jobs.delete(dataSourceId);
      logger.info(`Removed polling job for data source: ${dataSourceId}`);
    }
  }

  /**
   * Get all active jobs
   */
  getActiveJobs() {
    return Array.from(this.jobs.values()).filter(job => job.isActive());
  }

  /**
   * Get job statistics
   */
  getStatistics() {
    const stats = {
      totalJobs: this.jobs.size,
      activeJobs: 0,
      stoppedJobs: 0,
      failedJobs: 0,
      totalExecutions: 0,
      totalErrors: 0
    };

    for (const job of this.jobs.values()) {
      const jobStats = job.getStatistics();
      if (job.isActive()) stats.activeJobs++;
      else if (job.status === 'failed') stats.failedJobs++;
      else stats.stoppedJobs++;
      
      stats.totalExecutions += jobStats.executions;
      stats.totalErrors += jobStats.errors;
    }

    return stats;
  }

  /**
   * Shutdown all jobs
   */
  async shutdown() {
    logger.info('Shutting down Polling Job Manager...');
    
    const shutdownPromises = Array.from(this.jobs.values()).map(job => job.stop());
    await Promise.all(shutdownPromises);
    
    this.jobs.clear();
    this.isInitialized = false;
    logger.info('Polling Job Manager shutdown complete');
  }
}

/**
 * Individual polling job for a data source
 */
class PollingJob extends EventEmitter {
  constructor(config, globalConfig) {
    super();
    this.config = config;
    this.globalConfig = globalConfig;
    
    this.dataSourceId = config.dataSourceId;
    this.pollInterval = config.pollInterval || 300000; // 5 minutes default
    this.maxRetries = config.maxRetries || 3;
    this.onData = config.onData;
    this.onError = config.onError;
    
    this.status = 'stopped';
    this.intervalId = null;
    this.cronJob = null;
    this.retryCount = 0;
    this.lastExecution = null;
    this.lastSuccess = null;
    this.lastError = null;
    
    this.statistics = {
      executions: 0,
      successes: 0,
      errors: 0,
      totalExecutionTime: 0,
      averageExecutionTime: 0
    };
  }

  /**
   * Start the polling job
   */
  async start() {
    if (this.status === 'running') {
      logger.warn(`Polling job for ${this.dataSourceId} is already running`);
      return;
    }

    this.status = 'running';
    this.retryCount = 0;

    // Schedule the job based on configuration
    if (this.config.cronExpression) {
      this.startCronJob();
    } else {
      this.startIntervalJob();
    }

    this.emit('status', { status: 'started', timestamp: new Date() });
    logger.info(`Started polling job for ${this.dataSourceId} with ${this.pollInterval}ms interval`);
  }

  /**
   * Start interval-based polling
   */
  startIntervalJob() {
    this.intervalId = setInterval(async () => {
      await this.executePolling();
    }, this.pollInterval);

    // Execute immediately
    setImmediate(() => this.executePolling());
  }

  /**
   * Start cron-based polling
   */
  startCronJob() {
    this.cronJob = cron.schedule(this.config.cronExpression, async () => {
      await this.executePolling();
    }, {
      scheduled: false
    });

    this.cronJob.start();
  }

  /**
   * Execute polling operation
   */
  async executePolling() {
    if (this.status !== 'running') {
      return;
    }

    const startTime = Date.now();
    this.lastExecution = new Date();
    this.statistics.executions++;

    try {
      logger.debug(`Executing polling for ${this.dataSourceId}`);

      // Get data from the data source
      const data = await this.fetchDataFromSource();

      if (data && (Array.isArray(data) ? data.length > 0 : Object.keys(data).length > 0)) {
        // Process the data through the callback
        if (this.onData) {
          await this.onData(data);
        }

        this.emit('data', data);
        this.lastSuccess = new Date();
        this.statistics.successes++;
        this.retryCount = 0; // Reset retry count on success

        logger.debug(`Successfully polled ${this.dataSourceId}: ${Array.isArray(data) ? data.length : 'object'} items`);
      } else {
        logger.debug(`No new data from ${this.dataSourceId}`);
      }

      // Update execution time statistics
      const executionTime = Date.now() - startTime;
      this.updateExecutionStats(executionTime);

    } catch (error) {
      this.statistics.errors++;
      this.lastError = { error: error.message, timestamp: new Date() };
      
      logger.error(`Polling failed for ${this.dataSourceId}:`, error);
      
      await this.handlePollingError(error);
    }
  }

  /**
   * Fetch data from the configured data source
   */
  async fetchDataFromSource() {
    const DataSourceRegistry = require('./DataSourceRegistry');
    const dataSource = DataSourceRegistry.get(this.dataSourceId);
    
    if (!dataSource) {
      throw new Error(`Data source ${this.dataSourceId} not found`);
    }

    return await dataSource.fetchData();
  }

  /**
   * Handle polling errors with retry logic
   */
  async handlePollingError(error) {
    this.retryCount++;

    if (this.onError) {
      try {
        await this.onError(error);
      } catch (callbackError) {
        logger.error(`Error callback failed for ${this.dataSourceId}:`, callbackError);
      }
    }

    this.emit('error', {
      error: error.message,
      retryCount: this.retryCount,
      maxRetries: this.maxRetries,
      timestamp: new Date()
    });

    // Check if we should retry
    if (this.retryCount >= this.maxRetries) {
      logger.error(`Max retries exceeded for ${this.dataSourceId}, stopping job`);
      this.status = 'failed';
      await this.stop();
    } else {
      // Schedule retry with exponential backoff
      const retryDelay = Math.min(
        this.globalConfig.defaultRetryDelay * Math.pow(this.globalConfig.retryMultiplier, this.retryCount - 1),
        this.globalConfig.maxRetryDelay
      );

      logger.warn(`Scheduling retry ${this.retryCount}/${this.maxRetries} for ${this.dataSourceId} in ${retryDelay}ms`);
      
      setTimeout(() => {
        if (this.status === 'running') {
          this.executePolling();
        }
      }, retryDelay);
    }
  }

  /**
   * Stop the polling job
   */
  async stop() {
    if (this.status === 'stopped') {
      return;
    }

    this.status = 'stopped';

    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }

    if (this.cronJob) {
      this.cronJob.stop();
      this.cronJob = null;
    }

    this.emit('status', { status: 'stopped', timestamp: new Date() });
    logger.info(`Stopped polling job for ${this.dataSourceId}`);
  }

  /**
   * Update execution time statistics
   */
  updateExecutionStats(executionTime) {
    this.statistics.totalExecutionTime += executionTime;
    this.statistics.averageExecutionTime = this.statistics.totalExecutionTime / this.statistics.executions;
  }

  /**
   * Check if job is active
   */
  isActive() {
    return this.status === 'running';
  }

  /**
   * Get job health status
   */
  async getHealth() {
    const now = Date.now();
    const timeSinceLastExecution = this.lastExecution ? now - this.lastExecution.getTime() : Infinity;
    const timeSinceLastSuccess = this.lastSuccess ? now - this.lastSuccess.getTime() : Infinity;

    let status = 'healthy';
    const issues = [];

    // Check if job is running but hasn't executed recently
    if (this.status === 'running' && timeSinceLastExecution > this.pollInterval * 2) {
      status = 'unhealthy';
      issues.push('Job not executing as scheduled');
    }

    // Check if there have been recent successes
    if (timeSinceLastSuccess > this.pollInterval * 5) {
      status = 'unhealthy';
      issues.push('No successful executions recently');
    }

    // Check error rate
    const errorRate = this.statistics.executions > 0 ? 
      this.statistics.errors / this.statistics.executions : 0;
    
    if (errorRate > 0.5) {
      status = 'unhealthy';
      issues.push('High error rate');
    }

    return {
      status,
      issues,
      statistics: this.statistics,
      lastExecution: this.lastExecution,
      lastSuccess: this.lastSuccess,
      lastError: this.lastError,
      retryCount: this.retryCount
    };
  }

  /**
   * Get job statistics
   */
  getStatistics() {
    return {
      ...this.statistics,
      status: this.status,
      retryCount: this.retryCount,
      lastExecution: this.lastExecution,
      lastSuccess: this.lastSuccess,
      lastError: this.lastError
    };
  }
}

module.exports = PollingJobManager;