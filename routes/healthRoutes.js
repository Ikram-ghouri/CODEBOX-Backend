const express = require('express');
const router = express.Router();
const SystemInitializer = require('../services/SystemInitializer');
const QueueManager = require('../services/queue/QueueManager');
const logger = require('../utils/logger');

/**
 * System Health and Monitoring Routes
 * Provides endpoints for system health checks, metrics, and monitoring
 */

/**
 * @route   GET /api/health
 * @desc    Basic health check endpoint
 * @access  Public
 */
router.get('/', async (req, res) => {
  try {
    const health = await SystemInitializer.getSystemHealth();
    
    const statusCode = health.status === 'healthy' ? 200 : 
                      health.status === 'degraded' ? 206 : 503;
    
    res.status(statusCode).json({
      success: true,
      data: health
    });
  } catch (error) {
    logger.error('Health check failed:', error);
    res.status(500).json({
      success: false,
      message: 'Health check failed',
      error: error.message
    });
  }
});

/**
 * @route   GET /api/health/detailed
 * @desc    Detailed system health with component information
 * @access  Private (Admin only)
 */
router.get('/detailed', async (req, res) => {
  try {
    const health = await SystemInitializer.getSystemHealth();
    const stats = await SystemInitializer.getSystemStats();
    const components = SystemInitializer.listComponents();
    
    res.json({
      success: true,
      data: {
        health,
        stats,
        components,
        system: {
          nodeVersion: process.version,
          platform: process.platform,
          arch: process.arch,
          pid: process.pid,
          uptime: process.uptime(),
          memory: process.memoryUsage(),
          cpuUsage: process.cpuUsage()
        }
      }
    });
  } catch (error) {
    logger.error('Detailed health check failed:', error);
    res.status(500).json({
      success: false,
      message: 'Detailed health check failed',
      error: error.message
    });
  }
});

/**
 * @route   GET /api/health/queues
 * @desc    Queue system health and statistics
 * @access  Private (Admin only)
 */
router.get('/queues', async (req, res) => {
  try {
    const queueStats = await QueueManager.getAllQueueStats();
    const queueHealth = await QueueManager.healthCheck();
    
    res.json({
      success: true,
      data: {
        health: queueHealth,
        stats: queueStats,
        summary: {
          totalQueues: Object.keys(queueStats).length,
          totalJobs: Object.values(queueStats).reduce((sum, q) => sum + (q.total || 0), 0),
          activeJobs: Object.values(queueStats).reduce((sum, q) => sum + (q.active || 0), 0),
          failedJobs: Object.values(queueStats).reduce((sum, q) => sum + (q.failed || 0), 0)
        }
      }
    });
  } catch (error) {
    logger.error('Queue health check failed:', error);
    res.status(500).json({
      success: false,
      message: 'Queue health check failed',
      error: error.message
    });
  }
});

/**
 * @route   GET /api/health/components
 * @desc    Individual component health status
 * @access  Private (Admin only)
 */
router.get('/components', async (req, res) => {
  try {
    const components = SystemInitializer.listComponents();
    
    res.json({
      success: true,
      data: {
        components,
        summary: {
          total: components.length,
          initialized: components.filter(c => c.status === 'initialized').length,
          failed: components.filter(c => c.status === 'failed').length
        }
      }
    });
  } catch (error) {
    logger.error('Component health check failed:', error);
    res.status(500).json({
      success: false,
      message: 'Component health check failed',
      error: error.message
    });
  }
});

/**
 * @route   POST /api/health/components/:name/restart
 * @desc    Restart a specific component
 * @access  Private (Admin only)
 */
router.post('/components/:name/restart', async (req, res) => {
  try {
    const { name } = req.params;
    
    await SystemInitializer.restartComponent(name);
    
    res.json({
      success: true,
      message: `Component ${name} restarted successfully`,
      timestamp: new Date()
    });
  } catch (error) {
    logger.error(`Failed to restart component ${req.params.name}:`, error);
    res.status(500).json({
      success: false,
      message: `Failed to restart component ${req.params.name}`,
      error: error.message
    });
  }
});

/**
 * @route   GET /api/health/ready
 * @desc    Readiness probe for Kubernetes/Docker
 * @access  Public
 */
