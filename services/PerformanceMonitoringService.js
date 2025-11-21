const os = require('os');
const process = require('process');
const { logger } = require('../middleware/logger');
const { cacheService } = require('./CacheService');
const { dbOptimizationService } = require('./DatabaseOptimizationService');

class PerformanceMonitoringService {
  constructor() {
    this.metrics = {
      requests: new Map(),
      errors: new Map(),
      performance: new Map(),
      system: new Map()
    };
    this.alerts = [];
    this.thresholds = {
      responseTime: 1000,
      memoryUsage: 0.8,  
      cpuUsage: 0.8,      
      errorRate: 0.05,
      diskUsage: 0.9   
    };
    this.monitoringInterval = null;
    this.reportingInterval = null;
  }

  /**
   * Initialize performance monitoring
   */
  initialize() {
    try {
      // Allow overriding thresholds via environment variables
      const memThresh = process.env.PM_MEMORY_THRESHOLD;
      if (memThresh && !isNaN(parseFloat(memThresh))) {
        this.thresholds.memoryUsage = parseFloat(memThresh);
        logger.info(`PerformanceMonitoring: memory threshold set to ${this.thresholds.memoryUsage}`);
      }
      const cpuThresh = process.env.PM_CPU_THRESHOLD;
      if (cpuThresh && !isNaN(parseFloat(cpuThresh))) {
        this.thresholds.cpuUsage = parseFloat(cpuThresh);
        logger.info(`PerformanceMonitoring: CPU threshold set to ${this.thresholds.cpuUsage}`);
      }
      this.startSystemMonitoring();
      this.startPerformanceReporting();
      this.setupGracefulShutdown();
      
      logger.info('Performance monitoring service initialized');
    } catch (error) {
      logger.error('Failed to initialize performance monitoring:', error);
    }
  }

  /**
   * Start system resource monitoring
   */
  startSystemMonitoring() {
    this.monitoringInterval = setInterval(async () => {
      try {
        await this.collectSystemMetrics();
        await this.checkThresholds();
      } catch (error) {
        logger.error('System monitoring error:', error);
      }
    }, 30000); // Every 30 seconds
  }

  /**
   * Start performance reporting
   */
  startPerformanceReporting() {
    this.reportingInterval = setInterval(async () => {
      try {
        const report = await this.generatePerformanceReport();
        await this.storeMetrics(report);
        
        if (process.env.NODE_ENV === 'development') {
          logger.info('Performance Report:', JSON.stringify(report, null, 2));
        }
      } catch (error) {
        logger.error('Performance reporting error:', error);
      }
    }, 300000); // Every 5 minutes
  }

  /**
   * Collect comprehensive system metrics
   */
  async collectSystemMetrics() {
    const timestamp = Date.now();
    
    // CPU metrics
    const cpuUsage = process.cpuUsage();
    const cpuPercent = (cpuUsage.user + cpuUsage.system) / 1000000 / os.uptime(); // Simplified calculation
    
    // Memory metrics
    const memoryUsage = process.memoryUsage();
    const totalMemory = os.totalmem();
    const freeMemory = os.freemem();
    const memoryPercent = (totalMemory - freeMemory) / totalMemory;
    
    // System load
    const loadAverage = os.loadavg();
    
    // Network connections (if available)
    let networkConnections = 0;
    try {
      // This would require additional system monitoring tools
      networkConnections = this.getActiveConnections();
    } catch (error) {
      // Ignore if not available
    }

    const systemMetrics = {
      timestamp,
      cpu: {
        usage: cpuPercent,
        loadAverage: loadAverage[0],
        cores: os.cpus().length
      },
      memory: {
        total: totalMemory,
        free: freeMemory,
        used: totalMemory - freeMemory,
        percent: memoryPercent,
        process: {
          rss: memoryUsage.rss,
          heapTotal: memoryUsage.heapTotal,
          heapUsed: memoryUsage.heapUsed,
          external: memoryUsage.external
        }
      },
      system: {
        platform: os.platform(),
        architecture: os.arch(),
        uptime: os.uptime(),
        processUptime: process.uptime(),
        nodeVersion: process.version
      },
      network: {
        connections: networkConnections
      }
    };

    // Store metrics
    this.metrics.system.set(timestamp, systemMetrics);
    
    // Keep only last 24 hours of data (720 samples at 2-minute intervals)
    this.pruneMetrics(this.metrics.system, 720);

    return systemMetrics;
  }

  /**
   * Get active network connections (simplified)
   */
  getActiveConnections() {
    try {
      // In production, this should integrate with actual system monitoring
      // For now, return 0 as we can't get real network connection data without additional tools
      return 0;
    } catch (error) {
      logger.warn('Unable to get network connection count:', error.message);
      return 0;
    }
  }

