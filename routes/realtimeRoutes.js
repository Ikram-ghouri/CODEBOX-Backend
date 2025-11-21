const express = require('express');
const RealTimeMetricsService = require('../services/realtime/RealTimeMetricsService');
const authMiddleware = require('../middleware/authMiddleware');
const logger = require('../utils/logger');

const router = express.Router();

/**
 * Real-time Metrics Routes
 * Provides REST endpoints for real-time dashboard functionality
 */

/**
 * @route GET /api/realtime/status
 * @desc Get real-time service status
 * @access Private
 */
router.get('/status', authMiddleware, async (req, res) => {
  try {
    const status = await RealTimeMetricsService.healthCheck();
    res.json({
      success: true,
      data: status
    });
  } catch (error) {
    logger.error('Failed to get real-time service status:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get service status',
      error: error.message
    });
  }
});

/**
 * @route GET /api/realtime/metrics/project/:projectId
 * @desc Get current project metrics
 * @access Private
 */
router.get('/metrics/project/:projectId', authMiddleware, async (req, res) => {
  try {
    const { projectId } = req.params;
    const { metrics } = req.query;
    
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

    const metricsArray = metrics ? metrics.split(',') : ['burndown', 'velocity', 'tasks'];
    const data = await RealTimeMetricsService.getProjectMetrics(projectId, metricsArray);
    
    res.json({
      success: true,
      data: {
        projectId,
        metrics: data,
        timestamp: new Date()
      }
    });
  } catch (error) {
    logger.error('Failed to get project metrics:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get project metrics',
      error: error.message
    });
  }
});

/**
 * @route GET /api/realtime/metrics/sprint/:sprintId
 * @desc Get current sprint metrics
 * @access Private
 */
router.get('/metrics/sprint/:sprintId', authMiddleware, async (req, res) => {
  try {
    const { sprintId } = req.params;
    const { metrics } = req.query;
    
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

    const metricsArray = metrics ? metrics.split(',') : ['burndown', 'progress', 'velocity'];
    const data = await RealTimeMetricsService.getSprintMetrics(sprintId, metricsArray);
    
    res.json({
      success: true,
      data: {
        sprintId,
        metrics: data,
        timestamp: new Date()
      }
    });
  } catch (error) {
    logger.error('Failed to get sprint metrics:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get sprint metrics',
      error: error.message
    });
  }
});

/**
 * @route GET /api/realtime/metrics/team/:projectId
 * @desc Get current team metrics
 * @access Private
 */
router.get('/metrics/team/:projectId', authMiddleware, async (req, res) => {
  try {
    const { projectId } = req.params;
    const { metrics } = req.query;
    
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

    const metricsArray = metrics ? metrics.split(',') : ['performance', 'utilization', 'productivity'];
    const data = await RealTimeMetricsService.getTeamMetrics(projectId, metricsArray);
    
    res.json({
      success: true,
      data: {
        projectId,
        metrics: data,
        timestamp: new Date()
      }
    });
  } catch (error) {
    logger.error('Failed to get team metrics:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get team metrics',
      error: error.message
    });
  }
});

/**
 * @route GET /api/realtime/metrics/dashboard
 * @desc Get dashboard overview metrics
 * @access Private
 */
router.get('/metrics/dashboard', authMiddleware, async (req, res) => {
  try {
    const { projectIds, metrics } = req.query;
    
    // Get user's accessible projects
    const Project = require('../models/project');
    const accessibleProjects = await Project.find({
      'members.user': req.user._id
    }).select('_id');
    
    const accessibleProjectIds = accessibleProjects.map(p => p._id.toString());
    
    // Filter requested project IDs to only accessible ones
    let requestedProjectIds = [];
    if (projectIds) {
      const requestedIds = projectIds.split(',');
      requestedProjectIds = requestedIds.filter(id => accessibleProjectIds.includes(id));
    } else {
      requestedProjectIds = accessibleProjectIds;
    }

    const metricsArray = metrics ? metrics.split(',') : ['overview', 'alerts', 'summary'];
    const data = await RealTimeMetricsService.getDashboardMetrics(requestedProjectIds, metricsArray);
    
    res.json({
      success: true,
      data: {
        metrics: data,
        timestamp: new Date()
      }
    });
  } catch (error) {
    logger.error('Failed to get dashboard metrics:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get dashboard metrics',
      error: error.message
    });
  }
});

