const logger = require('../../utils/logger');
const PollingJobManager = require('./PollingJobManager');
const DataSourceRegistry = require('./DataSourceRegistry');
const DataValidator = require('./DataValidator');
const RateLimiter = require('./RateLimiter');
const DataTransformer = require('./DataTransformer');
const IngestionQueue = require('./IngestionQueue');
const ErrorHandler = require('./ErrorHandler');

/**
 * Central Data Ingestion Manager
 * Orchestrates data collection from multiple external sources
 */
class DataIngestionManager {
  constructor() {
    this.pollingJobManager = new PollingJobManager();
    this.dataSourceRegistry = new DataSourceRegistry();
    this.dataValidator = new DataValidator();
    this.rateLimiter = new RateLimiter();
    this.dataTransformer = new DataTransformer();
    this.ingestionQueue = new IngestionQueue();
    this.errorHandler = new ErrorHandler();
    
    this.isInitialized = false;
  this.queuesDisabled = false;
    this.activeJobs = new Map();
    this.metrics = {
      totalIngestedRecords: 0,
      failedIngestions: 0,
      averageIngestionTime: 0,
      activeDataSources: 0,
      lastIngestionTime: null
    };
  }

  /**
   * Initialize the data ingestion system
   */
  async initialize() {
    try {
      logger.info('Initializing Data Ingestion Manager...');

      // Respect Redis/queue disabling flag
      const redisEnabled = String(process.env.REDIS_ENABLED || 'true').toLowerCase();
      if (redisEnabled === 'false' || redisEnabled === '0' || redisEnabled === 'no') {
        this.queuesDisabled = true;
        logger.warn('Data Ingestion Manager: queues are disabled (REDIS_ENABLED=false); skipping IngestionQueue initialization');
      }

      // Initialize components
      await this.dataSourceRegistry.initialize();
      await this.pollingJobManager.initialize();
      if (!this.queuesDisabled) {
        await this.ingestionQueue.initialize();
      }
      await this.rateLimiter.initialize();

      // Register default data sources
      await this.registerDefaultDataSources();

      // Start monitoring and health checks
      this.startHealthMonitoring();

      this.isInitialized = true;
      logger.info('Data Ingestion Manager initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize Data Ingestion Manager:', error);
      throw error;
    }
  }

  /**
   * Register a new data source for ingestion
   */
  async registerDataSource(config) {
    try {
      const validatedConfig = await this.dataValidator.validateDataSourceConfig(config);
      const dataSource = await this.dataSourceRegistry.register(validatedConfig);
      
      logger.info(`Registered data source: ${config.name} (${config.type})`);
      this.metrics.activeDataSources++;
      
      return dataSource;
    } catch (error) {
      logger.error(`Failed to register data source ${config.name}:`, error);
      throw error;
    }
  }

  /**
   * Start ingestion for a specific data source
   */
  async startIngestion(dataSourceId, options = {}) {
    try {
      const dataSource = this.dataSourceRegistry.get(dataSourceId);
      if (!dataSource) {
        throw new Error(`Data source ${dataSourceId} not found`);
      }

      const job = await this.pollingJobManager.createJob({
        dataSourceId,
        pollInterval: options.pollInterval || dataSource.config.defaultPollInterval,
        maxRetries: options.maxRetries || 3,
        rateLimitConfig: dataSource.config.rateLimit,
        onData: async (data) => await this.processIngestedData(dataSourceId, data),
        onError: async (error) => await this.handleIngestionError(dataSourceId, error)
      });

      this.activeJobs.set(dataSourceId, job);
      await job.start();

      logger.info(`Started ingestion for data source: ${dataSourceId}`);
      return job;
    } catch (error) {
      logger.error(`Failed to start ingestion for ${dataSourceId}:`, error);
      throw error;
    }
  }

  /**
   * Stop ingestion for a specific data source
   */
  async stopIngestion(dataSourceId) {
    try {
      const job = this.activeJobs.get(dataSourceId);
      if (job) {
        await job.stop();
        this.activeJobs.delete(dataSourceId);
        logger.info(`Stopped ingestion for data source: ${dataSourceId}`);
      }
    } catch (error) {
      logger.error(`Failed to stop ingestion for ${dataSourceId}:`, error);
      throw error;
    }
  }

  /**
   * Process ingested data through the pipeline
   */
  async processIngestedData(dataSourceId, rawData) {
    const startTime = Date.now();
    
    try {
      // 1. Apply rate limiting
      await this.rateLimiter.checkLimit(dataSourceId);

      // 2. Validate incoming data
      const validatedData = await this.dataValidator.validateIncomingData(
        dataSourceId, 
        rawData
      );

      // 3. Transform data to standard format
      const transformedData = await this.dataTransformer.transform(
        dataSourceId,
        validatedData
      );

      // 4. Queue for processing (skip when queues disabled)
      if (this.queuesDisabled) {
        logger.warn(`IngestionQueue disabled; dropping enqueued task for ${dataSourceId} (records: ${Array.isArray(transformedData) ? transformedData.length : 1})`);
      } else {
        await this.ingestionQueue.enqueue({
          dataSourceId,
          data: transformedData,
          timestamp: new Date(),
          metadata: {
            originalSize: JSON.stringify(rawData).length,
            transformedSize: JSON.stringify(transformedData).length,
            processingTime: Date.now() - startTime
          }
        });
      }

      // Update metrics
      this.updateMetrics(startTime);
      
      logger.debug(`Successfully processed data from ${dataSourceId}: ${transformedData.length} records`);
    } catch (error) {
      this.metrics.failedIngestions++;
      await this.handleIngestionError(dataSourceId, error);
    }
  }

