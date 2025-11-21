const logger = require('../../utils/logger');
const client = require('prom-client');

/**
 * Advanced metrics collection service
 */
class MetricsCollector {
  constructor() {
    this.metrics = new Map();
    this.customMetrics = new Map();
    this.collectionIntervals = new Map();
    this.isInitialized = false;
    this.collectionInterval = 30000; // 30 seconds
  }

  /**
   * Initialize metrics collector
   */
  async initialize() {
    this.setupCustomMetrics();
    this.startCollection();
    this.isInitialized = true;
    logger.info('Metrics Collector initialized');
  }

  /**
   * Setup custom Prometheus metrics
   */
  setupCustomMetrics() {
    // Application performance metrics
    this.customMetrics.set('app_response_time', new client.Histogram({
      name: 'app_response_time_seconds',
      help: 'Application response time distribution',
      labelNames: ['endpoint', 'method', 'status_code'],
      buckets: [0.1, 0.5, 1, 2, 5, 10]
    }));

    this.customMetrics.set('app_throughput', new client.Counter({
      name: 'app_requests_total',
      help: 'Total number of requests processed',
      labelNames: ['endpoint', 'method', 'status_code']
    }));

    this.customMetrics.set('app_errors', new client.Counter({
      name: 'app_errors_total',
      help: 'Total number of application errors',
      labelNames: ['type', 'severity', 'component']
    }));

    // Business metrics
    this.customMetrics.set('business_projects', new client.Gauge({
      name: 'business_active_projects',
      help: 'Number of active projects'
    }));

    this.customMetrics.set('business_users', new client.Gauge({
      name: 'business_active_users',
      help: 'Number of active users'
    }));

    this.customMetrics.set('business_sprints', new client.Gauge({
      name: 'business_active_sprints',
      help: 'Number of active sprints'
    }));

    this.customMetrics.set('business_tasks', new client.Gauge({
      name: 'business_total_tasks',
      help: 'Total number of tasks',
      labelNames: ['status', 'priority']
    }));

    this.customMetrics.set('business_reports', new client.Counter({
      name: 'business_reports_generated_total',
      help: 'Total number of reports generated',
      labelNames: ['type', 'format']
    }));

    // Data ingestion metrics
    this.customMetrics.set('data_ingestion_rate', new client.Gauge({
      name: 'data_ingestion_records_per_second',
      help: 'Data ingestion rate in records per second',
      labelNames: ['source', 'type']
    }));

    this.customMetrics.set('data_ingestion_errors', new client.Counter({
      name: 'data_ingestion_errors_total',
      help: 'Total data ingestion errors',
      labelNames: ['source', 'error_type']
    }));

    this.customMetrics.set('data_ingestion_latency', new client.Histogram({
      name: 'data_ingestion_latency_seconds',
      help: 'Data ingestion latency distribution',
      labelNames: ['source', 'operation'],
      buckets: [0.1, 0.5, 1, 2, 5, 10, 30]
    }));

    // Queue metrics
    this.customMetrics.set('queue_depth', new client.Gauge({
      name: 'queue_messages_waiting',
      help: 'Number of messages waiting in queue',
      labelNames: ['queue_name']
    }));

    this.customMetrics.set('queue_processing_time', new client.Histogram({
      name: 'queue_message_processing_seconds',
      help: 'Queue message processing time distribution',
      labelNames: ['queue_name', 'message_type'],
      buckets: [0.1, 0.5, 1, 2, 5, 10, 30]
    }));

    this.customMetrics.set('queue_failures', new client.Counter({
      name: 'queue_message_failures_total',
      help: 'Total queue message processing failures',
      labelNames: ['queue_name', 'error_type']
    }));

    // System resource metrics
    this.customMetrics.set('system_memory_usage', new client.Gauge({
      name: 'system_memory_usage_bytes',
      help: 'System memory usage in bytes',
      labelNames: ['type']
    }));

    this.customMetrics.set('system_cpu_usage', new client.Gauge({
      name: 'system_cpu_usage_percent',
      help: 'System CPU usage percentage'
    }));

    this.customMetrics.set('system_disk_usage', new client.Gauge({
      name: 'system_disk_usage_bytes',
      help: 'System disk usage in bytes',
      labelNames: ['mount_point']
    }));

    // Database metrics
    this.customMetrics.set('db_connections', new client.Gauge({
      name: 'db_connections_active',
      help: 'Number of active database connections'
    }));

    this.customMetrics.set('db_query_duration', new client.Histogram({
      name: 'db_query_duration_seconds',
      help: 'Database query duration distribution',
      labelNames: ['operation', 'collection'],
      buckets: [0.01, 0.05, 0.1, 0.5, 1, 2, 5]
    }));

    this.customMetrics.set('db_query_errors', new client.Counter({
      name: 'db_query_errors_total',
      help: 'Total database query errors',
      labelNames: ['operation', 'error_type']
    }));

    // WebSocket metrics
    this.customMetrics.set('websocket_connections', new client.Gauge({
      name: 'websocket_connections_active',
      help: 'Number of active WebSocket connections'
    }));

    this.customMetrics.set('websocket_messages', new client.Counter({
      name: 'websocket_messages_total',
      help: 'Total WebSocket messages sent/received',
      labelNames: ['direction', 'type']
    }));

    // Cache metrics
    this.customMetrics.set('cache_hits', new client.Counter({
      name: 'cache_hits_total',
      help: 'Total cache hits',
      labelNames: ['cache_type']
    }));

    this.customMetrics.set('cache_misses', new client.Counter({
      name: 'cache_misses_total',
      help: 'Total cache misses',
      labelNames: ['cache_type']
    }));

    this.customMetrics.set('cache_size', new client.Gauge({
      name: 'cache_size_bytes',
      help: 'Cache size in bytes',
      labelNames: ['cache_type']
    }));

    logger.debug(`Setup ${this.customMetrics.size} custom metrics`);
  }

