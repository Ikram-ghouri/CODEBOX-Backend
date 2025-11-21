const logger = require('../../utils/logger');
const mongoose = require('mongoose');

/**
 * Comprehensive health check service
 */
class HealthCheckService {
  constructor() {
    this.healthChecks = new Map();
    this.lastResults = new Map();
    this.healthHistory = new Map();
    this.isInitialized = false;
  }

  /**
   * Initialize health check service
   */
  async initialize() {
    this.registerDefaultHealthChecks();
    this.isInitialized = true;
    logger.info('Health Check Service initialized');
  }

  /**
   * Register default health checks
   */
  registerDefaultHealthChecks() {
    // Database health check
    this.registerHealthCheck('database', async () => {
      try {
        if (mongoose.connection.readyState !== 1) {
          return {
            status: 'unhealthy',
            message: 'Database not connected',
            details: { readyState: mongoose.connection.readyState }
          };
        }

        // Test database query
        const start = Date.now();
        await mongoose.connection.db.admin().ping();
        const responseTime = Date.now() - start;

        if (responseTime > 5000) {
          return {
            status: 'degraded',
            message: 'Database response time high',
            details: { responseTime }
          };
        }

        return {
          status: 'healthy',
          message: 'Database connected and responsive',
          details: {
            readyState: mongoose.connection.readyState,
            responseTime,
            host: mongoose.connection.host,
            name: mongoose.connection.name
          }
        };
      } catch (error) {
        return {
          status: 'unhealthy',
          message: `Database health check failed: ${error.message}`,
          details: { error: error.message }
        };
      }
    });

    // Redis health check
    this.registerHealthCheck('redis', async () => {
      try {
        const redis = require('../../config/redis');
        
        if (!redis.client) {
          return {
            status: 'degraded',
            message: 'Redis client not initialized'
          };
        }

        const start = Date.now();
        await redis.client.ping();
        const responseTime = Date.now() - start;

        if (responseTime > 3000) {
          return {
            status: 'degraded',
            message: 'Redis response time high',
            details: { responseTime }
          };
        }

        return {
          status: 'healthy',
          message: 'Redis connected and responsive',
          details: {
            responseTime,
            connected: redis.client.connected,
            ready: redis.client.ready
          }
        };
      } catch (error) {
        return {
          status: 'unhealthy',
          message: `Redis health check failed: ${error.message}`,
          details: { error: error.message }
        };
      }
    });

    // Memory health check
    this.registerHealthCheck('memory', async () => {
      try {
        const memoryUsage = process.memoryUsage();
        const totalMemory = memoryUsage.heapTotal;
        const usedMemory = memoryUsage.heapUsed;
        const memoryPercentage = (usedMemory / totalMemory) * 100;

        let status = 'healthy';
        let message = 'Memory usage normal';

        if (memoryPercentage > 90) {
          status = 'unhealthy';
          message = 'Critical memory usage';
        } else if (memoryPercentage > 80) {
          status = 'degraded';
          message = 'High memory usage';
        }

        return {
          status,
          message,
          details: {
            memoryPercentage: Math.round(memoryPercentage),
            heapUsed: Math.round(usedMemory / 1024 / 1024), // MB
            heapTotal: Math.round(totalMemory / 1024 / 1024), // MB
            rss: Math.round(memoryUsage.rss / 1024 / 1024), // MB
            external: Math.round(memoryUsage.external / 1024 / 1024) // MB
          }
        };
      } catch (error) {
        return {
          status: 'unhealthy',
          message: `Memory health check failed: ${error.message}`,
          details: { error: error.message }
        };
      }
    });

    // Event loop lag health check
    this.registerHealthCheck('eventLoop', async () => {
      try {
        const start = process.hrtime.bigint();
        await new Promise(resolve => setImmediate(resolve));
        const lag = Number(process.hrtime.bigint() - start) / 1000000; // Convert to milliseconds

        let status = 'healthy';
        let message = 'Event loop lag normal';

        if (lag > 100) {
          status = 'unhealthy';
          message = 'Critical event loop lag';
        } else if (lag > 50) {
          status = 'degraded';
          message = 'High event loop lag';
        }

        return {
          status,
          message,
          details: { lagMs: Math.round(lag) }
        };
      } catch (error) {
        return {
          status: 'unhealthy',
          message: `Event loop health check failed: ${error.message}`,
          details: { error: error.message }
        };
      }
    });

    // Data ingestion health check
    this.registerHealthCheck('dataIngestion', async () => {
      try {
        const DataIngestionManager = require('../dataIngestion/DataIngestionManager');
        
        if (!DataIngestionManager || !DataIngestionManager.isInitialized) {
          return {
            status: 'degraded',
            message: 'Data ingestion not initialized'
          };
        }

        const metrics = DataIngestionManager.getMetrics();
        const errorRate = metrics.totalIngestedRecords > 0 ? 
          (metrics.failedIngestions / metrics.totalIngestedRecords) * 100 : 0;

        let status = 'healthy';
        let message = 'Data ingestion operating normally';

        if (errorRate > 50) {
          status = 'unhealthy';
          message = 'High data ingestion error rate';
        } else if (errorRate > 25) {
          status = 'degraded';
          message = 'Elevated data ingestion error rate';
        }

        return {
          status,
          message,
          details: {
            errorRate: Math.round(errorRate),
            totalRecords: metrics.totalIngestedRecords,
            failedIngestions: metrics.failedIngestions,
            activeDataSources: metrics.activeDataSources
          }
        };
      } catch (error) {
        return {
          status: 'degraded',
          message: 'Data ingestion health check unavailable',
          details: { error: error.message }
        };
      }
    });

    // Queue health check
    this.registerHealthCheck('queues', async () => {
      try {
        const QueueManager = require('../queue/QueueManager');
        
        if (!QueueManager) {
          return {
            status: 'degraded',
            message: 'Queue manager not available'
          };
        }

        const queueStats = await QueueManager.getStatistics();
        let status = 'healthy';
        let message = 'All queues operating normally';
        const issues = [];

        for (const [queueName, stats] of Object.entries(queueStats.queues || {})) {
          const failureRate = stats.total > 0 ? (stats.failed / stats.total) * 100 : 0;
          
          if (failureRate > 50) {
            status = 'unhealthy';
            issues.push(`${queueName}: high failure rate (${Math.round(failureRate)}%)`);
          } else if (stats.waiting > 1000) {
            status = status === 'healthy' ? 'degraded' : status;
            issues.push(`${queueName}: high queue depth (${stats.waiting})`);
          }
        }

        if (issues.length > 0) {
          message = `Queue issues detected: ${issues.join(', ')}`;
        }

        return {
          status,
          message,
          details: queueStats
        };
      } catch (error) {
        return {
          status: 'degraded',
          message: 'Queue health check unavailable',
          details: { error: error.message }
        };
      }
    });

    // File system health check
    this.registerHealthCheck('filesystem', async () => {
      try {
        const fs = require('fs').promises;
        const path = require('path');
        const os = require('os');

        // Check disk space
        const stats = await fs.stat(process.cwd());
        const tmpDir = os.tmpdir();
        
        // Simple write test
        const testFile = path.join(tmpDir, `health-check-${Date.now()}.tmp`);
        await fs.writeFile(testFile, 'health check test');
        await fs.unlink(testFile);

        return {
          status: 'healthy',
          message: 'File system accessible',
          details: {
            cwd: process.cwd(),
            tmpDir,
            writeTest: 'passed'
          }
        };
      } catch (error) {
        return {
          status: 'unhealthy',
          message: `File system health check failed: ${error.message}`,
          details: { error: error.message }
        };
      }
    });

    // WebSocket health check
    this.registerHealthCheck('websocket', async () => {
      try {
        const RealtimeService = require('../realtime/RealtimeService');
        
        if (!RealtimeService || !RealtimeService.isInitialized) {
          return {
            status: 'degraded',
            message: 'WebSocket service not initialized'
          };
        }

        const stats = RealtimeService.getConnectionStats();
        
        return {
          status: 'healthy',
          message: 'WebSocket service operational',
          details: {
            activeConnections: stats.activeConnections,
            totalConnections: stats.totalConnections,
            messagesSent: stats.messagesSent
          }
        };
      } catch (error) {
        return {
          status: 'degraded',
          message: 'WebSocket health check unavailable',
          details: { error: error.message }
        };
      }
    });

    logger.debug(`Registered ${this.healthChecks.size} default health checks`);
  }