  /**
   * Monitor request performance
   */
  recordRequest(req, res, duration) {
    const timestamp = Date.now();
    const route = this.normalizeRoute(req.path);
    const method = req.method;
    const statusCode = res.statusCode;
    const key = `${method}:${route}`;

    // Initialize route metrics if not exists
    if (!this.metrics.requests.has(key)) {
      this.metrics.requests.set(key, {
        route,
        method,
        count: 0,
        totalTime: 0,
        minTime: Infinity,
        maxTime: 0,
        avgTime: 0,
        statusCodes: new Map(),
        errors: 0,
        lastAccessed: null
      });
    }

    const routeMetrics = this.metrics.requests.get(key);
    
    // Update metrics
    routeMetrics.count++;
    routeMetrics.totalTime += duration;
    routeMetrics.minTime = Math.min(routeMetrics.minTime, duration);
    routeMetrics.maxTime = Math.max(routeMetrics.maxTime, duration);
    routeMetrics.avgTime = routeMetrics.totalTime / routeMetrics.count;
    routeMetrics.lastAccessed = timestamp;

    // Track status codes
    const statusCodeStr = statusCode.toString();
    const statusCount = routeMetrics.statusCodes.get(statusCodeStr) || 0;
    routeMetrics.statusCodes.set(statusCodeStr, statusCount + 1);

    // Track errors
    if (statusCode >= 400) {
      routeMetrics.errors++;
    }

    // Store individual request for detailed analysis
    this.metrics.performance.set(timestamp, {
      timestamp,
      route,
      method,
      statusCode,
      duration,
      userAgent: req.get('User-Agent'),
      ip: req.ip,
      userId: req.user?.id
    });

    // Prune old performance data (keep last 1000 requests)
    this.pruneMetrics(this.metrics.performance, 1000);

    // Check for slow requests
    if (duration > this.thresholds.responseTime) {
      this.recordAlert('slow_request', {
        route: key,
        duration,
        threshold: this.thresholds.responseTime
      });
    }
  }

  /**
   * Normalize route for consistent metrics
   */
  normalizeRoute(path) {
    // Replace IDs and dynamic segments with placeholders
    return path
      .replace(/\/[0-9a-fA-F]{24}/g, '/:id') // MongoDB ObjectIds
      .replace(/\/\d+/g, '/:id') // Numeric IDs
      .replace(/\/[a-zA-Z0-9-_]{10,}/g, '/:token'); // Long tokens
  }

  /**
   * Check performance thresholds and generate alerts
   */
  async checkThresholds() {
    const systemMetrics = Array.from(this.metrics.system.values()).slice(-1)[0];
    
    if (!systemMetrics) return;

    // Check CPU usage
    if (systemMetrics.cpu.usage > this.thresholds.cpuUsage) {
      this.recordAlert('high_cpu', {
        current: systemMetrics.cpu.usage,
        threshold: this.thresholds.cpuUsage
      });
    }

    // Check memory usage
    if (systemMetrics.memory.percent > this.thresholds.memoryUsage) {
      this.recordAlert('high_memory', {
        current: systemMetrics.memory.percent,
        threshold: this.thresholds.memoryUsage
      });
    }

    // Check error rates
    const errorRate = this.calculateErrorRate();
    if (errorRate > this.thresholds.errorRate) {
      this.recordAlert('high_error_rate', {
        current: errorRate,
        threshold: this.thresholds.errorRate
      });
    }
  }

  /**
   * Calculate current error rate
   */
  calculateErrorRate() {
    let totalRequests = 0;
    let totalErrors = 0;

    for (const metrics of this.metrics.requests.values()) {
      totalRequests += metrics.count;
      totalErrors += metrics.errors;
    }

    return totalRequests > 0 ? totalErrors / totalRequests : 0;
  }

  /**
   * Record performance alert
   */
  recordAlert(type, data) {
    const alert = {
      type,
      timestamp: Date.now(),
      data,
      severity: this.getAlertSeverity(type, data)
    };

    this.alerts.push(alert);
    
    // Keep only last 100 alerts
    if (this.alerts.length > 100) {
      this.alerts.shift();
    }

    // Log critical alerts
    if (alert.severity === 'critical') {
      logger.error(`Performance Alert [${type}]:`, data);
    } else if (alert.severity === 'warning') {
      logger.warn(`Performance Alert [${type}]:`, data);
    }
  }

  /**
   * Determine alert severity
   */
  getAlertSeverity(type, data) {
    switch (type) {
      case 'high_cpu':
      case 'high_memory':
        return data.current > 0.9 ? 'critical' : 'warning';
      case 'high_error_rate':
        return data.current > 0.1 ? 'critical' : 'warning';
      case 'slow_request':
        return data.duration > 5000 ? 'critical' : 'warning';
      default:
        return 'info';
    }
  }