  /**
   * Start automatic metrics collection
   */
  startCollection() {
    // Collect system metrics
    this.collectionIntervals.set('system', setInterval(() => {
      this.collectSystemMetrics();
    }, this.collectionInterval));

    // Collect business metrics
    this.collectionIntervals.set('business', setInterval(() => {
      this.collectBusinessMetrics();
    }, this.collectionInterval * 2)); // Every minute

    // Collect database metrics
    this.collectionIntervals.set('database', setInterval(() => {
      this.collectDatabaseMetrics();
    }, this.collectionInterval));

    // Collect application metrics
    this.collectionIntervals.set('application', setInterval(() => {
      this.collectApplicationMetrics();
    }, this.collectionInterval));

    logger.debug('Started automatic metrics collection');
  }

  /**
   * Collect system resource metrics
   */
  async collectSystemMetrics() {
    try {
      // Memory usage
      const memoryUsage = process.memoryUsage();
      this.customMetrics.get('system_memory_usage').set({ type: 'heap_used' }, memoryUsage.heapUsed);
      this.customMetrics.get('system_memory_usage').set({ type: 'heap_total' }, memoryUsage.heapTotal);
      this.customMetrics.get('system_memory_usage').set({ type: 'rss' }, memoryUsage.rss);
      this.customMetrics.get('system_memory_usage').set({ type: 'external' }, memoryUsage.external);

      // CPU usage (simplified - for production use, implement proper CPU monitoring)
      const startUsage = process.cpuUsage();
      setTimeout(() => {
        const currentUsage = process.cpuUsage(startUsage);
        const cpuPercent = (currentUsage.user + currentUsage.system) / 1000000; // Convert to seconds
        this.customMetrics.get('system_cpu_usage').set(cpuPercent);
      }, 100);

      // Event loop lag
      const start = process.hrtime.bigint();
      setImmediate(() => {
        const lag = Number(process.hrtime.bigint() - start) / 1000000; // Convert to milliseconds
        this.recordMetric('event_loop_lag', lag);
      });

    } catch (error) {
      logger.error('Error collecting system metrics:', error);
      this.incrementErrorMetric('system_metrics', 'collection_error');
    }
  }

  /**
   * Collect business metrics
   */
  async collectBusinessMetrics() {
    try {
      const Project = require('../../models/project');
      const User = require('../../models/user');
      const Sprint = require('../../models/sprint');
      const Task = require('../../models/task');

      // Active projects
      const activeProjects = await Project.countDocuments({ status: 'active' });
      this.customMetrics.get('business_projects').set(activeProjects);

      // Active users (users with activity in last 24 hours)
      const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const activeUsers = await User.countDocuments({ lastActivity: { $gte: yesterday } });
      this.customMetrics.get('business_users').set(activeUsers);

      // Active sprints
      const activeSprints = await Sprint.countDocuments({ 
        status: 'active',
        startDate: { $lte: new Date() },
        endDate: { $gte: new Date() }
      });
      this.customMetrics.get('business_sprints').set(activeSprints);

      // Tasks by status and priority
      const taskStatuses = ['todo', 'in-progress', 'done', 'blocked'];
      const taskPriorities = ['low', 'medium', 'high', 'critical'];

      for (const status of taskStatuses) {
        for (const priority of taskPriorities) {
          const count = await Task.countDocuments({ status, priority });
          this.customMetrics.get('business_tasks').set({ status, priority }, count);
        }
      }

    } catch (error) {
      logger.error('Error collecting business metrics:', error);
      this.incrementErrorMetric('business_metrics', 'collection_error');
    }
  }

