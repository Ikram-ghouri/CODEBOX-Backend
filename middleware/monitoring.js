const os = require('os');
const process = require('process');
const mongoose = require('mongoose');
const redis = require('redis');

/**
 * System metrics collector
 */
class MetricsCollector {
  constructor() {
    this.metrics = {
      requests: {
        total: 0,
        successful: 0,
        failed: 0,
        byEndpoint: {},
        byMethod: {},
        byStatusCode: {}
      },
      performance: {
        averageResponseTime: 0,
        slowestRequests: [],
        memoryUsage: [],
        cpuUsage: []
      },
      errors: {
        total: 0,
        byType: {},
        recent: []
      },
      database: {
        connections: 0,
        queries: 0,
        slowQueries: 0,
        errors: 0
      },
      cache: {
        hits: 0,
        misses: 0,
        operations: 0,
        errors: 0
      }
    };
    
    this.startTime = Date.now();
    // Avoid background timers during tests to prevent open handle warnings
    if (process.env.NODE_ENV !== 'test') {
      this.initializeSystemMonitoring();
    }
  }

  initializeSystemMonitoring() {
    // Monitor system resources every 30 seconds
    setInterval(() => {
      this.collectSystemMetrics();
    }, 30000);

    // Monitor memory usage every 5 seconds
    setInterval(() => {
      this.collectMemoryMetrics();
    }, 5000);
  }

  collectSystemMetrics() {
    const memUsage = process.memoryUsage();
    const cpuUsage = process.cpuUsage();
    
    this.metrics.performance.memoryUsage.push({
      timestamp: Date.now(),
      rss: memUsage.rss,
      heapTotal: memUsage.heapTotal,
      heapUsed: memUsage.heapUsed,
      external: memUsage.external,
      arrayBuffers: memUsage.arrayBuffers
    });

    // Keep only last 100 measurements
    if (this.metrics.performance.memoryUsage.length > 100) {
      this.metrics.performance.memoryUsage = this.metrics.performance.memoryUsage.slice(-100);
    }
  }

  collectMemoryMetrics() {
    const memUsage = process.memoryUsage();
    const systemMem = {
      total: os.totalmem(),
      free: os.freemem(),
      used: os.totalmem() - os.freemem()
    };

    // Log memory warnings
    if (memUsage.heapUsed > 500 * 1024 * 1024) { // 500MB
      console.warn('High memory usage detected:', {
        heapUsed: memUsage.heapUsed,
        heapTotal: memUsage.heapTotal
      });
    }
  }

  recordRequest(method, endpoint, statusCode, duration, userId = null) {
    this.metrics.requests.total++;
    
    if (statusCode >= 200 && statusCode < 400) {
      this.metrics.requests.successful++;
    } else {
      this.metrics.requests.failed++;
    }

    // Track by endpoint
    if (!this.metrics.requests.byEndpoint[endpoint]) {
      this.metrics.requests.byEndpoint[endpoint] = { total: 0, successful: 0, failed: 0 };
    }
    this.metrics.requests.byEndpoint[endpoint].total++;
    if (statusCode >= 200 && statusCode < 400) {
      this.metrics.requests.byEndpoint[endpoint].successful++;
    } else {
      this.metrics.requests.byEndpoint[endpoint].failed++;
    }

    // Track by method
    if (!this.metrics.requests.byMethod[method]) {
      this.metrics.requests.byMethod[method] = 0;
    }
    this.metrics.requests.byMethod[method]++;

    // Track by status code
    if (!this.metrics.requests.byStatusCode[statusCode]) {
      this.metrics.requests.byStatusCode[statusCode] = 0;
    }
    this.metrics.requests.byStatusCode[statusCode]++;

    // Track slow requests
    if (duration > 1000) { // 1 second
      this.metrics.performance.slowestRequests.push({
        method,
        endpoint,
        duration,
        timestamp: Date.now(),
        userId
      });

      // Keep only last 50 slow requests
      if (this.metrics.performance.slowestRequests.length > 50) {
        this.metrics.performance.slowestRequests = this.metrics.performance.slowestRequests.slice(-50);
      }
    }

    // Update average response time
    this.updateAverageResponseTime(duration);
  }

