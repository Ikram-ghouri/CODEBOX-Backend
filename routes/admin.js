const express = require('express');
const { performanceMonitor } = require('../services/PerformanceMonitoringService');
const { cacheService } = require('../services/CacheService');
const { dbOptimizationService } = require('../services/DatabaseOptimizationService');
const { advancedSearchService } = require('../services/AdvancedSearchService');
const { authenticate, requireRole } = require('../middleware/authSecurity');
const { logger } = require('../middleware/logger');

const router = express.Router();

/**
 * @route GET /api/admin/performance/dashboard
 * @desc Get comprehensive performance dashboard data
 * @access Admin only
 */
router.get('/dashboard', authenticate, requireRole(['admin']), async (req, res) => {
  try {
    const dashboardData = await performanceMonitor.getDashboardData();
    
    res.json({
      success: true,
      data: dashboardData
    });
  } catch (error) {
    logger.error('Failed to get performance dashboard:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve performance data'
    });
  }
});

/**
 * @route GET /api/admin/performance/metrics
 * @desc Get detailed performance metrics
 * @access Admin only
 */
router.get('/metrics', authenticate, requireRole(['admin']), async (req, res) => {
  try {
    const { timeframe = '1h' } = req.query;
    const report = await performanceMonitor.generatePerformanceReport();
    
    res.json({
      success: true,
      data: {
        report,
        timeframe,
        generatedAt: Date.now()
      }
    });
  } catch (error) {
    logger.error('Failed to get performance metrics:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve metrics'
    });
  }
});

/**
 * @route GET /api/admin/performance/alerts
 * @desc Get recent performance alerts
 * @access Admin only
 */
router.get('/alerts', authenticate, requireRole(['admin']), async (req, res) => {
  try {
    const { since } = req.query;
    const sinceTimestamp = since ? new Date(since).getTime() : Date.now() - (24 * 60 * 60 * 1000);
    
    const alerts = performanceMonitor.getRecentAlerts(sinceTimestamp);
    
    res.json({
      success: true,
      data: {
        alerts,
        count: alerts.length,
        since: sinceTimestamp
      }
    });
  } catch (error) {
    logger.error('Failed to get performance alerts:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve alerts'
    });
  }
});

/**
 * @route GET /api/admin/cache/stats
 * @desc Get cache performance statistics
 * @access Admin only
 */
router.get('/cache/stats', authenticate, requireRole(['admin']), async (req, res) => {
  try {
    const stats = await cacheService.getStats();
    
    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    logger.error('Failed to get cache stats:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve cache statistics'
    });
  }
});

/**
 * @route POST /api/admin/cache/clear
 * @desc Clear cache (with optional pattern)
 * @access Admin only
 */
router.post('/cache/clear', authenticate, requireRole(['admin']), async (req, res) => {
  try {
    const { pattern } = req.body;
    
    if (pattern) {
      await cacheService.delPattern(pattern);
      logger.info(`Cache cleared for pattern: ${pattern}`, { adminId: req.user?.userId || req.user?.id });
    } else {
      await cacheService.flush();
      logger.info('All cache cleared', { adminId: req.user?.userId || req.user?.id });
    }
    
    res.json({
      success: true,
      message: pattern ? `Cache cleared for pattern: ${pattern}` : 'All cache cleared'
    });
  } catch (error) {
    logger.error('Failed to clear cache:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to clear cache'
    });
  }
});

/**
 * @route GET /api/admin/database/metrics
 * @desc Get database performance metrics
 * @access Admin only
 */
router.get('/database/metrics', authenticate, requireRole(['admin']), async (req, res) => {
  try {
    const metrics = await dbOptimizationService.getDatabaseMetrics();
    
    res.json({
      success: true,
      data: metrics
    });
  } catch (error) {
    logger.error('Failed to get database metrics:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve database metrics'
    });
  }
});

/**
 * @route GET /api/admin/database/slow-queries
 * @desc Get slow query analysis
 * @access Admin only
 */
router.get('/database/slow-queries', authenticate, requireRole(['admin']), async (req, res) => {
  try {
    const { limit = 20 } = req.query;
    const limitValue = parseInt(limit, 10);
    const slowQueries = await dbOptimizationService.getSlowQueries(Number.isFinite(limitValue) && limitValue > 0 ? limitValue : 20);
    
    res.json({
      success: true,
      data: {
        queries: slowQueries,
        count: slowQueries.length,
        limit: Number.isFinite(limitValue) && limitValue > 0 ? limitValue : 20
      }
    });
  } catch (error) {
    logger.error('Failed to get slow queries:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve slow queries'
    });
  }
});

/**
 * @route POST /api/admin/database/optimize
 * @desc Trigger database optimization
 * @access Admin only
 */
router.post('/database/optimize', authenticate, requireRole(['admin']), async (req, res) => {
  try {
    const results = await dbOptimizationService.runOptimization();
    
    logger.info('Database optimization triggered', { 
  adminId: req.user?.userId || req.user?.id,
      results: results.summary 
    });
    
    res.json({
      success: true,
      data: results,
      message: 'Database optimization completed'
    });
  } catch (error) {
    logger.error('Failed to optimize database:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to optimize database'
    });
  }
});

