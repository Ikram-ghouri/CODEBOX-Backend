const express = require('express');
const VisualizationManager = require('../services/visualization/VisualizationManager');
const authMiddleware = require('../middleware/authMiddleware');
const logger = require('../utils/logger');

const router = express.Router();

/**
 * Visualization Routes
 * Provides endpoints for chart generation and data visualization
 */

/**
 * @route GET /api/visualization/status
 * @desc Get visualization service status
 * @access Private
 */
router.get('/status', authMiddleware, async (req, res) => {
  try {
    const status = await VisualizationManager.healthCheck();
    res.json({
      success: true,
      data: status
    });
  } catch (error) {
    logger.error('Failed to get visualization service status:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get service status',
      error: error.message
    });
  }
});

/**
 * @route GET /api/visualization/dashboard/:projectId
 * @desc Generate dashboard charts for a project
 * @access Private
 */
router.get('/dashboard/:projectId', authMiddleware, async (req, res) => {
  try {
    const { projectId } = req.params;
    const { format = 'json', width, height } = req.query;
    
    // Verify user has access to project
    const Project = require('../models/project');
    const project = await Project.findOne({
      _id: projectId,
      'members.user': req.user._id
    });
    
    if (!project) {
      return res.status(403).json({
        success: false,
        message: 'Access denied to project'
      });
    }

    const options = {};
    if (width) options.width = parseInt(width);
    if (height) options.height = parseInt(height);

    const charts = await VisualizationManager.generateDashboardCharts(projectId, options);
    
    if (format === 'json') {
      // Return chart metadata and base64 data
      const responseData = {};
      for (const [key, chart] of Object.entries(charts)) {
        responseData[key] = {
          type: chart.svg ? 'svg' : 'png',
          data: chart.svg || (chart.buffer ? chart.buffer.toString('base64') : null),
          timestamp: new Date()
        };
      }
      
      res.json({
        success: true,
        data: {
          projectId,
          charts: responseData,
          timestamp: new Date()
        }
      });
    } else {
      res.status(400).json({
        success: false,
        message: 'Only JSON format supported for dashboard endpoint'
      });
    }
  } catch (error) {
    logger.error('Failed to generate dashboard charts:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate dashboard charts',
      error: error.message
    });
  }
});

/**
 * @route GET /api/visualization/sprint/:sprintId
 * @desc Generate sprint-specific charts
 * @access Private
 */
router.get('/sprint/:sprintId', authMiddleware, async (req, res) => {
  try {
    const { sprintId } = req.params;
    const { format = 'json', width, height } = req.query;
    
    // Verify user has access to sprint
    const Sprint = require('../models/sprint');
    const sprint = await Sprint.findById(sprintId).populate('projectId');
    
    if (!sprint) {
      return res.status(404).json({
        success: false,
        message: 'Sprint not found'
      });
    }

    const Project = require('../models/project');
    const project = await Project.findOne({
      _id: sprint.projectId,
      'members.user': req.user._id
    });
    
    if (!project) {
      return res.status(403).json({
        success: false,
        message: 'Access denied to project'
      });
    }

    const options = {};
    if (width) options.width = parseInt(width);
    if (height) options.height = parseInt(height);

    const charts = await VisualizationManager.generateSprintCharts(
      sprintId, 
      sprint.projectId._id, 
      options
    );
    
    const responseData = {};
    for (const [key, chart] of Object.entries(charts)) {
      responseData[key] = {
        type: chart.svg ? 'svg' : 'png',
        data: chart.svg || (chart.buffer ? chart.buffer.toString('base64') : null),
        timestamp: new Date()
      };
    }
    
    res.json({
      success: true,
      data: {
        sprintId,
        projectId: sprint.projectId._id,
        charts: responseData,
        timestamp: new Date()
      }
    });
  } catch (error) {
    logger.error('Failed to generate sprint charts:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate sprint charts',
      error: error.message
    });
  }
});

/**
 * @route GET /api/visualization/team/:projectId
 * @desc Generate team analytics charts
 * @access Private
 */
router.get('/team/:projectId', authMiddleware, async (req, res) => {
  try {
    const { projectId } = req.params;
    const { format = 'json', width, height } = req.query;
    
    // Verify user has access to project
    const Project = require('../models/project');
    const project = await Project.findOne({
      _id: projectId,
      'members.user': req.user._id
    });
    
    if (!project) {
      return res.status(403).json({
        success: false,
        message: 'Access denied to project'
      });
    }

    const options = {};
    if (width) options.width = parseInt(width);
    if (height) options.height = parseInt(height);

    const charts = await VisualizationManager.generateTeamCharts(projectId, options);
    
    const responseData = {};
    for (const [key, chart] of Object.entries(charts)) {
      responseData[key] = {
        type: chart.svg ? 'svg' : 'png',
        data: chart.svg || (chart.buffer ? chart.buffer.toString('base64') : null),
        timestamp: new Date()
      };
    }
    
    res.json({
      success: true,
      data: {
        projectId,
        charts: responseData,
        timestamp: new Date()
      }
    });
  } catch (error) {
    logger.error('Failed to generate team charts:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate team charts',
      error: error.message
    });
  }
});

/**
 * @route GET /api/visualization/cumulative-flow/:projectId
 * @desc Generate cumulative flow diagram
 * @access Private
 */