  /**
   * Collect database metrics
   */
  async collectDatabaseMetrics() {
    try {
      const mongoose = require('mongoose');
      
      if (mongoose.connection.readyState === 1) {
        // Active connections
        const connectionCount = mongoose.connection.readyState;
        this.customMetrics.get('db_connections').set(connectionCount);

        // Database stats
        const adminDb = mongoose.connection.db.admin();
        const serverStatus = await adminDb.serverStatus();
        
        if (serverStatus.connections) {
          this.customMetrics.get('db_connections').set(serverStatus.connections.current);
        }
      }

    } catch (error) {
      logger.error('Error collecting database metrics:', error);
      this.incrementErrorMetric('database_metrics', 'collection_error');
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
        
        // Calculate ingestion rate (records per second)
        const now = Date.now();
        const lastCollected = this.lastIngestionCollection || now;
        const timeDiff = (now - lastCollected) / 1000;
        
        if (timeDiff > 0) {
          const recordsDiff = ingestionMetrics.totalIngestedRecords - (this.lastIngestionRecords || 0);
          const rate = recordsDiff / timeDiff;
          this.customMetrics.get('data_ingestion_rate').set({ source: 'all', type: 'records' }, rate);
        }
        
        this.lastIngestionCollection = now;
        this.lastIngestionRecords = ingestionMetrics.totalIngestedRecords;
      }

      // Queue metrics
      const QueueManager = require('../queue/QueueManager');
      if (QueueManager) {
        const queueStats = await QueueManager.getStatistics();
        
        for (const [queueName, stats] of Object.entries(queueStats.queues || {})) {
          this.customMetrics.get('queue_depth').set({ queue_name: queueName }, stats.waiting || 0);
        }
      }

      // WebSocket metrics
      const RealtimeService = require('../realtime/RealtimeService');
      if (RealtimeService && RealtimeService.isInitialized) {
        const wsStats = RealtimeService.getConnectionStats();
        this.customMetrics.get('websocket_connections').set(wsStats.activeConnections || 0);
      }

    } catch (error) {
      logger.error('Error collecting application metrics:', error);
      this.incrementErrorMetric('application_metrics', 'collection_error');
    }
  }

  /**
   * Record custom metric value
   */
  recordMetric(name, value, labels = {}) {
    try {
      if (!this.metrics.has(name)) {
        this.metrics.set(name, []);
      }

      const metric = {
        name,
        value,
        labels,
        timestamp: new Date()
      };

      const metrics = this.metrics.get(name);
      metrics.push(metric);

      // Keep only last 1000 metrics per name
      if (metrics.length > 1000) {
        metrics.splice(0, metrics.length - 1000);
      }

    } catch (error) {
      logger.error(`Error recording metric ${name}:`, error);
    }
  }

  /**
   * Increment counter metric
   */
  incrementCounter(metricName, labels = {}, value = 1) {
    try {
      const metric = this.customMetrics.get(metricName);
      if (metric && typeof metric.inc === 'function') {
        metric.inc(labels, value);
      }
    } catch (error) {
      logger.error(`Error incrementing counter ${metricName}:`, error);
    }
  }

  /**
   * Set gauge metric
   */
  setGauge(metricName, value, labels = {}) {
    try {
      const metric = this.customMetrics.get(metricName);
      if (metric && typeof metric.set === 'function') {
        metric.set(labels, value);
      }
    } catch (error) {
      logger.error(`Error setting gauge ${metricName}:`, error);
    }
  }

  /**
   * Observe histogram metric
   */
  observeHistogram(metricName, value, labels = {}) {
    try {
      const metric = this.customMetrics.get(metricName);
      if (metric && typeof metric.observe === 'function') {
        metric.observe(labels, value);
      }
    } catch (error) {
      logger.error(`Error observing histogram ${metricName}:`, error);
    }
  }

  /**
   * Record HTTP request metrics
   */
  recordHttpRequest(method, endpoint, statusCode, responseTime) {
    try {
      const labels = { method, endpoint, status_code: statusCode };
      
      this.incrementCounter('app_throughput', labels);
      this.observeHistogram('app_response_time', responseTime / 1000, labels); // Convert to seconds
      
      if (statusCode >= 400) {
        this.incrementErrorMetric('http_request', statusCode >= 500 ? 'server_error' : 'client_error');
      }
    } catch (error) {
      logger.error('Error recording HTTP request metrics:', error);
    }
  }

  /**
   * Record database query metrics
   */
  recordDatabaseQuery(operation, collection, duration, error = null) {
    try {
      const labels = { operation, collection };
      
      this.observeHistogram('db_query_duration', duration / 1000, labels); // Convert to seconds
      
      if (error) {
        this.incrementCounter('db_query_errors', { 
          operation, 
          error_type: error.name || 'unknown' 
        });
      }
    } catch (error) {
      logger.error('Error recording database query metrics:', error);
    }
  }

  /**
   * Record queue message metrics
   */
  recordQueueMessage(queueName, messageType, processingTime, error = null) {
    try {
      const labels = { queue_name: queueName, message_type: messageType };
      
      this.observeHistogram('queue_processing_time', processingTime / 1000, labels);
      
      if (error) {
        this.incrementCounter('queue_failures', {
          queue_name: queueName,
          error_type: error.name || 'unknown'
        });
      }
    } catch (error) {
      logger.error('Error recording queue message metrics:', error);
    }
  }

  /**
   * Record cache metrics
   */
  recordCacheAccess(cacheType, hit = false) {
    try {
      const labels = { cache_type: cacheType };
      
      if (hit) {
        this.incrementCounter('cache_hits', labels);
      } else {
        this.incrementCounter('cache_misses', labels);
      }
    } catch (error) {
      logger.error('Error recording cache metrics:', error);
    }
  }

  /**
   * Record WebSocket message
   */
  recordWebSocketMessage(direction, messageType) {
    try {
      this.incrementCounter('websocket_messages', {
        direction, // 'sent' or 'received'
        type: messageType
      });
    } catch (error) {
      logger.error('Error recording WebSocket message metrics:', error);
    }
  }

  /**
   * Record report generation
   */
  recordReportGeneration(reportType, format) {
    try {
      this.incrementCounter('business_reports', {
        type: reportType,
        format: format
      });
    } catch (error) {
      logger.error('Error recording report generation metrics:', error);
    }
  }

  /**
   * Increment error metric
   */
  incrementErrorMetric(component, errorType, severity = 'error') {
    try {
      this.incrementCounter('app_errors', {
        type: errorType,
        severity,
        component
      });
    } catch (error) {
      logger.error('Error recording error metric:', error);
    }
  }

  /**
   * Get metric statistics
   */
  getMetricStatistics(name, timeRangeMs = 3600000) { // Default 1 hour
    try {
      const metrics = this.metrics.get(name) || [];
      const cutoff = new Date(Date.now() - timeRangeMs);
      
      const recentMetrics = metrics.filter(m => m.timestamp >= cutoff);
      
      if (recentMetrics.length === 0) {
        return null;
      }

      const values = recentMetrics.map(m => m.value);
      const sum = values.reduce((a, b) => a + b, 0);
      const avg = sum / values.length;
      const min = Math.min(...values);
      const max = Math.max(...values);
      
      // Calculate percentiles
      const sortedValues = values.sort((a, b) => a - b);
      const p50 = sortedValues[Math.floor(sortedValues.length * 0.5)];
      const p95 = sortedValues[Math.floor(sortedValues.length * 0.95)];
      const p99 = sortedValues[Math.floor(sortedValues.length * 0.99)];

      return {
        name,
        count: recentMetrics.length,
        sum,
        avg,
        min,
        max,
        p50,
        p95,
        p99,
        timeRange: timeRangeMs
      };
    } catch (error) {
      logger.error(`Error getting metric statistics for ${name}:`, error);
      return null;
    }
  }

  /**
   * Get all Prometheus metrics
   */
  getPrometheusMetrics() {
    try {
      return client.register.metrics();
    } catch (error) {
      logger.error('Error getting Prometheus metrics:', error);
      return '';
    }
  }

  /**
   * Get custom metrics summary
   */
  getCustomMetricsSummary() {
    const summary = {};
    
    for (const [name, metric] of this.customMetrics) {
      try {
        summary[name] = {
          name: metric.name,
          help: metric.help,
          type: metric.constructor.name,
          labelNames: metric.labelNames || []
        };
      } catch (error) {
        logger.error(`Error getting summary for metric ${name}:`, error);
      }
    }
    
    return summary;
  }

  /**
   * Clear metrics history
   */
  clearMetrics(name = null) {
    if (name) {
      this.metrics.delete(name);
      logger.debug(`Cleared metrics for: ${name}`);
    } else {
      this.metrics.clear();
      logger.debug('Cleared all metrics');
    }
  }

  /**
   * Stop metrics collection
   */
  stopCollection() {
    for (const [name, interval] of this.collectionIntervals) {
      clearInterval(interval);
    }
    this.collectionIntervals.clear();
    logger.debug('Stopped metrics collection');
  }

  /**
   * Shutdown metrics collector
   */
  async shutdown() {
    this.stopCollection();
    this.metrics.clear();
    this.customMetrics.clear();
    this.isInitialized = false;
    logger.info('Metrics Collector shutdown complete');
  }
}

module.exports = MetricsCollector;