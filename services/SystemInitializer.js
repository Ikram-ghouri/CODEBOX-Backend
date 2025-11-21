const QueueManager = require('./queue/QueueManager');
const QueueProcessors = require('./queue/QueueProcessors');
const AnalyticsProcessor = require('./analytics/AnalyticsProcessor');
const WebhookManager = require('./webhooks/WebhookManager');
const RealTimeMetricsService = require('./realtime/RealTimeMetricsService');
const VisualizationManager = require('./visualization/VisualizationManager');
const DataIngestionManager = require('./dataIngestion/DataIngestionManager');
const MonitoringManager = require('./monitoring/MonitoringManager');
const logger = require('../utils/logger');

/**
 * System Initializer
 * Coordinates startup of all major system components
 */
class SystemInitializer {
  constructor() {
    this.components = new Map();
    this.isInitialized = false;
  }

  /**
   * Initialize all system components in correct order
   */
  async initialize(server = null) {
    try {
      logger.info('Starting system initialization...');

      let minimalInit = String(process.env.MINIMAL_INIT || 'false').toLowerCase() === 'true';
      // If Redis/queues are disabled, prefer minimal init to avoid heavy dependencies
      const redisEnabledEnv = String(process.env.REDIS_ENABLED || 'true').toLowerCase();
      if (redisEnabledEnv === 'false' || redisEnabledEnv === '0' || redisEnabledEnv === 'no') {
        minimalInit = true;
      }
      if (minimalInit) {
        logger.warn('MINIMAL_INIT=true: Skipping heavy component initialization');
        // Initialize only essential lightweight components (e.g., monitoring)
        await this.initializeComponent('MonitoringManager', MonitoringManager);
        // Optionally bring up real-time metrics if server provided
        if (server) {
            // Initialize real-time metrics service only when explicitly enabled to avoid conflicts
            if (server && String(process.env.ENABLE_REALTIME_METRICS || 'false').toLowerCase() === 'true') {
              await this.initializeComponent('RealTimeMetricsService', RealTimeMetricsService, server);
            }
        }
        this.isInitialized = true;
        logger.info('Minimal system initialization completed successfully');
        return true;
      }

      // Component enable flags (default true unless explicitly disabled)
      const enabled = (name, def=true) => {
        const raw = process.env[`ENABLE_${name}`];
        if (raw == null) return def; // use default
        return !['false','0','no'].includes(raw.toLowerCase());
      };

      // Initialize components in dependency order with gating
      let queueManagerReady = false;
      if (enabled('QUEUES')) {
        try {
          await this.initializeComponent('QueueManager', QueueManager);
          queueManagerReady = !QueueManager.isDisabled || !QueueManager.isDisabled();
        } catch (err) {
          logger.error('QueueManager failed to initialize:', err.message);
          logger.warn('Continuing without queues...');
        }

        if (queueManagerReady) {
          if (enabled('QUEUE_PROCESSORS')) {
            try {
              await this.initializeComponent('QueueProcessors', QueueProcessors);
            } catch (err) {
              logger.error('QueueProcessors failed to initialize:', err.message);
            }
          } else {
            logger.warn('ENABLE_QUEUE_PROCESSORS=false: Skipping QueueProcessors');
          }
        } else {
          logger.warn('Skipping QueueProcessors initialization because queues are disabled or failed');
        }
      } else {
        logger.warn('ENABLE_QUEUES=false: Skipping QueueManager / QueueProcessors');
      }

      if (enabled('ANALYTICS')) {
        try {
          await this.initializeComponent('AnalyticsProcessor', AnalyticsProcessor);
        } catch (err) {
          logger.error('AnalyticsProcessor failed to initialize:', err.message);
        }
      } else {
        logger.warn('ENABLE_ANALYTICS=false: Skipping AnalyticsProcessor');
      }

      if (enabled('WEBHOOKS')) {
        try {
          await this.initializeComponent('WebhookManager', WebhookManager);
        } catch (err) {
          logger.error('WebhookManager failed to initialize:', err.message);
        }
      } else {
        logger.warn('ENABLE_WEBHOOKS=false: Skipping WebhookManager');
      }

      if (enabled('VISUALIZATION')) {
        try {
          await this.initializeComponent('VisualizationManager', VisualizationManager);
        } catch (err) {
          logger.error('VisualizationManager failed to initialize:', err.message);
        }
      } else {
        logger.warn('ENABLE_VISUALIZATION=false: Skipping VisualizationManager');
      }

      if (enabled('DATA_INGESTION')) {
        try {
          await this.initializeComponent('DataIngestionManager', DataIngestionManager);
        } catch (err) {
          logger.error('DataIngestionManager failed to initialize:', err.message);
        }
      } else {
        logger.warn('ENABLE_DATA_INGESTION=false: Skipping DataIngestionManager');
      }

      // Monitoring is lightweight; keep always unless explicitly disabled
      if (enabled('MONITORING')) {
        try {
          await this.initializeComponent('MonitoringManager', MonitoringManager);
        } catch (err) {
          logger.error('MonitoringManager failed to initialize:', err.message);
        }
      } else {
        logger.warn('ENABLE_MONITORING=false: Skipping MonitoringManager');
      }
      
      // Initialize real-time service with server if provided
      if (server) {
          // Initialize real-time metrics service only when explicitly enabled to avoid conflicts
          if (server && String(process.env.ENABLE_REALTIME_METRICS || 'false').toLowerCase() === 'true') {
            try {
              await this.initializeComponent('RealTimeMetricsService', RealTimeMetricsService, server);
            } catch (err) {
              logger.error('RealTimeMetricsService failed to initialize:', err.message);
            }
          }
      }

      // Setup recurring jobs only when queues are enabled
      if (queueManagerReady) {
        try {
          await this.setupRecurringJobs();
        } catch (err) {
          logger.error('Failed to setup recurring jobs:', err.message);
        }
      } else {
        logger.warn('Skipping recurring jobs setup (queues disabled or failed)');
      }

      this.isInitialized = true;
      logger.info('System initialization completed successfully');

      return true;
    } catch (error) {
      logger.error('System initialization failed:', error);
      // Don't shutdown - allow server to run even if some components failed
      return false;
    }
  }