/**
 * @route GET /api/admin/search/analytics
 * @desc Get search analytics and performance
 * @access Admin only
 */
router.get('/search/analytics', authenticate, requireRole(['admin']), async (req, res) => {
  try {
    const analytics = await advancedSearchService.getSearchAnalytics();
    
    res.json({
      success: true,
      data: analytics
    });
  } catch (error) {
    logger.error('Failed to get search analytics:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve search analytics'
    });
  }
});

/**
 * @route POST /api/admin/search/reindex
 * @desc Trigger search index rebuild
 * @access Admin only
 */
router.post('/search/reindex', authenticate, requireRole(['admin']), async (req, res) => {
  try {
    const { collections } = req.body;
    const results = await advancedSearchService.rebuildIndexes(collections);
    
    logger.info('Search reindex triggered', { 
  adminId: req.user?.userId || req.user?.id,
      collections: collections || 'all'
    });
    
    res.json({
      success: true,
      data: results,
      message: 'Search indexes rebuilt successfully'
    });
  } catch (error) {
    logger.error('Failed to rebuild search indexes:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to rebuild search indexes'
    });
  }
});

/**
 * @route GET /api/admin/system/health
 * @desc Get comprehensive system health check
 * @access Admin only
 */
router.get('/system/health', authenticate, requireRole(['admin']), async (req, res) => {
  try {
    const health = {
      timestamp: Date.now(),
      services: {}
    };

    // Check performance monitoring
    try {
      const perfData = await performanceMonitor.getDashboardData();
      health.services.performance = {
        status: 'healthy',
        health: perfData.health,
        lastCheck: Date.now()
      };
    } catch (error) {
      health.services.performance = {
        status: 'unhealthy',
        error: error.message,
        lastCheck: Date.now()
      };
    }

    // Check cache service
    try {
      const cacheStats = await cacheService.getStats();
      health.services.cache = {
        status: cacheStats.connected ? 'healthy' : 'degraded',
        type: cacheStats.type,
        memory: cacheStats.memory,
        lastCheck: Date.now()
      };
    } catch (error) {
      health.services.cache = {
        status: 'unhealthy',
        error: error.message,
        lastCheck: Date.now()
      };
    }

    // Check database
    try {
      const dbMetrics = await dbOptimizationService.getDatabaseMetrics();
      health.services.database = {
        status: 'healthy',
        connections: dbMetrics.connections,
        avgQueryTime: dbMetrics.performance?.avgQueryTime,
        lastCheck: Date.now()
      };
    } catch (error) {
      health.services.database = {
        status: 'unhealthy',
        error: error.message,
        lastCheck: Date.now()
      };
    }

    // Check search service
    try {
      const searchAnalytics = await advancedSearchService.getSearchAnalytics();
      health.services.search = {
        status: 'healthy',
        indexes: searchAnalytics.indexes?.length || 0,
        avgSearchTime: searchAnalytics.performance?.avgTime,
        lastCheck: Date.now()
      };
    } catch (error) {
      health.services.search = {
        status: 'unhealthy',
        error: error.message,
        lastCheck: Date.now()
      };
    }

    // Calculate overall health
    const statuses = Object.values(health.services).map(s => s.status);
    const healthyCount = statuses.filter(s => s === 'healthy').length;
    const totalCount = statuses.length;
    
    health.overall = {
      status: healthyCount === totalCount ? 'healthy' : 
              healthyCount > totalCount / 2 ? 'degraded' : 'unhealthy',
      score: (healthyCount / totalCount) * 100,
      healthyServices: healthyCount,
      totalServices: totalCount
    };

    res.json({
      success: true,
      data: health
    });
  } catch (error) {
    logger.error('Failed to get system health:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve system health'
    });
  }
});

/**
 * @route POST /api/admin/performance/thresholds
 * @desc Update performance monitoring thresholds
 * @access Admin only
 */
router.post('/performance/thresholds', authenticate, requireRole(['admin']), async (req, res) => {
  try {
    const { thresholds } = req.body;
    
    // Validate thresholds
    const validThresholds = {};
    const allowedKeys = ['responseTime', 'memoryUsage', 'cpuUsage', 'errorRate', 'diskUsage'];
    
    for (const [key, value] of Object.entries(thresholds)) {
      if (allowedKeys.includes(key) && typeof value === 'number') {
        validThresholds[key] = value;
      }
    }
    
    // Update thresholds
    Object.assign(performanceMonitor.thresholds, validThresholds);
    
    logger.info('Performance thresholds updated', { 
  adminId: req.user?.userId || req.user?.id,
      thresholds: validThresholds
    });
    
    res.json({
      success: true,
      data: {
        updated: validThresholds,
        current: performanceMonitor.thresholds
      },
      message: 'Thresholds updated successfully'
    });
  } catch (error) {
    logger.error('Failed to update thresholds:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update thresholds'
    });
  }
});

module.exports = router;