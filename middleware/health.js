const mongoose = require('mongoose');
const { logger } = require('./logger');

/**
 * Health check endpoint
 * Returns system status for load balancers and monitoring
 */
const healthCheck = async (req, res) => {
  try {
    const health = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      version: process.env.npm_package_version || '1.0.0'
    };

    // Check database connection
    if (mongoose.connection.readyState === 1) {
      health.database = 'connected';
    } else {
      health.status = 'unhealthy';
      health.database = 'disconnected';
    }

    // Check Redis if available
    if (global.redisClient) {
      try {
        await global.redisClient.ping();
        health.redis = 'connected';
      } catch (redisError) {
        health.redis = 'disconnected';
        if (process.env.NODE_ENV === 'production') {
          health.status = 'degraded';
        }
      }
    }

    const statusCode = health.status === 'healthy' ? 200 :
                      health.status === 'degraded' ? 200 : 503;

    res.status(statusCode).json(health);
  } catch (error) {
    logger.error('Health check failed', { error: error.message });
    res.status(503).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      error: 'Health check failed'
    });
  }
};

/**
 * Detailed health check with metrics
 * For monitoring systems and detailed diagnostics
 */
const detailedHealthCheck = async (req, res) => {
  try {
    const health = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      version: process.env.npm_package_version || '1.0.0',
      nodeVersion: process.version,
      environment: process.env.NODE_ENV || 'development'
    };

    // Database health
    health.database = {
      status: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
      readyState: mongoose.connection.readyState,
      name: mongoose.connection.name,
      host: mongoose.connection.host
    };

    if (mongoose.connection.readyState !== 1) {
      health.status = 'unhealthy';
    }

    // Redis health
    if (global.redisClient) {
      try {
        const ping = await global.redisClient.ping();
        health.redis = {
          status: 'connected',
          response: ping
        };
      } catch (redisError) {
        health.redis = {
          status: 'disconnected',
          error: redisError.message
        };
        if (process.env.NODE_ENV === 'production') {
          health.status = 'degraded';
        }
      }
    }

    // System metrics
    health.system = {
      platform: process.platform,
      arch: process.arch,
      cpuUsage: process.cpuUsage(),
      loadAverage: require('os').loadavg(),
      totalMemory: require('os').totalmem(),
      freeMemory: require('os').freemem()
    };

    // Process metrics
    health.process = {
      pid: process.pid,
      ppid: process.ppid,
      gid: process.getgid?.(),
      uid: process.getuid?.()
    };

    const statusCode = health.status === 'healthy' ? 200 :
                      health.status === 'degraded' ? 200 : 503;

    res.status(statusCode).json(health);
  } catch (error) {
    logger.error('Detailed health check failed', { error: error.message });
    res.status(503).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      error: 'Detailed health check failed'
    });
  }
};

/**
 * Readiness check for Kubernetes
 * Checks if the application is ready to serve traffic
 */
const readinessCheck = async (req, res) => {
  try {
    // Check if database is connected
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        status: 'not ready',
        reason: 'Database not connected',
        timestamp: new Date().toISOString()
      });
    }

    // Check if server is listening (basic check)
    res.status(200).json({
      status: 'ready',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('Readiness check failed', { error: error.message });
    res.status(503).json({
      status: 'not ready',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
};

module.exports = {
  healthCheck,
  detailedHealthCheck,
  readinessCheck
};