  /**
   * Register a custom health check
   */
  registerHealthCheck(name, checkFunction, options = {}) {
    this.healthChecks.set(name, {
      name,
      checkFunction,
      timeout: options.timeout || 5000,
      critical: options.critical !== false,
      enabled: options.enabled !== false
    });

    logger.debug(`Registered health check: ${name}`);
  }

  /**
   * Perform all health checks
   */
  async performAllChecks() {
    const results = {};
    const checkPromises = [];

    for (const [name, config] of this.healthChecks) {
      if (!config.enabled) {
        continue;
      }

      const checkPromise = this.performSingleCheck(name, config)
        .then(result => {
          results[name] = result;
          this.recordHealthResult(name, result);
        })
        .catch(error => {
          const errorResult = {
            status: 'unhealthy',
            message: `Health check failed: ${error.message}`,
            timestamp: new Date(),
            error: error.message
          };
          results[name] = errorResult;
          this.recordHealthResult(name, errorResult);
        });

      checkPromises.push(checkPromise);
    }

    await Promise.all(checkPromises);
    return results;
  }

  /**
   * Perform a single health check with timeout
   */
  async performSingleCheck(name, config) {
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => reject(new Error(`Health check timeout: ${name}`)), config.timeout);
    });

    const checkPromise = config.checkFunction();

    try {
      const result = await Promise.race([checkPromise, timeoutPromise]);
      return {
        ...result,
        timestamp: new Date(),
        checkName: name
      };
    } catch (error) {
      throw error;
    }
  }

  /**
   * Perform specific health check
   */
  async performHealthCheck(name) {
    const config = this.healthChecks.get(name);
    if (!config) {
      throw new Error(`Health check not found: ${name}`);
    }

    if (!config.enabled) {
      return {
        status: 'disabled',
        message: `Health check ${name} is disabled`,
        timestamp: new Date()
      };
    }

    try {
      const result = await this.performSingleCheck(name, config);
      this.recordHealthResult(name, result);
      return result;
    } catch (error) {
      const errorResult = {
        status: 'unhealthy',
        message: `Health check failed: ${error.message}`,
        timestamp: new Date(),
        error: error.message
      };
      this.recordHealthResult(name, errorResult);
      return errorResult;
    }
  }

  /**
   * Record health check result for history tracking
   */
  recordHealthResult(name, result) {
    this.lastResults.set(name, result);

    // Maintain health history (last 100 results per check)
    if (!this.healthHistory.has(name)) {
      this.healthHistory.set(name, []);
    }

    const history = this.healthHistory.get(name);
    history.push(result);

    if (history.length > 100) {
      history.shift();
    }
  }

  /**
   * Get health check history
   */
  getHealthHistory(name, limit = 50) {
    const history = this.healthHistory.get(name) || [];
    return history.slice(-limit);
  }

  /**
   * Get last results for all health checks
   */
  getLastResults() {
    const results = {};
    for (const [name, result] of this.lastResults) {
      results[name] = result;
    }
    return results;
  }

  /**
   * Get health check statistics
   */
  getHealthStatistics() {
    const stats = {
      totalChecks: this.healthChecks.size,
      enabledChecks: 0,
      lastResults: {},
      overallStatus: 'healthy'
    };

    let unhealthyCount = 0;
    let degradedCount = 0;

    for (const [name, config] of this.healthChecks) {
      if (config.enabled) {
        stats.enabledChecks++;
      }

      const lastResult = this.lastResults.get(name);
      if (lastResult) {
        stats.lastResults[name] = lastResult.status;
        
        if (lastResult.status === 'unhealthy') {
          unhealthyCount++;
        } else if (lastResult.status === 'degraded') {
          degradedCount++;
        }
      }
    }

    // Determine overall status
    if (unhealthyCount > 0) {
      stats.overallStatus = 'unhealthy';
    } else if (degradedCount > 0) {
      stats.overallStatus = 'degraded';
    }

    stats.unhealthyCount = unhealthyCount;
    stats.degradedCount = degradedCount;

    return stats;
  }

  /**
   * Enable/disable health check
   */
  setHealthCheckEnabled(name, enabled) {
    const config = this.healthChecks.get(name);
    if (config) {
      config.enabled = enabled;
      logger.info(`Health check ${name} ${enabled ? 'enabled' : 'disabled'}`);
    }
  }

  /**
   * Remove health check
   */
  removeHealthCheck(name) {
    this.healthChecks.delete(name);
    this.lastResults.delete(name);
    this.healthHistory.delete(name);
    logger.info(`Removed health check: ${name}`);
  }

  /**
   * Get health check configuration
   */
  getHealthCheckConfig(name) {
    const config = this.healthChecks.get(name);
    if (!config) {
      return null;
    }

    return {
      name: config.name,
      timeout: config.timeout,
      critical: config.critical,
      enabled: config.enabled
    };
  }

  /**
   * List all registered health checks
   */
  listHealthChecks() {
    const checks = [];
    for (const [name, config] of this.healthChecks) {
      checks.push({
        name,
        enabled: config.enabled,
        critical: config.critical,
        timeout: config.timeout,
        lastResult: this.lastResults.get(name)?.status || 'unknown'
      });
    }
    return checks;
  }

  /**
   * Shutdown health check service
   */
  async shutdown() {
    this.healthChecks.clear();
    this.lastResults.clear();
    this.healthHistory.clear();
    this.isInitialized = false;
    logger.info('Health Check Service shutdown complete');
  }
}

module.exports = HealthCheckService;