const prometheus = require('prom-client');
const logger = require('../../utils/logger');
const HealthCheckService = require('./HealthCheckService');
const MetricsCollector = require('./MetricsCollector');
const PerformanceMonitor = require('./PerformanceMonitor');
const LogAggregator = require('./LogAggregator');
const AlertManager = require('./AlertManager');

/**
 * Central Monitoring & Observability Manager
 * Coordinates all monitoring, metrics, logging, and alerting functionality
 */
class MonitoringManager {
  constructor() {
    this.isInitialized = false;
    this.healthCheckService = new HealthCheckService();
    this.metricsCollector = new MetricsCollector();
    this.performanceMonitor = new PerformanceMonitor();
    this.logAggregator = new LogAggregator();
    this.alertManager = new AlertManager();
    
    this.monitoringConfig = {
      enabled: process.env.MONITORING_ENABLED !== 'false',
      prometheusEnabled: process.env.PROMETHEUS_ENABLED !== 'false',
      metricsPort: process.env.METRICS_PORT || 9090,
      healthCheckInterval: parseInt(process.env.HEALTH_CHECK_INTERVAL) || 30000, // 30 seconds
      metricsInterval: parseInt(process.env.METRICS_INTERVAL) || 15000, // 15 seconds
      alertsEnabled: process.env.ALERTS_ENABLED !== 'false'
    };

    this.systemMetrics = {
      startTime: Date.now(),
      uptime: 0,
      totalRequests: 0,
      totalErrors: 0,
      averageResponseTime: 0,
      activeConnections: 0,
      memoryUsage: {},
      cpuUsage: 0
    };

    this.monitoringIntervals = new Map();
  }

  /**
   * Initialize the monitoring system
   */
  async initialize(app, server) {
    try {
      if (!this.monitoringConfig.enabled) {
        logger.info('Monitoring is disabled');
        return;
      }

      logger.info('Initializing Monitoring & Observability Manager...');

      // Initialize Prometheus metrics
      if (this.monitoringConfig.prometheusEnabled) {
        await this.initializePrometheusMetrics();
      }

      // Initialize core monitoring services
      await this.healthCheckService.initialize();
      await this.metricsCollector.initialize();
      await this.performanceMonitor.initialize();
      await this.logAggregator.initialize();
      await this.alertManager.initialize();

      // Setup Express middleware for monitoring
      if (app) {
        this.setupExpressMiddleware(app);
      }

      // Setup metrics endpoint
      if (app) {
        this.setupMetricsEndpoint(app);
      }

      // Start monitoring intervals
      this.startMonitoringIntervals();

      // Setup graceful shutdown handlers
      this.setupShutdownHandlers();

      this.isInitialized = true;
      logger.info('Monitoring & Observability Manager initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize Monitoring Manager:', error);
      throw error;
    }
  }

  /**
   * Initialize Prometheus metrics
   */
  async initializePrometheusMetrics() {
    try {
      // Enable default metrics collection
      prometheus.collectDefaultMetrics({
        timeout: 10000,
        gcDurationBuckets: [0.001, 0.01, 0.1, 1, 2, 5],
        eventLoopMonitoringPrecision: 5
      });

      // Create custom metrics
      this.createCustomMetrics();

      logger.info('Prometheus metrics initialized');
    } catch (error) {
      logger.error('Failed to initialize Prometheus metrics:', error);
      throw error;
    }
  }