  /**
   * Handle ingestion errors with retry logic
   */
  async handleIngestionError(dataSourceId, error) {
    try {
      const errorResult = await this.errorHandler.handleError(dataSourceId, error);
      
      if (errorResult.shouldRetry) {
        logger.warn(`Scheduling retry for ${dataSourceId}: ${error.message}`);
        // The PollingJobManager will handle retries based on its configuration
      } else {
        logger.error(`Permanent failure for ${dataSourceId}: ${error.message}`);
        await this.stopIngestion(dataSourceId);
      }
    } catch (handlerError) {
      logger.error(`Error handler failed for ${dataSourceId}:`, handlerError);
    }
  }

  /**
   * Register default data sources
   */
  async registerDefaultDataSources() {
    const defaultSources = [
      {
        id: 'jira',
        name: 'Jira Integration',
        type: 'jira',
        enabled: false,
        config: {
          baseUrl: process.env.JIRA_BASE_URL,
          apiToken: process.env.JIRA_API_TOKEN,
          defaultPollInterval: 300000, // 5 minutes
          rateLimit: { requests: 100, window: 60000 } // 100 requests per minute
        }
      },
      {
        id: 'github',
        name: 'GitHub Integration',
        type: 'github',
        enabled: false,
        config: {
          token: process.env.GITHUB_TOKEN,
          defaultPollInterval: 600000, // 10 minutes
          rateLimit: { requests: 5000, window: 3600000 } // 5000 requests per hour
        }
      },
      {
        id: 'gitlab',
        name: 'GitLab Integration',
        type: 'gitlab',
        enabled: false,
        config: {
          baseUrl: process.env.GITLAB_BASE_URL || 'https://gitlab.com',
          token: process.env.GITLAB_TOKEN,
          defaultPollInterval: 600000, // 10 minutes
          rateLimit: { requests: 2000, window: 60000 } // 2000 requests per minute
        }
      }
    ];

    for (const source of defaultSources) {
      try {
        if (this.isDataSourceConfigured(source)) {
          await this.registerDataSource(source);
        } else {
          logger.info(`Skipping ${source.name} - not configured`);
        }
      } catch (error) {
        logger.warn(`Failed to register ${source.name}:`, error.message);
      }
    }
  }

  /**
   * Check if data source is properly configured
   */
  isDataSourceConfigured(source) {
    switch (source.type) {
      case 'jira':
        return source.config.baseUrl && source.config.apiToken;
      case 'github':
        return source.config.token;
      case 'gitlab':
        return source.config.token;
      default:
        return false;
    }
  }

  /**
   * Start health monitoring
   */
  startHealthMonitoring() {
    setInterval(async () => {
      try {
        await this.performHealthCheck();
      } catch (error) {
        logger.error('Health check failed:', error);
      }
    }, 60000); // Every minute
  }

  /**
   * Perform system health check
   */
  async performHealthCheck() {
    const health = {
      timestamp: new Date(),
      status: 'healthy',
      activeJobs: this.activeJobs.size,
      queueDepth: this.queuesDisabled ? 0 : await this.ingestionQueue.getDepth(),
      metrics: this.metrics
    };

    // Check if any jobs are failing consistently
    for (const [dataSourceId, job] of this.activeJobs) {
      const jobHealth = await job.getHealth();
      if (jobHealth.status === 'unhealthy') {
        health.status = 'degraded';
        health.issues = health.issues || [];
        health.issues.push(`Data source ${dataSourceId} is unhealthy`);
      }
    }

    logger.debug('Data ingestion health check:', health);
    return health;
  }

  /**
   * Update ingestion metrics
   */
  updateMetrics(startTime) {
    this.metrics.totalIngestedRecords++;
    this.metrics.lastIngestionTime = new Date();
    
    const processingTime = Date.now() - startTime;
    this.metrics.averageIngestionTime = (
      (this.metrics.averageIngestionTime * (this.metrics.totalIngestedRecords - 1) + processingTime) /
      this.metrics.totalIngestedRecords
    );
  }

  /**
   * Get system metrics
   */
  getMetrics() {
    return {
      ...this.metrics,
      activeJobs: Array.from(this.activeJobs.keys()),
      uptime: this.isInitialized ? Date.now() - this.metrics.lastIngestionTime : 0
    };
  }

  /**
   * Graceful shutdown
   */
  async shutdown() {
    try {
      logger.info('Shutting down Data Ingestion Manager...');

      // Stop all active jobs
      for (const [dataSourceId] of this.activeJobs) {
        await this.stopIngestion(dataSourceId);
      }

      // Shutdown components
      await this.pollingJobManager.shutdown();
      await this.ingestionQueue.shutdown();

      this.isInitialized = false;
      logger.info('Data Ingestion Manager shutdown complete');
    } catch (error) {
      logger.error('Error during shutdown:', error);
      throw error;
    }
  }
}

module.exports = DataIngestionManager;