  /**
   * Initialize individual component with error handling
   */
  async initializeComponent(name, component, ...args) {
    try {
      logger.info(`Initializing ${name}...`);
      
      const startTime = Date.now();
      const result = await component.initialize(...args);
      const duration = Date.now() - startTime;

      if (result) {
        this.components.set(name, { component, status: 'initialized', duration });
        logger.info(`${name} initialized successfully in ${duration}ms`);
      } else {
        throw new Error(`${name} initialization returned false`);
      }
    } catch (error) {
      logger.error(`Failed to initialize ${name}:`, error);
      this.components.set(name, { component, status: 'failed', error: error.message });
      throw error;
    }
  }

  /**
   * Setup recurring background jobs
   */
  async setupRecurringJobs() {
    try {
      logger.info('Setting up recurring jobs...');

      // Daily analytics processing (every day at 1 AM)
      await QueueManager.scheduleRecurringJob(
        'analytics-processing',
        'daily-metrics-processing',
        { type: 'daily_processing' },
        '0 1 * * *'
      );

      // Hourly active sprint updates
      await QueueManager.scheduleRecurringJob(
        'analytics-processing',
        'hourly-sprint-updates',
        { type: 'sprint_updates' },
        '0 * * * *'
      );

      // Weekly team performance reports (every Monday at 9 AM)
      await QueueManager.scheduleRecurringJob(
        'report-generation',
        'weekly-team-reports',
        { type: 'weekly_team_report' },
        '0 9 * * 1'
      );

      // Queue cleanup (every day at 3 AM)
      await QueueManager.scheduleRecurringJob(
        'data-sync',
        'queue-cleanup',
        { type: 'cleanup' },
        '0 3 * * *'
      );

      // Integration polling (every 15 minutes)
      await QueueManager.scheduleRecurringJob(
        'integration-polling',
        'poll-integrations',
        { type: 'poll_all' },
        '*/15 * * * *'
      );

      logger.info('Recurring jobs setup completed');
    } catch (error) {
      logger.error('Failed to setup recurring jobs:', error);
      throw error;
    }
  }

