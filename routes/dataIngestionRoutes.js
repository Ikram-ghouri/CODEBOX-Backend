const express = require('express');
const router = express.Router();
const DataIngestionManager = require('../services/dataIngestion/DataIngestionManager');
const authMiddleware = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const logger = require('../utils/logger');

// Initialize data ingestion manager (singleton)
let dataIngestionManager = null;

const getDataIngestionManager = async () => {
  if (!dataIngestionManager) {
    dataIngestionManager = new DataIngestionManager();
    await dataIngestionManager.initialize();
  }
  return dataIngestionManager;
};

/**
 * Get data ingestion status and metrics
 */
router.get('/status', authMiddleware, async (req, res) => {
  try {
    const manager = await getDataIngestionManager();
    const metrics = manager.getMetrics();
    
    res.json({
      success: true,
      data: {
        isInitialized: manager.isInitialized,
        metrics,
        timestamp: new Date()
      }
    });
  } catch (error) {
    logger.error('Failed to get data ingestion status:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * Get list of registered data sources
 */
router.get('/data-sources', authMiddleware, async (req, res) => {
  try {
    const manager = await getDataIngestionManager();
    const dataSources = manager.dataSourceRegistry.getAll();
    
    const sanitizedSources = dataSources.map(source => ({
      id: source.id,
      name: source.name,
      type: source.type,
      enabled: source.enabled,
      status: source.status,
      lastFetch: source.lastFetch,
      metrics: source.metrics,
      config: source.getConfig() // Returns sanitized config without secrets
    }));

    res.json({
      success: true,
      data: sanitizedSources
    });
  } catch (error) {
    logger.error('Failed to get data sources:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * Register a new data source
 */
router.post('/data-sources', authMiddleware, requireRole(['admin']), async (req, res) => {
  try {
    const manager = await getDataIngestionManager();
    const config = req.body;
    
    // Validate required fields
    if (!config.id || !config.name || !config.type || !config.config) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: id, name, type, config'
      });
    }

    const dataSource = await manager.registerDataSource(config);
    
    res.status(201).json({
      success: true,
      data: {
        id: dataSource.id,
        name: dataSource.name,
        type: dataSource.type,
        status: dataSource.status
      },
      message: `Data source ${config.name} registered successfully`
    });
  } catch (error) {
    logger.error('Failed to register data source:', error);
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * Get specific data source details
 */
router.get('/data-sources/:id', authMiddleware, async (req, res) => {
  try {
    const manager = await getDataIngestionManager();
    const dataSource = manager.dataSourceRegistry.get(req.params.id);
    
    if (!dataSource) {
      return res.status(404).json({
        success: false,
        error: `Data source ${req.params.id} not found`
      });
    }

    const healthStatus = await dataSource.getHealthStatus();
    
    res.json({
      success: true,
      data: {
        id: dataSource.id,
        name: dataSource.name,
        type: dataSource.type,
        enabled: dataSource.enabled,
        status: dataSource.status,
        lastFetch: dataSource.lastFetch,
        metrics: dataSource.metrics,
        health: healthStatus,
        config: dataSource.getConfig()
      }
    });
  } catch (error) {
    logger.error(`Failed to get data source ${req.params.id}:`, error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * Test connection to a data source
 */
router.post('/data-sources/:id/test', authMiddleware, async (req, res) => {
  try {
    const manager = await getDataIngestionManager();
    const connectionTest = await manager.dataSourceRegistry.testConnection(req.params.id);
    
    res.json({
      success: true,
      data: connectionTest
    });
  } catch (error) {
    logger.error(`Failed to test connection for ${req.params.id}:`, error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * Start ingestion for a data source
 */
router.post('/data-sources/:id/start', authMiddleware, requireRole(['admin']), async (req, res) => {
  try {
    const manager = await getDataIngestionManager();
    const options = req.body || {};
    
    const job = await manager.startIngestion(req.params.id, options);
    
    res.json({
      success: true,
      data: {
        dataSourceId: req.params.id,
        jobStatus: 'started',
        options
      },
      message: `Ingestion started for data source ${req.params.id}`
    });
  } catch (error) {
    logger.error(`Failed to start ingestion for ${req.params.id}:`, error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * Stop ingestion for a data source
 */
router.post('/data-sources/:id/stop', authMiddleware, requireRole(['admin']), async (req, res) => {
  try {
    const manager = await getDataIngestionManager();
    await manager.stopIngestion(req.params.id);
    
    res.json({
      success: true,
      data: {
        dataSourceId: req.params.id,
        jobStatus: 'stopped'
      },
      message: `Ingestion stopped for data source ${req.params.id}`
    });
  } catch (error) {
    logger.error(`Failed to stop ingestion for ${req.params.id}:`, error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * Get ingestion queue statistics
 */
router.get('/queue/stats', authMiddleware, async (req, res) => {
  try {
    const manager = await getDataIngestionManager();
    const stats = await manager.ingestionQueue.getStatistics();
    
    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    logger.error('Failed to get queue statistics:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * Get ingestion queue health
 */
router.get('/queue/health', authMiddleware, async (req, res) => {
  try {
    const manager = await getDataIngestionManager();
    const health = await manager.ingestionQueue.getHealthStatus();
    
    res.json({
      success: true,
      data: health
    });
  } catch (error) {
    logger.error('Failed to get queue health:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * Get rate limiting status
 */
router.get('/rate-limits', authMiddleware, async (req, res) => {
  try {
    const manager = await getDataIngestionManager();
    const rateLimitStatus = manager.rateLimiter.getAllStatus();
    
    res.json({
      success: true,
      data: rateLimitStatus
    });
  } catch (error) {
    logger.error('Failed to get rate limit status:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * Get error statistics
 */
router.get('/errors', authMiddleware, async (req, res) => {
  try {
    const manager = await getDataIngestionManager();
    const errorStats = manager.errorHandler.getErrorStatistics();
    
    res.json({
      success: true,
      data: errorStats
    });
  } catch (error) {
    logger.error('Failed to get error statistics:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * Get errors for a specific data source
 */
router.get('/errors/data-source/:id', authMiddleware, async (req, res) => {
  try {
    const manager = await getDataIngestionManager();
    const limit = parseInt(req.query.limit) || 50;
    const errors = manager.errorHandler.getDataSourceErrors(req.params.id, limit);
    
    res.json({
      success: true,
      data: {
        dataSourceId: req.params.id,
        errors,
        count: errors.length
      }
    });
  } catch (error) {
    logger.error(`Failed to get errors for data source ${req.params.id}:`, error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * Get validation statistics
 */
router.get('/validation/stats', authMiddleware, async (req, res) => {
  try {
    const manager = await getDataIngestionManager();
    const validationStats = manager.dataValidator.getStatistics();
    
    res.json({
      success: true,
      data: validationStats
    });
  } catch (error) {
    logger.error('Failed to get validation statistics:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * Get transformation statistics
 */
router.get('/transformation/stats', authMiddleware, async (req, res) => {
  try {
    const manager = await getDataIngestionManager();
    const transformationStats = manager.dataTransformer.getStatistics();
    
    res.json({
      success: true,
      data: transformationStats
    });
  } catch (error) {
    logger.error('Failed to get transformation statistics:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * Trigger manual data fetch for a data source
 */
router.post('/data-sources/:id/fetch', authMiddleware, requireRole(['admin']), async (req, res) => {
  try {
    const manager = await getDataIngestionManager();
    const dataSource = manager.dataSourceRegistry.get(req.params.id);
    
    if (!dataSource) {
      return res.status(404).json({
        success: false,
        error: `Data source ${req.params.id} not found`
      });
    }

    // Trigger manual fetch
    const data = await dataSource.fetchData();
    
    // Process the data through the pipeline
    await manager.processIngestedData(req.params.id, data);
    
    res.json({
      success: true,
      data: {
        dataSourceId: req.params.id,
        recordCount: Array.isArray(data) ? data.length : 1,
        timestamp: new Date()
      },
      message: `Manual fetch completed for ${req.params.id}`
    });
  } catch (error) {
    logger.error(`Failed to manually fetch data for ${req.params.id}:`, error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * Clear caches (validation, transformation)
 */
router.post('/cache/clear', authMiddleware, requireRole(['admin']), async (req, res) => {
  try {
    const manager = await getDataIngestionManager();
    const { type } = req.body;
    
    if (!type || type === 'validation') {
      manager.dataValidator.clearCache();
    }
    
    if (!type || type === 'transformation') {
      manager.dataTransformer.clearCache();
    }
    
    res.json({
      success: true,
      message: `Cache cleared: ${type || 'all'}`
    });
  } catch (error) {
    logger.error('Failed to clear cache:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * Get comprehensive system health
 */
router.get('/health', authMiddleware, async (req, res) => {
  try {
    const manager = await getDataIngestionManager();
    
    const [systemHealth, queueHealth, dataSourceHealth] = await Promise.all([
      manager.performHealthCheck(),
      manager.ingestionQueue.getHealthStatus(),
      manager.dataSourceRegistry.getHealthStatus()
    ]);

    const overallHealth = {
      status: 'healthy',
      timestamp: new Date(),
      components: {
        system: systemHealth,
        queue: queueHealth,
        dataSources: dataSourceHealth
      }
    };

    // Determine overall status
    if (systemHealth.status === 'unhealthy' || 
        queueHealth.status === 'unhealthy' ||
        dataSourceHealth.some(ds => ds.status === 'unhealthy')) {
      overallHealth.status = 'unhealthy';
    } else if (systemHealth.status === 'degraded' || 
               queueHealth.status === 'degraded' ||
               dataSourceHealth.some(ds => ds.status === 'degraded')) {
      overallHealth.status = 'degraded';
    }

    res.json({
      success: true,
      data: overallHealth
    });
  } catch (error) {
    logger.error('Failed to get system health:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      health: {
        status: 'unhealthy',
        timestamp: new Date(),
        error: 'Health check failed'
      }
    });
  }
});

module.exports = router;