  /**
   * Create custom Prometheus metrics
   */
  createCustomMetrics() {
    // HTTP request metrics
    this.httpRequestDuration = new prometheus.Histogram({
      name: 'http_request_duration_seconds',
      help: 'Duration of HTTP requests in seconds',
      labelNames: ['method', 'route', 'status_code'],
      buckets: [0.1, 0.3, 0.5, 0.7, 1, 3, 5, 7, 10]
    });

    this.httpRequestsTotal = new prometheus.Counter({
      name: 'http_requests_total',
      help: 'Total number of HTTP requests',
      labelNames: ['method', 'route', 'status_code']
    });

    this.httpActiveConnections = new prometheus.Gauge({
      name: 'http_active_connections',
      help: 'Number of active HTTP connections'
    });

    // Application metrics
    this.appDataIngestionRate = new prometheus.Gauge({
      name: 'app_data_ingestion_rate',
      help: 'Rate of data ingestion per second',
      labelNames: ['data_source']
    });

    this.appQueueDepth = new prometheus.Gauge({
      name: 'app_queue_depth',
      help: 'Depth of processing queues',
      labelNames: ['queue_name']
    });

    this.appErrorRate = new prometheus.Gauge({
      name: 'app_error_rate',
      help: 'Application error rate',
      labelNames: ['error_type', 'component']
    });

    this.appDatabaseConnections = new prometheus.Gauge({
      name: 'app_database_connections',
      help: 'Number of active database connections',
      labelNames: ['database']
    });

    this.appCacheHitRate = new prometheus.Gauge({
      name: 'app_cache_hit_rate',
      help: 'Cache hit rate percentage',
      labelNames: ['cache_type']
    });

    // Business metrics
    this.businessActiveProjects = new prometheus.Gauge({
      name: 'business_active_projects',
      help: 'Number of active projects'
    });

    this.businessActiveUsers = new prometheus.Gauge({
      name: 'business_active_users',
      help: 'Number of active users'
    });

    this.businessDashboardViews = new prometheus.Counter({
      name: 'business_dashboard_views_total',
      help: 'Total dashboard views',
      labelNames: ['dashboard_type']
    });

    // System health metrics
    this.systemHealthStatus = new prometheus.Gauge({
      name: 'system_health_status',
      help: 'System health status (1=healthy, 0.5=degraded, 0=unhealthy)',
      labelNames: ['component']
    });

    logger.info('Custom Prometheus metrics created');
  }

  /**
   * Setup Express middleware for monitoring
   */
  setupExpressMiddleware(app) {
    // Request tracking middleware
    app.use((req, res, next) => {
      const startTime = Date.now();
      
      // Track active connections
      this.httpActiveConnections.inc();
      this.systemMetrics.activeConnections++;

      // Override res.end to capture metrics
      const originalEnd = res.end;
      res.end = (...args) => {
        const duration = (Date.now() - startTime) / 1000;
        const route = req.route?.path || req.path || 'unknown';
        
        // Update Prometheus metrics
        this.httpRequestDuration
          .labels(req.method, route, res.statusCode.toString())
          .observe(duration);
          
        this.httpRequestsTotal
          .labels(req.method, route, res.statusCode.toString())
          .inc();

        // Update system metrics
        this.systemMetrics.totalRequests++;
        this.systemMetrics.averageResponseTime = 
          (this.systemMetrics.averageResponseTime * (this.systemMetrics.totalRequests - 1) + duration * 1000) / 
          this.systemMetrics.totalRequests;

        if (res.statusCode >= 400) {
          this.systemMetrics.totalErrors++;
        }

        // Track active connections
        this.httpActiveConnections.dec();
        this.systemMetrics.activeConnections--;

        originalEnd.apply(res, args);
      };

      next();
    });

    logger.info('Express monitoring middleware setup complete');
  }

  /**
   * Setup metrics endpoint
   */
  setupMetricsEndpoint(app) {
    app.get('/metrics', async (req, res) => {
      try {
        res.set('Content-Type', prometheus.register.contentType);
        const metrics = await prometheus.register.metrics();
        res.end(metrics);
      } catch (error) {
        logger.error('Failed to generate metrics:', error);
        res.status(500).end('Error generating metrics');
      }
    });

    // Health endpoint
    app.get('/health', async (req, res) => {
      try {
        const health = await this.getSystemHealth();
        const statusCode = health.status === 'healthy' ? 200 : 
                          health.status === 'degraded' ? 200 : 503;
        res.status(statusCode).json(health);
      } catch (error) {
        res.status(503).json({
          status: 'unhealthy',
          error: error.message,
          timestamp: new Date()
        });
      }
    });

    // Detailed health endpoint
    app.get('/health/detailed', async (req, res) => {
      try {
        const detailedHealth = await this.getDetailedSystemHealth();
        res.json(detailedHealth);
      } catch (error) {
        res.status(500).json({
          error: error.message,
          timestamp: new Date()
        });
      }
    });

    // System metrics endpoint
    app.get('/system/metrics', async (req, res) => {
      try {
        const systemMetrics = await this.getSystemMetrics();
        res.json(systemMetrics);
      } catch (error) {
        res.status(500).json({
          error: error.message,
          timestamp: new Date()
        });
      }
    });

    logger.info('Monitoring endpoints setup complete');
  }