router.get('/ready', async (req, res) => {
  try {
    const isReady = SystemInitializer.isReady();
    
    if (isReady) {
      res.status(200).json({
        success: true,
        ready: true,
        message: 'System is ready'
      });
    } else {
      res.status(503).json({
        success: false,
        ready: false,
        message: 'System is not ready'
      });
    }
  } catch (error) {
    logger.error('Readiness check failed:', error);
    res.status(503).json({
      success: false,
      ready: false,
      message: 'Readiness check failed',
      error: error.message
    });
  }
});

/**
 * @route   GET /api/health/live
 * @desc    Liveness probe for Kubernetes/Docker
 * @access  Public
 */
router.get('/live', (req, res) => {
  // Simple liveness check - if we can respond, we're alive
  res.status(200).json({
    success: true,
    alive: true,
    timestamp: new Date(),
    uptime: process.uptime()
  });
});

/**
 * @route   GET /api/health/metrics
 * @desc    Prometheus-compatible metrics endpoint
 * @access  Public
 */
router.get('/metrics', async (req, res) => {
  try {
    const health = await SystemInitializer.getSystemHealth();
    const stats = await SystemInitializer.getSystemStats();
    
    // Generate Prometheus-compatible metrics
    let metrics = [];
    
    // System metrics
    metrics.push(`# HELP system_uptime_seconds System uptime in seconds`);
    metrics.push(`# TYPE system_uptime_seconds gauge`);
    metrics.push(`system_uptime_seconds ${process.uptime()}`);
    
    metrics.push(`# HELP system_memory_usage_bytes System memory usage in bytes`);
    metrics.push(`# TYPE system_memory_usage_bytes gauge`);
    const memory = process.memoryUsage();
    Object.entries(memory).forEach(([key, value]) => {
      metrics.push(`system_memory_usage_bytes{type="${key}"} ${value}`);
    });
    
    // Component health metrics
    metrics.push(`# HELP component_status Component status (1=healthy, 0=unhealthy)`);
    metrics.push(`# TYPE component_status gauge`);
    Object.entries(health.components).forEach(([name, status]) => {
      const value = (status.status === 'healthy' || status.status === 'initialized') ? 1 : 0;
      metrics.push(`component_status{component="${name}"} ${value}`);
    });
    
    // Queue metrics
    if (stats.queues) {
      Object.entries(stats.queues).forEach(([queueName, queueStats]) => {
        if (queueStats.waiting !== undefined) {
          metrics.push(`# HELP queue_jobs_waiting Number of waiting jobs in queue`);
          metrics.push(`# TYPE queue_jobs_waiting gauge`);
          metrics.push(`queue_jobs_waiting{queue="${queueName}"} ${queueStats.waiting}`);
          
          metrics.push(`# HELP queue_jobs_active Number of active jobs in queue`);
          metrics.push(`# TYPE queue_jobs_active gauge`);
          metrics.push(`queue_jobs_active{queue="${queueName}"} ${queueStats.active}`);
          
          metrics.push(`# HELP queue_jobs_failed Number of failed jobs in queue`);
          metrics.push(`# TYPE queue_jobs_failed gauge`);
          metrics.push(`queue_jobs_failed{queue="${queueName}"} ${queueStats.failed}`);
        }
      });
    }
    
    res.set('Content-Type', 'text/plain');
    res.send(metrics.join('\n'));
  } catch (error) {
    logger.error('Metrics generation failed:', error);
    res.status(500).send('# Error generating metrics');
  }
});

/**
 * @route   POST /api/health/shutdown
 * @desc    Graceful system shutdown (emergency use)
 * @access  Private (Admin only)
 */
router.post('/shutdown', async (req, res) => {
  try {
    logger.warn('Graceful shutdown initiated via API');
    
    res.json({
      success: true,
      message: 'Graceful shutdown initiated',
      timestamp: new Date()
    });
    
    // Perform shutdown after response is sent
    setTimeout(async () => {
      await SystemInitializer.shutdown();
      process.exit(0);
    }, 1000);
  } catch (error) {
    logger.error('Shutdown failed:', error);
    res.status(500).json({
      success: false,
      message: 'Shutdown failed',
      error: error.message
    });
  }
});

module.exports = router;