/**
 * @route GET /api/realtime/connections
 * @desc Get real-time connection statistics (admin only)
 * @access Private (Admin)
 */
router.get('/connections', authMiddleware, async (req, res) => {
  try {
    // Check if user is admin
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Admin access required'
      });
    }

    const stats = {
      connectedClients: RealTimeMetricsService.getConnectedClientsCount(),
      activeSubscriptions: RealTimeMetricsService.getActiveSubscriptionsCount(),
      timestamp: new Date()
    };
    
    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    logger.error('Failed to get connection statistics:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get connection statistics',
      error: error.message
    });
  }
});

/**
 * @route POST /api/realtime/broadcast
 * @desc Broadcast custom message to connected clients (admin only)
 * @access Private (Admin)
 */
router.post('/broadcast', authMiddleware, async (req, res) => {
  try {
    // Check if user is admin
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Admin access required'
      });
    }

    const { event, data, projectId, sprintId } = req.body;
    
    if (!event) {
      return res.status(400).json({
        success: false,
        message: 'Event name is required'
      });
    }

    // Broadcast to all connected clients or specific project/sprint
    if (projectId) {
      await RealTimeMetricsService.broadcastProjectUpdate(projectId);
    } else if (sprintId) {
      await RealTimeMetricsService.broadcastSprintUpdate(sprintId);
    } else {
      // Broadcast custom event to all clients
      if (RealTimeMetricsService.io) {
        RealTimeMetricsService.io.emit(event, {
          ...data,
          timestamp: new Date(),
          source: 'admin'
        });
      }
    }
    
    res.json({
      success: true,
      message: 'Broadcast sent successfully'
    });
  } catch (error) {
    logger.error('Failed to broadcast message:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to broadcast message',
      error: error.message
    });
  }
});

/**
 * @route GET /api/realtime/available-metrics
 * @desc Get list of available metrics
 * @access Private
 */
router.get('/available-metrics', authMiddleware, async (req, res) => {
  try {
    const availableMetrics = RealTimeMetricsService.getAvailableMetrics();
    
    res.json({
      success: true,
      data: availableMetrics
    });
  } catch (error) {
    logger.error('Failed to get available metrics:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get available metrics',
      error: error.message
    });
  }
});

/**
 * @route POST /api/realtime/trigger-update
 * @desc Manually trigger metrics update for a project or sprint
 * @access Private
 */
router.post('/trigger-update', authMiddleware, async (req, res) => {
  try {
    const { type, id } = req.body;
    
    if (!type || !id) {
      return res.status(400).json({
        success: false,
        message: 'Type and ID are required'
      });
    }

    // Verify user has access
    if (type === 'project') {
      const Project = require('../models/project');
      const project = await Project.findOne({
        _id: id,
        'members.user': req.user._id
      });
      
      if (!project) {
        return res.status(403).json({
          success: false,
          message: 'Access denied to project'
        });
      }

      await RealTimeMetricsService.broadcastProjectUpdate(id);
    } else if (type === 'sprint') {
      const Sprint = require('../models/sprint');
      const sprint = await Sprint.findById(id).populate('projectId');
      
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

      await RealTimeMetricsService.broadcastSprintUpdate(id);
    } else {
      return res.status(400).json({
        success: false,
        message: 'Invalid type. Must be "project" or "sprint"'
      });
    }
    
    res.json({
      success: true,
      message: 'Update triggered successfully'
    });
  } catch (error) {
    logger.error('Failed to trigger update:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to trigger update',
      error: error.message
    });
  }
});

module.exports = router;