  /**
   * Start monitoring intervals
   */
  startMonitoringIntervals() {
    // Health check interval
    const healthInterval = setInterval(async () => {
      try {
        await this.performHealthChecks();
      } catch (error) {
        logger.error('Health check failed:', error);
      }
    }, this.monitoringConfig.healthCheckInterval);

    // Metrics collection interval
    const metricsInterval = setInterval(async () => {
      try {
        await this.collectSystemMetrics();
      } catch (error) {
        logger.error('Metrics collection failed:', error);
      }
    }, this.monitoringConfig.metricsInterval);

    // Performance monitoring interval
    const performanceInterval = setInterval(async () => {
      try {
        await this.performanceMonitor.collectMetrics();
      } catch (error) {
        logger.error('Performance monitoring failed:', error);
      }
    }, 60000); // Every minute

    // Store intervals for cleanup
    this.monitoringIntervals.set('health', healthInterval);
    this.monitoringIntervals.set('metrics', metricsInterval);
    this.monitoringIntervals.set('performance', performanceInterval);

    logger.info('Monitoring intervals started');
  }

  /**
   * Perform health checks
   */
  async performHealthChecks() {
    try {
      const healthResults = await this.healthCheckService.performAllChecks();
      
      // Update Prometheus health metrics
      for (const [component, result] of Object.entries(healthResults)) {
        const healthValue = result.status === 'healthy' ? 1 : 
                           result.status === 'degraded' ? 0.5 : 0;
        this.systemHealthStatus.labels(component).set(healthValue);
      }

      // Check for alerts
      if (this.monitoringConfig.alertsEnabled) {
        await this.alertManager.checkHealthAlerts(healthResults);
      }
    } catch (error) {
      logger.error('Failed to perform health checks:', error);
    }
  }

  /**
   * Collect system metrics
   */
  async collectSystemMetrics() {
    try {
      // Update uptime
      this.systemMetrics.uptime = Date.now() - this.systemMetrics.startTime;

      // Collect memory and CPU usage
      const memoryUsage = process.memoryUsage();
      this.systemMetrics.memoryUsage = {
        rss: memoryUsage.rss,
        heapUsed: memoryUsage.heapUsed,
        heapTotal: memoryUsage.heapTotal,
        external: memoryUsage.external
      };

      // Collect application-specific metrics
      await this.collectApplicationMetrics();

      // Update business metrics
      await this.collectBusinessMetrics();
    } catch (error) {
      logger.error('Failed to collect system metrics:', error);
    }
  }

  /**
   * Collect application-specific metrics
   */
  async collectApplicationMetrics() {
    try {
      // Data ingestion metrics
      const DataIngestionManager = require('../dataIngestion/DataIngestionManager');
      if (DataIngestionManager && DataIngestionManager.isInitialized) {
        const ingestionMetrics = DataIngestionManager.getMetrics();
        
        // Update data source metrics
        for (const dataSourceId of ingestionMetrics.activeJobs || []) {
          this.appDataIngestionRate.labels(dataSourceId).set(
            ingestionMetrics.totalIngestedRecords / (ingestionMetrics.uptime / 1000) || 0
          );
        }
      }

      // Queue depth metrics
      const QueueManager = require('../queue/QueueManager');
      if (QueueManager) {
        const queueStats = await QueueManager.getStatistics();
        for (const [queueName, stats] of Object.entries(queueStats.queues || {})) {
          this.appQueueDepth.labels(queueName).set(stats.waiting || 0);
        }
      }

      // Database connection metrics
      const mongoose = require('mongoose');
      if (mongoose.connection.readyState === 1) {
        this.appDatabaseConnections.labels('mongodb').set(1);
      }

      // Cache metrics (if available)
      const redis = require('../../config/redis');
      if (redis.client && redis.client.connected) {
        this.appDatabaseConnections.labels('redis').set(1);
      }
    } catch (error) {
      logger.warn('Failed to collect application metrics:', error);
    }
  }

