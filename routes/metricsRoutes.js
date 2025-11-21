const express = require('express');
const { param, query } = require('express-validator');
const authMiddleware = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const { checkOperationPermission } = require('../middleware/projectAccessControl');
const rateLimiter = require('../middleware/rateLimiter');
const metricsController = require('../controllers/metricsController');

const router = express.Router();

// Apply authentication to all routes
router.use(authMiddleware);

/**
 * Validation middleware
 */
const validateProjectParam = [
  param('projectId')
    .isMongoId()
    .withMessage('Invalid project ID')
];

const validateSprintParam = [
  param('sprintId')
    .isMongoId()
    .withMessage('Invalid sprint ID')
];

const validateTimeframeQuery = [
  query('timeframe')
    .optional()
    .isIn(['1month', '3months', '6months', '1year'])
    .withMessage('Invalid timeframe. Must be 1month, 3months, 6months, or 1year')
];

const validateSprintCountQuery = [
  query('sprintCount')
    .optional()
    .isInt({ min: 1, max: 50 })
    .withMessage('Sprint count must be between 1 and 50')
];

const validateExportQuery = [
  query('format')
    .optional()
    .isIn(['json', 'csv'])
    .withMessage('Export format must be json or csv'),
  ...validateTimeframeQuery
];

/**
 * @route GET /api/projects/:projectId/sprints/:sprintId/metrics
 * @desc Get comprehensive metrics for a specific sprint
 * @access Private
 */
router.get('/projects/:projectId/sprints/:sprintId/metrics',
  validateProjectParam,
  validateSprintParam,
  checkOperationPermission('MANAGE_PROJECT'),
  rateLimiter.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 100 }),
  metricsController.getSprintMetrics
);

/**
 * @route POST /api/projects/:projectId/sprints/:sprintId/metrics/generate
 * @desc Generate or update sprint metrics
 * @access Private (Scrum Master, Product Owner, Admin)
 */
router.post('/projects/:projectId/sprints/:sprintId/metrics/generate',
  validateProjectParam,
  validateSprintParam,
  checkOperationPermission('MANAGE_PROJECT'),
  requireRole(['scrum-master', 'product-owner', 'admin']),
  rateLimiter.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 10 }),
  metricsController.generateSprintMetrics
);

/**
 * @route GET /api/projects/:projectId/metrics/velocity-trends
 * @desc Get velocity trends for a project
 * @access Private
 */
router.get('/projects/:projectId/metrics/velocity-trends',
  validateProjectParam,
  validateSprintCountQuery,
  checkOperationPermission('MANAGE_PROJECT'),
  rateLimiter.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 100 }),
  metricsController.getVelocityTrends
);

/**
 * @route GET /api/projects/:projectId/sprints/:sprintId/metrics/burndown
 * @desc Get burndown chart data for a sprint
 * @access Private
 */
router.get('/projects/:projectId/sprints/:sprintId/metrics/burndown',
  validateProjectParam,
  validateSprintParam,
  checkOperationPermission('MANAGE_PROJECT'),
  rateLimiter.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 100 }),
  metricsController.getBurndownChart
);

/**
 * @route GET /api/projects/:projectId/metrics/cycle-time
 * @desc Get cycle time analytics for a project
 * @access Private
 */
router.get('/projects/:projectId/metrics/cycle-time',
  validateProjectParam,
  validateTimeframeQuery,
  checkOperationPermission('MANAGE_PROJECT'),
  rateLimiter.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 100 }),
  metricsController.getCycleTimeAnalytics
);

/**
 * @route GET /api/projects/:projectId/metrics/predictive
 * @desc Get predictive analytics for a project
 * @access Private
 */
router.get('/projects/:projectId/metrics/predictive',
  validateProjectParam,
  checkOperationPermission('MANAGE_PROJECT'),
  rateLimiter.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 50 }),
  metricsController.getPredictiveAnalytics
);

/**
 * @route GET /api/projects/:projectId/metrics/team-performance
 * @desc Get team performance analytics
 * @access Private
 */
router.get('/projects/:projectId/metrics/team-performance',
  validateProjectParam,
  validateTimeframeQuery,
  checkOperationPermission('MANAGE_PROJECT'),
  rateLimiter.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 100 }),
  metricsController.getTeamPerformanceAnalytics
);

/**
 * @route GET /api/projects/:projectId/metrics/export
 * @desc Export comprehensive metrics report
 * @access Private
 */
router.get('/projects/:projectId/metrics/export',
  validateProjectParam,
  validateExportQuery,
  checkOperationPermission('MANAGE_PROJECT'),
  rateLimiter.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 20 }),
  metricsController.exportMetricsReport
);

module.exports = router;
