const logger = require('../../utils/logger');
const os = require('os');
const fs = require('fs').promises;

/**
 * Performance monitoring service
 */
class PerformanceMonitor {
  constructor() {
    this.performanceData = new Map();
    this.monitoringIntervals = new Map();
    this.thresholds = new Map();
    this.alerts = [];
    this.isInitialized = false;
    this.monitoringInterval = 15000; // 15 seconds
  }

  /**
   * Initialize performance monitor
   */
  async initialize() {
    this.setupDefaultThresholds();
    this.startMonitoring();
    this.isInitialized = true;
    logger.info('Performance Monitor initialized');
  }

  /**
   * Setup default performance thresholds
   */
  setupDefaultThresholds() {
    this.thresholds.set('cpu_usage', { warning: 70, critical: 90 });
    this.thresholds.set('memory_usage', { warning: 80, critical: 95 });
    this.thresholds.set('heap_usage', { warning: 80, critical: 95 });
    this.thresholds.set('event_loop_lag', { warning: 50, critical: 100 }); // milliseconds
    this.thresholds.set('response_time', { warning: 1000, critical: 5000 }); // milliseconds
    this.thresholds.set('error_rate', { warning: 5, critical: 10 }); // percentage
    this.thresholds.set('disk_usage', { warning: 85, critical: 95 });
    this.thresholds.set('load_average', { warning: 2, critical: 5 });
    this.thresholds.set('gc_duration', { warning: 100, critical: 500 }); // milliseconds
    
    logger.debug('Setup default performance thresholds');
  }

  /**
   * Start performance monitoring
   */
  startMonitoring() {
    // CPU and Memory monitoring
    this.monitoringIntervals.set('system', setInterval(() => {
      this.monitorSystemPerformance();
    }, this.monitoringInterval));

    // Event loop monitoring
    this.monitoringIntervals.set('eventloop', setInterval(() => {
      this.monitorEventLoop();
    }, this.monitoringInterval));

    // Garbage collection monitoring
    this.monitoringIntervals.set('gc', setInterval(() => {
      this.monitorGarbageCollection();
    }, this.monitoringInterval * 2)); // Every 30 seconds

    // Application performance monitoring
    this.monitoringIntervals.set('application', setInterval(() => {
      this.monitorApplicationPerformance();
    }, this.monitoringInterval));

    // Disk I/O monitoring
    this.monitoringIntervals.set('disk', setInterval(() => {
      this.monitorDiskPerformance();
    }, this.monitoringInterval * 4)); // Every minute

    logger.debug('Started performance monitoring');
  }

  /**
   * Monitor system performance (CPU, Memory, Load)
   */
  async monitorSystemPerformance() {
    try {
      const timestamp = new Date();

      // Memory usage
      const memoryUsage = process.memoryUsage();
      const totalMemory = os.totalmem();
      const freeMemory = os.freemem();
      const usedMemory = totalMemory - freeMemory;
      const memoryPercentage = (usedMemory / totalMemory) * 100;

      // Heap usage
      const heapUsage = (memoryUsage.heapUsed / memoryUsage.heapTotal) * 100;

      // Load average
      const loadAverage = os.loadavg();

      // CPU usage (simplified calculation)
      const cpuUsage = await this.calculateCpuUsage();

      const systemMetrics = {
        timestamp,
        memory: {
          total: totalMemory,
          used: usedMemory,
          free: freeMemory,
          percentage: memoryPercentage,
          heap: {
            used: memoryUsage.heapUsed,
            total: memoryUsage.heapTotal,
            percentage: heapUsage
          },
          rss: memoryUsage.rss,
          external: memoryUsage.external
        },
        cpu: {
          usage: cpuUsage,
          cores: os.cpus().length,
          loadAverage: {
            '1min': loadAverage[0],
            '5min': loadAverage[1],
            '15min': loadAverage[2]
          }
        }
      };

      this.recordPerformanceData('system', systemMetrics);

      // Check thresholds
      this.checkThreshold('memory_usage', memoryPercentage, { timestamp });
      this.checkThreshold('heap_usage', heapUsage, { timestamp });
      this.checkThreshold('cpu_usage', cpuUsage, { timestamp });
      this.checkThreshold('load_average', loadAverage[0], { timestamp });

    } catch (error) {
      logger.error('Error monitoring system performance:', error);
    }
  }