  /**
   * Collect business metrics
   */
  async collectBusinessMetrics() {
    try {
      const Project = require('../../models/project');
      const User = require('../../models/user');

      // Active projects count
      const activeProjectsCount = await Project.countDocuments({ archived: { $ne: true } });
      this.businessActiveProjects.set(activeProjectsCount);

      // Active users count (users who logged in within last 30 days)
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const activeUsersCount = await User.countDocuments({ 
        lastLogin: { $gte: thirtyDaysAgo } 
      });
      this.businessActiveUsers.set(activeUsersCount);
    } catch (error) {
      logger.warn('Failed to collect business metrics:', error);
    }
  }

  /**
   * Get system health status
   */
  async getSystemHealth() {
    try {
      const healthResults = await this.healthCheckService.performAllChecks();
      
      let overallStatus = 'healthy';
      const issues = [];

      for (const [component, result] of Object.entries(healthResults)) {
        if (result.status === 'unhealthy') {
          overallStatus = 'unhealthy';
          issues.push(`${component}: ${result.message || 'unhealthy'}`);
        } else if (result.status === 'degraded' && overallStatus === 'healthy') {
          overallStatus = 'degraded';
          issues.push(`${component}: ${result.message || 'degraded'}`);
        }
      }

      return {
        status: overallStatus,
        uptime: this.systemMetrics.uptime,
        timestamp: new Date(),
        issues: issues.length > 0 ? issues : undefined
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error.message,
        timestamp: new Date()
      };
    }
  }

  /**
   * Get detailed system health
   */
  async getDetailedSystemHealth() {
    const healthResults = await this.healthCheckService.performAllChecks();
    const performanceMetrics = await this.performanceMonitor.getCurrentMetrics();
    
    return {
      timestamp: new Date(),
      uptime: this.systemMetrics.uptime,
      systemMetrics: this.systemMetrics,
      healthChecks: healthResults,
      performance: performanceMetrics,
      alerts: await this.alertManager.getActiveAlerts()
    };
  }

  /**
   * Get system metrics
   */
  async getSystemMetrics() {
    return {
      ...this.systemMetrics,
      timestamp: new Date(),
      performance: await this.performanceMonitor.getCurrentMetrics(),
      health: await this.getSystemHealth()
    };
  }

  /**
   * Setup graceful shutdown handlers
   */
  setupShutdownHandlers() {
    const shutdownHandler = async (signal) => {
      logger.info(`Received ${signal}, shutting down monitoring...`);
      await this.shutdown();
      process.exit(0);
    };

    process.on('SIGTERM', shutdownHandler);
    process.on('SIGINT', shutdownHandler);
  }

  /**
   * Graceful shutdown
   */
  async shutdown() {
    try {
      logger.info('Shutting down Monitoring Manager...');

      // Clear all intervals
      for (const [name, interval] of this.monitoringIntervals) {
        clearInterval(interval);
        logger.debug(`Cleared ${name} monitoring interval`);
      }

      // Shutdown monitoring services
      await this.healthCheckService.shutdown();
      await this.metricsCollector.shutdown();
      await this.performanceMonitor.shutdown();
      await this.logAggregator.shutdown();
      await this.alertManager.shutdown();

      // Clear Prometheus metrics
      prometheus.register.clear();

      this.isInitialized = false;
      logger.info('Monitoring Manager shutdown complete');
    } catch (error) {
      logger.error('Error during monitoring shutdown:', error);
      throw error;
    }
  }

  /**
   * Get monitoring status
   */
  getMonitoringStatus() {
    return {
      isInitialized: this.isInitialized,
      config: this.monitoringConfig,
      uptime: this.systemMetrics.uptime,
      activeIntervals: Array.from(this.monitoringIntervals.keys()),
      prometheusMetricsCount: prometheus.register.getMetricsAsArray().length
    };
  }
}

module.exports = MonitoringManager;