  updateAverageResponseTime(duration) {
    const currentAvg = this.metrics.performance.averageResponseTime;
    const totalRequests = this.metrics.requests.total;
    
    this.metrics.performance.averageResponseTime = 
      ((currentAvg * (totalRequests - 1)) + duration) / totalRequests;
  }

  recordError(error, context = {}) {
    this.metrics.errors.total++;
    
    const errorType = error.name || 'UnknownError';
    if (!this.metrics.errors.byType[errorType]) {
      this.metrics.errors.byType[errorType] = 0;
    }
    this.metrics.errors.byType[errorType]++;

    // Track recent errors
    this.metrics.errors.recent.push({
      error: error.message,
      type: errorType,
      stack: error.stack,
      context,
      timestamp: Date.now()
    });

    // Keep only last 100 errors
    if (this.metrics.errors.recent.length > 100) {
      this.metrics.errors.recent = this.metrics.errors.recent.slice(-100);
    }
  }

  recordDatabaseOperation(type, duration, success = true) {
    this.metrics.database.queries++;
    
    if (!success) {
      this.metrics.database.errors++;
    }
    
    if (duration > 1000) { // 1 second
      this.metrics.database.slowQueries++;
    }
  }

  recordCacheOperation(hit, success = true) {
    this.metrics.cache.operations++;
    
    if (hit) {
      this.metrics.cache.hits++;
    } else {
      this.metrics.cache.misses++;
    }
    
    if (!success) {
      this.metrics.cache.errors++;
    }
  }

  getMetrics() {
    const uptime = Date.now() - this.startTime;
    const memUsage = process.memoryUsage();
    
    return {
      ...this.metrics,
      system: {
        uptime,
        nodeVersion: process.version,
        platform: os.platform(),
        arch: os.arch(),
        cpus: os.cpus().length,
        loadAverage: os.loadavg(),
        memory: {
          total: os.totalmem(),
          free: os.freemem(),
          used: os.totalmem() - os.freemem()
        },
        process: {
          pid: process.pid,
          memory: memUsage,
          cpu: process.cpuUsage(),
          uptime: process.uptime()
        }
      }
    };
  }

  reset() {
    this.metrics = {
      requests: {
        total: 0,
        successful: 0,
        failed: 0,
        byEndpoint: {},
        byMethod: {},
        byStatusCode: {}
      },
      performance: {
        averageResponseTime: 0,
        slowestRequests: [],
        memoryUsage: [],
        cpuUsage: []
      },
      errors: {
        total: 0,
        byType: {},
        recent: []
      },
      database: {
        connections: 0,
        queries: 0,
        slowQueries: 0,
        errors: 0
      },
      cache: {
        hits: 0,
        misses: 0,
        operations: 0,
        errors: 0
      }
    };
    this.startTime = Date.now();
  }
}

// Global metrics collector instance
const metricsCollector = new MetricsCollector();

/**
 * Request metrics middleware
 */
const requestMetrics = (req, res, next) => {
  const start = Date.now();
  
  // Override res.end to capture metrics
  const originalEnd = res.end;
  res.end = function(chunk, encoding) {
    const duration = Date.now() - start;
    
    metricsCollector.recordRequest(
      req.method,
      req.route?.path || req.path,
      res.statusCode,
      duration,
      req.user?.id
    );
    
    originalEnd.call(this, chunk, encoding);
  };
  
  next();
};

/**
 * Database metrics middleware
 */
const dbMetrics = (req, res, next) => {
  const start = Date.now();
  
  // Override res.end to capture database metrics
  const originalEnd = res.end;
  res.end = function(chunk, encoding) {
    const duration = Date.now() - start;
    
    // Check if this was a database operation
    if (req.route?.path?.includes('/api/')) {
      metricsCollector.recordDatabaseOperation('query', duration, res.statusCode < 400);
    }
    
    originalEnd.call(this, chunk, encoding);
  };
  
  next();
};