  /**
   * Calculate CPU usage percentage
   */
  async calculateCpuUsage() {
    return new Promise((resolve) => {
      const startUsage = process.cpuUsage();
      const startTime = process.hrtime();

      setTimeout(() => {
        const currentUsage = process.cpuUsage(startUsage);
        const currentTime = process.hrtime(startTime);
        
        const elapsedTime = currentTime[0] * 1000000 + currentTime[1] / 1000; // Convert to microseconds
        const totalCpuTime = currentUsage.user + currentUsage.system;
        
        const cpuPercent = (totalCpuTime / elapsedTime) * 100;
        resolve(Math.min(cpuPercent, 100)); // Cap at 100%
      }, 100);
    });
  }

  /**
   * Monitor event loop performance
   */
  monitorEventLoop() {
    const start = process.hrtime.bigint();
    
    setImmediate(() => {
      try {
        const lag = Number(process.hrtime.bigint() - start) / 1000000; // Convert to milliseconds
        const timestamp = new Date();

        const eventLoopMetrics = {
          timestamp,
          lag,
          active_handles: process._getActiveHandles().length,
          active_requests: process._getActiveRequests().length
        };

        this.recordPerformanceData('eventloop', eventLoopMetrics);
        this.checkThreshold('event_loop_lag', lag, { timestamp });

      } catch (error) {
        logger.error('Error monitoring event loop:', error);
      }
    });
  }

  /**
   * Monitor garbage collection
   */
  monitorGarbageCollection() {
    try {
      if (global.gc && typeof global.gc === 'function') {
        const start = process.hrtime.bigint();
        global.gc();
        const duration = Number(process.hrtime.bigint() - start) / 1000000; // Convert to milliseconds

        const gcMetrics = {
          timestamp: new Date(),
          duration,
          type: 'manual'
        };

        this.recordPerformanceData('gc', gcMetrics);
        this.checkThreshold('gc_duration', duration, { timestamp: gcMetrics.timestamp });
      }

      // Monitor heap statistics
      if (process.memoryUsage().external) {
        const memUsage = process.memoryUsage();
        const gcMetrics = {
          timestamp: new Date(),
          heap: {
            used: memUsage.heapUsed,
            total: memUsage.heapTotal,
            external: memUsage.external
          }
        };

        this.recordPerformanceData('heap', gcMetrics);
      }

    } catch (error) {
      logger.error('Error monitoring garbage collection:', error);
    }
  }

  /**
   * Monitor application performance
   */
  async monitorApplicationPerformance() {
    try {
      const timestamp = new Date();

      // Get metrics from other services
      const appMetrics = {
        timestamp,
        uptime: process.uptime(),
        version: process.version,
        pid: process.pid
      };

      // Database performance
      try {
        const mongoose = require('mongoose');
        if (mongoose.connection.readyState === 1) {
          const dbStart = process.hrtime.bigint();
          await mongoose.connection.db.admin().ping();
          const dbLatency = Number(process.hrtime.bigint() - dbStart) / 1000000;
          
          appMetrics.database = {
            latency: dbLatency,
            connected: true,
            readyState: mongoose.connection.readyState
          };
        }
      } catch (error) {
        appMetrics.database = {
          connected: false,
          error: error.message
        };
      }

      // Queue performance
      try {
        const QueueManager = require('../queue/QueueManager');
        if (QueueManager) {
          const queueStats = await QueueManager.getStatistics();
          appMetrics.queues = queueStats;
        }
      } catch (error) {
        appMetrics.queues = { error: error.message };
      }

      // Cache performance
      try {
        const redis = require('../../config/redis');
        if (redis.client) {
          const cacheStart = process.hrtime.bigint();
          await redis.client.ping();
          const cacheLatency = Number(process.hrtime.bigint() - cacheStart) / 1000000;
          
          appMetrics.cache = {
            latency: cacheLatency,
            connected: redis.client.connected
          };
        }
      } catch (error) {
        appMetrics.cache = {
          connected: false,
          error: error.message
        };
      }

      this.recordPerformanceData('application', appMetrics);

    } catch (error) {
      logger.error('Error monitoring application performance:', error);
    }
  }