  /**
   * Generate comprehensive performance report
   */
  async generatePerformanceReport() {
    const now = Date.now();
    const oneHourAgo = now - (60 * 60 * 1000);

    // Get recent system metrics
    const recentSystemMetrics = Array.from(this.metrics.system.entries())
      .filter(([timestamp]) => timestamp >= oneHourAgo)
      .map(([, metrics]) => metrics);

    // Get request metrics
    const requestSummary = this.getRequestSummary();

    // Get database metrics
    const dbMetrics = await dbOptimizationService.getDatabaseMetrics().catch(() => ({}));

    // Get cache metrics
    const cacheMetrics = await cacheService.getStats().catch(() => ({}));

    // Calculate averages for system metrics
    const avgSystemMetrics = this.calculateAverageMetrics(recentSystemMetrics);

    return {
      timestamp: now,
      period: '1_hour',
      system: avgSystemMetrics,
      requests: requestSummary,
      database: dbMetrics,
      cache: cacheMetrics,
      alerts: this.getRecentAlerts(oneHourAgo),
      recommendations: this.generateRecommendations()
    };
  }

  /**
   * Calculate average system metrics
   */
  calculateAverageMetrics(metrics) {
    if (metrics.length === 0) return null;

    const sums = {
      cpuUsage: 0,
      memoryPercent: 0,
      heapUsed: 0,
      loadAverage: 0
    };

    for (const metric of metrics) {
      sums.cpuUsage += metric.cpu.usage || 0;
      sums.memoryPercent += metric.memory.percent || 0;
      sums.heapUsed += metric.memory.process.heapUsed || 0;
      sums.loadAverage += metric.cpu.loadAverage || 0;
    }

    const count = metrics.length;
    return {
      cpu: {
        avgUsage: sums.cpuUsage / count,
        avgLoadAverage: sums.loadAverage / count,
        cores: metrics[0]?.cpu.cores || 0
      },
      memory: {
        avgPercent: sums.memoryPercent / count,
        avgHeapUsed: sums.heapUsed / count,
        total: metrics[0]?.memory.total || 0
      },
      dataPoints: count
    };
  }

  /**
   * Get request summary statistics
   */
  getRequestSummary() {
    const summary = {
      totalRequests: 0,
      totalErrors: 0,
      avgResponseTime: 0,
      slowestRoutes: [],
      mostActiveRoutes: [],
      errorRoutes: []
    };

    const routeStats = Array.from(this.metrics.requests.values())
      .sort((a, b) => b.count - a.count);

    let totalTime = 0;

    for (const route of routeStats) {
      summary.totalRequests += route.count;
      summary.totalErrors += route.errors;
      totalTime += route.totalTime;
    }

    summary.avgResponseTime = summary.totalRequests > 0 ? totalTime / summary.totalRequests : 0;
    summary.errorRate = summary.totalRequests > 0 ? summary.totalErrors / summary.totalRequests : 0;

    // Top 5 slowest routes
    summary.slowestRoutes = routeStats
      .sort((a, b) => b.avgTime - a.avgTime)
      .slice(0, 5)
      .map(route => ({
        route: `${route.method} ${route.route}`,
        avgTime: route.avgTime,
        count: route.count
      }));

    // Top 5 most active routes
    summary.mostActiveRoutes = routeStats
      .slice(0, 5)
      .map(route => ({
        route: `${route.method} ${route.route}`,
        count: route.count,
        avgTime: route.avgTime
      }));

    // Routes with most errors
    summary.errorRoutes = routeStats
      .filter(route => route.errors > 0)
      .sort((a, b) => (b.errors / b.count) - (a.errors / a.count))
      .slice(0, 5)
      .map(route => ({
        route: `${route.method} ${route.route}`,
        errors: route.errors,
        total: route.count,
        errorRate: route.errors / route.count
      }));

    return summary;
  }

  /**
   * Get recent alerts
   */
  getRecentAlerts(since) {
    return this.alerts.filter(alert => alert.timestamp >= since);
  }

  /**
   * Generate performance recommendations
   */
  generateRecommendations() {
    const recommendations = [];
    const systemMetrics = Array.from(this.metrics.system.values()).slice(-1)[0];
    const requestStats = Array.from(this.metrics.requests.values());

    if (systemMetrics) {
      // Memory recommendations
      if (systemMetrics.memory.percent > 0.8) {
        recommendations.push({
          type: 'memory',
          priority: 'high',
          message: 'Memory usage is high. Consider implementing pagination, optimizing queries, or increasing server memory.',
          action: 'optimize_memory'
        });
      }

      // CPU recommendations
      if (systemMetrics.cpu.usage > 0.8) {
        recommendations.push({
          type: 'cpu',
          priority: 'high',
          message: 'CPU usage is high. Consider optimizing expensive operations, adding caching, or scaling horizontally.',
          action: 'optimize_cpu'
        });
      }
    }

    // Slow route recommendations
    const slowRoutes = requestStats
      .filter(route => route.avgTime > this.thresholds.responseTime)
      .sort((a, b) => b.avgTime - a.avgTime);

    if (slowRoutes.length > 0) {
      recommendations.push({
        type: 'performance',
        priority: 'medium',
        message: `${slowRoutes.length} routes are performing slowly. Consider adding database indexes, caching, or query optimization.`,
        action: 'optimize_routes',
        details: slowRoutes.slice(0, 3).map(r => `${r.method} ${r.route}`)
      });
    }

    // Error rate recommendations
    const errorRate = this.calculateErrorRate();
    if (errorRate > 0.02) {
      recommendations.push({
        type: 'reliability',
        priority: 'high',
        message: 'Error rate is elevated. Check application logs and implement better error handling.',
        action: 'fix_errors'
      });
    }

    return recommendations;
  }