router.get('/cumulative-flow/:projectId', authMiddleware, async (req, res) => {
  try {
    const { projectId } = req.params;
    const { format = 'json', width, height } = req.query;
    
    // Verify user has access to project
    const Project = require('../models/project');
    const project = await Project.findOne({
      _id: projectId,
      'members.user': req.user._id
    });
    
    if (!project) {
      return res.status(403).json({
        success: false,
        message: 'Access denied to project'
      });
    }

    const options = {};
    if (width) options.width = parseInt(width);
    if (height) options.height = parseInt(height);

    const charts = await VisualizationManager.generateCumulativeFlowDiagram(projectId, options);
    
    const responseData = {};
    for (const [key, chart] of Object.entries(charts)) {
      responseData[key] = {
        type: chart.svg ? 'svg' : 'png',
        data: chart.svg || (chart.buffer ? chart.buffer.toString('base64') : null),
        timestamp: new Date()
      };
    }
    
    res.json({
      success: true,
      data: {
        projectId,
        charts: responseData,
        timestamp: new Date()
      }
    });
  } catch (error) {
    logger.error('Failed to generate cumulative flow diagram:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate cumulative flow diagram',
      error: error.message
    });
  }
});

/**
 * @route GET /api/visualization/report-bundle/:projectId
 * @desc Generate comprehensive chart bundle for reports
 * @access Private
 */
router.get('/report-bundle/:projectId', authMiddleware, async (req, res) => {
  try {
    const { projectId } = req.params;
    const { includeAdvanced = 'true', width, height } = req.query;
    
    // Verify user has access to project
    const Project = require('../models/project');
    const project = await Project.findOne({
      _id: projectId,
      'members.user': req.user._id
    });
    
    if (!project) {
      return res.status(403).json({
        success: false,
        message: 'Access denied to project'
      });
    }

    const options = {};
    if (width) options.width = parseInt(width);
    if (height) options.height = parseInt(height);

    const bundle = await VisualizationManager.generateReportBundle(
      projectId, 
      includeAdvanced === 'true',
      options
    );
    
    // Convert all chart data to response format
    const responseData = {};
    
    for (const [category, charts] of Object.entries(bundle)) {
      responseData[category] = {};
      
      if (typeof charts === 'object' && charts !== null) {
        for (const [chartKey, chart] of Object.entries(charts)) {
          if (chart && (chart.svg || chart.buffer)) {
            responseData[category][chartKey] = {
              type: chart.svg ? 'svg' : 'png',
              data: chart.svg || (chart.buffer ? chart.buffer.toString('base64') : null),
              timestamp: new Date()
            };
          }
        }
      }
    }
    
    res.json({
      success: true,
      data: {
        projectId,
        bundle: responseData,
        timestamp: new Date()
      }
    });
  } catch (error) {
    logger.error('Failed to generate report bundle:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate report bundle',
      error: error.message
    });
  }
});

/**
 * @route POST /api/visualization/export
 * @desc Export specific chart to file
 * @access Private
 */
router.post('/export', authMiddleware, async (req, res) => {
  try {
    const { chartType, chartId, format = 'png', options = {} } = req.body;
    
    if (!chartType || !chartId) {
      return res.status(400).json({
        success: false,
        message: 'Chart type and ID are required'
      });
    }

    const exportResult = await VisualizationManager.exportChart(
      chartType,
      chartId,
      format,
      options
    );
    
    res.json({
      success: true,
      data: {
        filePath: exportResult.filePath,
        filename: exportResult.filename,
        format: format,
        timestamp: new Date()
      }
    });
  } catch (error) {
    logger.error('Failed to export chart:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to export chart',
      error: error.message
    });
  }
});

/**
 * @route DELETE /api/visualization/cache
 * @desc Clear all visualization cache (admin only)
 * @access Private
 */
router.delete('/cache', authMiddleware, async (req, res) => {
  try {
    // Only admins can clear all cache
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Admin access required to clear all cache'
      });
    }

    VisualizationManager.clearCache();
    
    res.json({
      success: true,
      message: 'All visualization cache cleared',
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Failed to clear visualization cache:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to clear cache',
      error: error.message
    });
  }
});

/**
 * @route DELETE /api/visualization/cache/:projectId
 * @desc Clear visualization cache for a specific project
 * @access Private
 */
router.delete('/cache/:projectId', authMiddleware, async (req, res) => {
  try {
    const { projectId } = req.params;

    // Verify access to the project
    const Project = require('../models/project');
    const project = await Project.findOne({
      _id: projectId,
      'members.user': req.user._id
    });

    if (!project) {
      return res.status(403).json({
        success: false,
        message: 'Access denied to project'
      });
    }

    VisualizationManager.clearCache(projectId);

    res.json({
      success: true,
      message: `Cache cleared for project ${projectId}`,
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Failed to clear visualization cache for project:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to clear cache',
      error: error.message
    });
  }
});

/**
 * @route GET /api/visualization/cache/stats
 * @desc Get cache statistics (admin only)
 * @access Private (Admin)
 */
router.get('/cache/stats', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Admin access required'
      });
    }

    const stats = VisualizationManager.getCacheStats();
    
    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    logger.error('Failed to get cache statistics:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get cache statistics',
      error: error.message
    });
  }
});

module.exports = router;