  /**
   * Monitor disk performance
   */
  async monitorDiskPerformance() {
    try {
      const timestamp = new Date();
      const cwd = process.cwd();

      // Get disk usage for current working directory
      const stats = await fs.stat(cwd);
      
      // Note: This is a simplified disk monitoring
      // For production, consider using system tools or libraries
      const diskMetrics = {
        timestamp,
        path: cwd,
        // Add more disk metrics as needed
        accessible: true
      };

      this.recordPerformanceData('disk', diskMetrics);

    } catch (error) {
      logger.error('Error monitoring disk performance:', error);
      
      const diskMetrics = {
        timestamp: new Date(),
        path: process.cwd(),
        accessible: false,
        error: error.message
      };

      this.recordPerformanceData('disk', diskMetrics);
    }
  }

  /**
   * Record performance data
   */
  recordPerformanceData(category, data) {
    if (!this.performanceData.has(category)) {
      this.performanceData.set(category, []);
    }

    const categoryData = this.performanceData.get(category);
    categoryData.push(data);

    // Keep only last 100 entries per category
    if (categoryData.length > 100) {
      categoryData.shift();
    }
  }

  /**
   * Check performance threshold
   */
  checkThreshold(metric, value, context = {}) {
    const threshold = this.thresholds.get(metric);
    if (!threshold) {
      return;
    }

    let level = null;
    let message = null;

    if (value >= threshold.critical) {
      level = 'critical';
      message = `${metric} is critical: ${value}% (threshold: ${threshold.critical}%)`;
    } else if (value >= threshold.warning) {
      level = 'warning';
      message = `${metric} is elevated: ${value}% (threshold: ${threshold.warning}%)`;
    }

    if (level) {
      this.generateAlert(metric, level, message, value, context);
    }
  }

  /**
   * Generate performance alert
   */
  generateAlert(metric, level, message, value, context = {}) {
    const alert = {
      id: `${metric}_${Date.now()}`,
      metric,
      level,
      message,
      value,
      context,
      timestamp: new Date(),
      resolved: false
    };

    this.alerts.push(alert);

    // Keep only last 50 alerts
    if (this.alerts.length > 50) {
      this.alerts.shift();
    }

    // Log alert
    if (level === 'critical') {
      logger.error(`Performance Alert [CRITICAL]: ${message}`, context);
    } else if (level === 'warning') {
      logger.warn(`Performance Alert [WARNING]: ${message}`, context);
    }

    // Emit alert event for other services
    this.emitAlert(alert);
  }

  /**
   * Emit alert to other services
   */
  emitAlert(alert) {
    try {
      // Notify monitoring manager
      const MonitoringManager = require('./MonitoringManager');
      if (MonitoringManager && MonitoringManager.isInitialized) {
        MonitoringManager.handlePerformanceAlert(alert);
      }

      // Notify alert manager
      const AlertManager = require('./AlertManager');
      if (AlertManager && AlertManager.isInitialized) {
        AlertManager.processAlert(alert);
      }

    } catch (error) {
      logger.error('Error emitting performance alert:', error);
    }
  }