  /**
   * Store metrics for historical analysis
   */
  async storeMetrics(report) {
    try {
      // Store in cache for quick access
      const cacheKey = `performance_report:${report.timestamp}`;
      await cacheService.set(cacheKey, report, 86400); // 24 hours

      // Keep last 24 reports in memory
      this.pruneMetrics(new Map([[report.timestamp, report]]), 24);
      
    } catch (error) {
      logger.error('Failed to store performance metrics:', error);
    }
  }

  /**
   * Prune old metrics to prevent memory leaks
   */
  pruneMetrics(metricsMap, keepCount) {
    const entries = Array.from(metricsMap.entries())
      .sort(([a], [b]) => b - a); // Sort by timestamp descending

    // Keep only the most recent entries
    const toKeep = entries.slice(0, keepCount);
    
    metricsMap.clear();
    for (const [key, value] of toKeep) {
      metricsMap.set(key, value);
    }
  }

  /**
   * Get current performance dashboard data
   */
  async getDashboardData() {
    const latestReport = await this.generatePerformanceReport();
    const systemMetrics = Array.from(this.metrics.system.values()).slice(-10); // Last 10 samples
    
    return {
      current: latestReport,
      trends: {
        system: systemMetrics,
        alerts: this.alerts.slice(-20)
      },
      health: this.calculateSystemHealth(latestReport)
    };
  }

  /**
   * Calculate overall system health score
   */
  calculateSystemHealth(report) {
    let score = 100;
    const factors = [];

    if (report.system) {
      // CPU health (30% weight)
      const cpuHealth = Math.max(0, 100 - (report.system.cpu.avgUsage * 100));
      score -= (100 - cpuHealth) * 0.3;
      factors.push({ name: 'CPU', score: cpuHealth, weight: 0.3 });

      // Memory health (25% weight)
      const memoryHealth = Math.max(0, 100 - (report.system.memory.avgPercent * 100));
      score -= (100 - memoryHealth) * 0.25;
      factors.push({ name: 'Memory', score: memoryHealth, weight: 0.25 });
    }

    if (report.requests) {
      // Response time health (25% weight)
      const responseTimeHealth = Math.max(0, 100 - (report.requests.avgResponseTime / 10));
      score -= (100 - responseTimeHealth) * 0.25;
      factors.push({ name: 'Response Time', score: responseTimeHealth, weight: 0.25 });

      // Error rate health (20% weight)
      const errorHealth = Math.max(0, 100 - (report.requests.errorRate * 1000));
      score -= (100 - errorHealth) * 0.2;
      factors.push({ name: 'Error Rate', score: errorHealth, weight: 0.2 });
    }

    return {
      score: Math.max(0, Math.min(100, score)),
      grade: this.getHealthGrade(score),
      factors
    };
  }

  /**
   * Get health grade based on score
   */
  getHealthGrade(score) {
    if (score >= 90) return 'A';
    if (score >= 80) return 'B';
    if (score >= 70) return 'C';
    if (score >= 60) return 'D';
    return 'F';
  }

  /**
   * Middleware for automatic request monitoring
   */
  middleware() {
    return (req, res, next) => {
      const startTime = Date.now();

      // Override res.end to capture response time
      const originalEnd = res.end;
      res.end = (...args) => {
        const duration = Date.now() - startTime;
        this.recordRequest(req, res, duration);
        originalEnd.apply(res, args);
      };

      next();
    };
  }

  /**
   * Setup graceful shutdown
   */
  setupGracefulShutdown() {
    const shutdown = () => {
      logger.info('Shutting down performance monitoring...');
      
      if (this.monitoringInterval) {
        clearInterval(this.monitoringInterval);
      }
      
      if (this.reportingInterval) {
        clearInterval(this.reportingInterval);
      }
    };

    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
  }
}

// Singleton instance
const performanceMonitor = new PerformanceMonitoringService();

module.exports = {
  performanceMonitor,
  PerformanceMonitoringService
};