  /**
   * Get system health status
   */
  async getSystemHealth() {
    const health = {
      status: this.isInitialized ? 'healthy' : 'initializing',
      timestamp: new Date(),
      components: {},
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      version: process.env.npm_package_version || '1.0.0'
    };

    // Check each component
    for (const [name, info] of this.components) {
      try {
        if (info.component.healthCheck) {
          health.components[name] = await info.component.healthCheck();
        } else {
          health.components[name] = {
            status: info.status,
            duration: info.duration,
            error: info.error
          };
        }
      } catch (error) {
        health.components[name] = {
          status: 'error',
          error: error.message
        };
      }
    }

    // Overall system status
    const componentStatuses = Object.values(health.components);
    const hasErrors = componentStatuses.some(c => c.status === 'error' || c.status === 'failed');
    const allHealthy = componentStatuses.every(c => c.status === 'healthy' || c.status === 'initialized');

    if (hasErrors) {
      health.status = 'degraded';
    } else if (allHealthy && this.isInitialized) {
      health.status = 'healthy';
    } else {
      health.status = 'initializing';
    }

    return health;
  }

  /**
   * Get detailed system statistics
   */
  async getSystemStats() {
    const stats = {
      timestamp: new Date(),
      components: this.components.size,
      initialized: this.isInitialized,
      queues: {},
      analytics: {},
      webhooks: {}
    };

    try {
      // Queue statistics
      if (this.components.has('QueueManager')) {
        stats.queues = await QueueManager.getAllQueueStats();
      }

      // Analytics statistics
      if (this.components.has('AnalyticsProcessor')) {
        // Add analytics stats if available
        stats.analytics = {
          processor: 'available',
          // Add more specific analytics stats
        };
      }

      // Webhook statistics
      if (this.components.has('WebhookManager')) {
        stats.webhooks = await WebhookManager.getWebhookStats();
      }

    } catch (error) {
      logger.error('Failed to get system stats:', error);
      stats.error = error.message;
    }

    return stats;
  }

  /**
   * Graceful shutdown of all components
   */
  async shutdown() {
    logger.info('Starting system shutdown...');

    const shutdownPromises = [];

    // Shutdown components in reverse order
    const shutdownOrder = ['WebhookManager', 'AnalyticsProcessor', 'QueueProcessors', 'QueueManager'];

    for (const componentName of shutdownOrder) {
      const componentInfo = this.components.get(componentName);
      if (componentInfo && componentInfo.component.shutdown) {
        shutdownPromises.push(
          componentInfo.component.shutdown().catch(error => {
            logger.error(`Error shutting down ${componentName}:`, error);
          })
        );
      }
    }

    // Wait for all shutdowns to complete
    await Promise.all(shutdownPromises);

    this.isInitialized = false;
    this.components.clear();

    logger.info('System shutdown completed');
  }

  /**
   * Restart specific component
   */
  async restartComponent(componentName) {
    const componentInfo = this.components.get(componentName);
    if (!componentInfo) {
      throw new Error(`Component ${componentName} not found`);
    }

    try {
      logger.info(`Restarting component ${componentName}...`);

      // Shutdown component if it has shutdown method
      if (componentInfo.component.shutdown) {
        await componentInfo.component.shutdown();
      }

      // Reinitialize component
      await this.initializeComponent(componentName, componentInfo.component);

      logger.info(`Component ${componentName} restarted successfully`);
      return true;
    } catch (error) {
      logger.error(`Failed to restart component ${componentName}:`, error);
      throw error;
    }
  }

  /**
   * Get component information
   */
  getComponentInfo(componentName) {
    return this.components.get(componentName) || null;
  }

  /**
   * List all components
   */
  listComponents() {
    const components = [];
    for (const [name, info] of this.components) {
      components.push({
        name,
        status: info.status,
        duration: info.duration,
        error: info.error
      });
    }
    return components;
  }

  /**
   * Check if system is ready
   */
  isReady() {
    return this.isInitialized && this.components.size > 0;
  }

  /**
   * Wait for system to be ready
   */
  async waitForReady(timeout = 30000) {
    const startTime = Date.now();
    
    while (!this.isReady() && (Date.now() - startTime) < timeout) {
      await new Promise(resolve => setTimeout(resolve, 1000));
    }

    if (!this.isReady()) {
      throw new Error('System failed to initialize within timeout');
    }

    return true;
  }
}

module.exports = new SystemInitializer();