  /**
   * Get performance summary
   */
  getPerformanceSummary(timeRangeMs = 3600000) { // Default 1 hour
    const summary = {};
    const cutoff = new Date(Date.now() - timeRangeMs);

    for (const [category, data] of this.performanceData) {
      const recentData = data.filter(d => d.timestamp >= cutoff);
      
      if (recentData.length > 0) {
        summary[category] = {
          count: recentData.length,
          latest: recentData[recentData.length - 1],
          timeRange: timeRangeMs
        };

        // Add category-specific aggregations
        if (category === 'system') {
          summary[category].avgMemoryUsage = this.calculateAverage(recentData, 'memory.percentage');
          summary[category].avgCpuUsage = this.calculateAverage(recentData, 'cpu.usage');
          summary[category].avgHeapUsage = this.calculateAverage(recentData, 'memory.heap.percentage');
        } else if (category === 'eventloop') {
          summary[category].avgLag = this.calculateAverage(recentData, 'lag');
          summary[category].maxLag = this.calculateMax(recentData, 'lag');
        }
      }
    }

    return summary;
  }

  /**
   * Calculate average for nested property
   */
  calculateAverage(data, property) {
    try {
      const values = data.map(item => this.getNestedProperty(item, property)).filter(v => v !== undefined);
      return values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;
    } catch (error) {
      return 0;
    }
  }

  /**
   * Calculate maximum for nested property
   */
  calculateMax(data, property) {
    try {
      const values = data.map(item => this.getNestedProperty(item, property)).filter(v => v !== undefined);
      return values.length > 0 ? Math.max(...values) : 0;
    } catch (error) {
      return 0;
    }
  }

  /**
   * Get nested property value
   */
  getNestedProperty(obj, path) {
    return path.split('.').reduce((current, key) => current && current[key], obj);
  }

  /**
   * Get recent alerts
   */
  getRecentAlerts(count = 10) {
    return this.alerts.slice(-count).reverse();
  }

  /**
   * Get performance metrics for specific category
   */
  getPerformanceMetrics(category, limit = 50) {
    const data = this.performanceData.get(category) || [];
    return data.slice(-limit);
  }

  /**
   * Set performance threshold
   */
  setThreshold(metric, warning, critical) {
    this.thresholds.set(metric, { warning, critical });
    logger.debug(`Updated threshold for ${metric}: warning=${warning}, critical=${critical}`);
  }

  /**
   * Get all thresholds
   */
  getThresholds() {
    const thresholds = {};
    for (const [metric, threshold] of this.thresholds) {
      thresholds[metric] = threshold;
    }
    return thresholds;
  }

  /**
   * Clear performance data
   */
  clearPerformanceData(category = null) {
    if (category) {
      this.performanceData.delete(category);
      logger.debug(`Cleared performance data for: ${category}`);
    } else {
      this.performanceData.clear();
      logger.debug('Cleared all performance data');
    }
  }

  /**
   * Clear alerts
   */
  clearAlerts() {
    this.alerts = [];
    logger.debug('Cleared all performance alerts');
  }

  /**
   * Get performance statistics
   */
  getPerformanceStatistics() {
    return {
      categories: Array.from(this.performanceData.keys()),
      totalDataPoints: Array.from(this.performanceData.values()).reduce((sum, data) => sum + data.length, 0),
      activeAlerts: this.alerts.filter(alert => !alert.resolved).length,
      totalAlerts: this.alerts.length,
      thresholds: this.getThresholds(),
      uptime: process.uptime(),
      monitoringInterval: this.monitoringInterval
    };
  }

  /**
   * Stop performance monitoring
   */
  stopMonitoring() {
    for (const [name, interval] of this.monitoringIntervals) {
      clearInterval(interval);
    }
    this.monitoringIntervals.clear();
    logger.debug('Stopped performance monitoring');
  }

  /**
   * Shutdown performance monitor
   */
  async shutdown() {
    this.stopMonitoring();
    this.performanceData.clear();
    this.alerts = [];
    this.thresholds.clear();
    this.isInitialized = false;
    logger.info('Performance Monitor shutdown complete');
  }
}

module.exports = PerformanceMonitor;