/**
 * Health check middleware
 */
const healthCheck = async (req, res) => {
  try {
    const health = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      version: process.env.npm_package_version || '1.0.0',
      environment: process.env.NODE_ENV || 'development'
    };

    // Check database connection
    if (mongoose.connection.readyState === 1) {
      health.database = {
        status: 'connected',
        host: mongoose.connection.host,
        port: mongoose.connection.port,
        name: mongoose.connection.name
      };
    } else {
      health.database = {
        status: 'disconnected',
        readyState: mongoose.connection.readyState
      };
      health.status = 'unhealthy';
    }

    // Check Redis connection (if enabled)
    if (process.env.REDIS_ENABLED === 'true') {
      try {
        const redisClient = redis.createClient({
          url: process.env.REDIS_URL || `redis://${process.env.REDIS_HOST}:${process.env.REDIS_PORT}`
        });
        await redisClient.ping();
        health.redis = { status: 'connected' };
        await redisClient.quit();
      } catch (error) {
        health.redis = { status: 'disconnected', error: error.message };
        health.status = 'degraded';
      }
    }

    // Check memory usage
    const memUsage = process.memoryUsage();
    health.memory = {
      rss: memUsage.rss,
      heapTotal: memUsage.heapTotal,
      heapUsed: memUsage.heapUsed,
      external: memUsage.external
    };

    // Check if memory usage is too high
    if (memUsage.heapUsed > 1000 * 1024 * 1024) { // 1GB
      health.status = 'degraded';
      health.warnings = health.warnings || [];
      health.warnings.push('High memory usage detected');
    }

    const statusCode = health.status === 'healthy' ? 200 : 503;
    res.status(statusCode).json(health);
  } catch (error) {
    res.status(503).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      error: error.message
    });
  }
};

/**
 * Detailed health check with metrics
 */
const detailedHealthCheck = async (req, res) => {
  try {
    const health = await healthCheck(req, res);
    const metrics = metricsCollector.getMetrics();
    
    res.json({
      ...health,
      metrics: {
        requests: metrics.requests,
        performance: metrics.performance,
        errors: metrics.errors,
        system: metrics.system
      }
    });
  } catch (error) {
    res.status(503).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      error: error.message
    });
  }
};

/**
 * Readiness check for Kubernetes
 */
const readinessCheck = async (req, res) => {
  try {
    // Check if all critical services are ready
    const checks = {
      database: mongoose.connection.readyState === 1,
      server: true
    };

    if (process.env.REDIS_ENABLED === 'true') {
      try {
        const redisClient = redis.createClient({
          url: process.env.REDIS_URL || `redis://${process.env.REDIS_HOST}:${process.env.REDIS_PORT}`
        });
        await redisClient.ping();
        checks.redis = true;
        await redisClient.quit();
      } catch (error) {
        checks.redis = false;
      }
    }

    const allReady = Object.values(checks).every(check => check === true);
    
    if (allReady) {
      res.status(200).json({
        status: 'ready',
        timestamp: new Date().toISOString(),
        checks
      });
    } else {
      res.status(503).json({
        status: 'not ready',
        timestamp: new Date().toISOString(),
        checks
      });
    }
  } catch (error) {
    res.status(503).json({
      status: 'not ready',
      timestamp: new Date().toISOString(),
      error: error.message
    });
  }
};

/**
 * Metrics endpoint
 */
const getMetrics = (req, res) => {
  const metrics = metricsCollector.getMetrics();
  res.json(metrics);
};

/**
 * Reset metrics endpoint (admin only)
 */
const resetMetrics = (req, res) => {
  metricsCollector.reset();
  res.json({
    message: 'Metrics reset successfully',
    timestamp: new Date().toISOString()
  });
};

module.exports = {
  metricsCollector,
  requestMetrics,
  dbMetrics,
  healthCheck,
  detailedHealthCheck,
  readinessCheck,
  getMetrics,
  resetMetrics
};
