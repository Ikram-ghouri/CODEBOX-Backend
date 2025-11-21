const express = require('express');
const router = express.Router();
const analyticsController = require('../controllers/analyticsController');
const authMiddleware = require('../middleware/authMiddleware');
const { requireTeamManager } = require('../middleware/roleMiddleware');
// const { validateRequest } = require('../middleware/validation'); // Function not found
const { body, param, query } = require('express-validator');

/**
 * Analytics Routes
 * All routes require authentication and Team Manager role or higher
 * Provides comprehensive analytics and reporting capabilities
 */

// ==================== VALIDATION RULES ====================

/**
 * Validation rules for project ID parameter
 */
const validateProjectId = [
  param('projectId')
    .isMongoId()
    .withMessage('Invalid project ID format'),
];

/**
 * Validation rules for date range query parameters
 */
const validateDateRange = [
  query('startDate')
    .optional()
    .isISO8601()
    .withMessage('Start date must be in ISO 8601 format (YYYY-MM-DD)'),
  query('endDate')
    .optional()
    .isISO8601()
    .withMessage('End date must be in ISO 8601 format (YYYY-MM-DD)'),
];

/**
 * Validation rules for team performance query parameters
 */
const validateTeamPerformanceQuery = [
  ...validateDateRange,
  query('sortBy')
    .optional()
    .isIn(['completedStoryPoints', 'completionRate', 'efficiency', 'totalTasks'])
    .withMessage('Sort by must be one of: completedStoryPoints, completionRate, efficiency, totalTasks'),
];

/**
 * Validation rules for dashboard query parameters
 */
const validateDashboardQuery = [
  query('includeArchived')
    .optional()
    .isBoolean()
    .withMessage('includeArchived must be a boolean value'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),
];

// ==================== ANALYTICS ROUTES ====================

/**
 * @route   GET /api/analytics/projects/:projectId
 * @desc    Get comprehensive analytics for a specific project
 * @access  Private - Team Manager+
 * @query   startDate (optional) - Filter start date (ISO 8601)
 * @query   endDate (optional) - Filter end date (ISO 8601)
 * @returns {Object} Project analytics including task stats, team performance, velocity data
 */
router.get(
  '/projects/:projectId',
  authMiddleware.authMiddleware,
  requireTeamManager,
  validateProjectId,
  validateDateRange,
  // validateRequest, // Function not found
  analyticsController.getProjectAnalytics
);

/**
 * @route   GET /api/analytics/team-performance
 * @desc    Get team performance metrics across all projects
 * @access  Private - Team Manager+
 * @query   startDate (optional) - Filter start date (ISO 8601)
 * @query   endDate (optional) - Filter end date (ISO 8601)
 * @query   sortBy (optional) - Sort field (completedStoryPoints, completionRate, efficiency, totalTasks)
 * @returns {Object} Team performance statistics and workload distribution
 */
router.get(
  '/team-performance',
  authMiddleware.authMiddleware,
  requireTeamManager,
  validateTeamPerformanceQuery,
  // validateRequest, // Function not found
  analyticsController.getTeamPerformance
);

/**
 * @route   GET /api/analytics/sprints/:projectId
 * @desc    Get sprint metrics and velocity data for a project
 * @access  Private - Team Manager+
 * @returns {Object} Sprint metrics including velocity, completion rates, and burndown data
 */
router.get(
  '/sprints/:projectId',
  authMiddleware.authMiddleware,
  requireTeamManager,
  validateProjectId,
  // validateRequest, // Function not found
  analyticsController.getSprintMetrics
);

/**
 * @route   GET /api/analytics/dashboard
 * @desc    Get dashboard overview with summary statistics
 * @access  Private - Team Manager+
 * @query   includeArchived (optional) - Include archived projects (default: false)
 * @query   limit (optional) - Limit recent activities (default: 10, max: 100)
 * @returns {Object} Dashboard overview with project summaries, task counts, and recent activity
 */
router.get(
  '/dashboard',
  authMiddleware.authMiddleware,
  requireTeamManager,
  validateDashboardQuery,
  // validateRequest, // Function not found
  analyticsController.getDashboardOverview
);

/**
 * @route   GET /api/analytics/projects/:projectId/export
 * @desc    Export project analytics as CSV/PDF
 * @access  Private - Team Manager+
 * @query   format - Export format (csv or pdf)
 * @query   startDate (optional) - Filter start date
 * @query   endDate (optional) - Filter end date
 * @returns {File} Analytics report in requested format
 * @note    This endpoint should be implemented in the controller
 */
router.get(
  '/projects/:projectId/export',
  authMiddleware.authMiddleware,
  requireTeamManager,
  validateProjectId,
  [
    query('format')
      .isIn(['csv', 'pdf'])
      .withMessage('Format must be either csv or pdf'),
    ...validateDateRange,
  ],
  // validateRequest, // Function not found
  (req, res) => {
    // TODO: Implement export functionality
    res.status(501).json({
      success: false,
      message: 'Export functionality not yet implemented'
    });
  }
);

/**
 * @route   GET /api/analytics/velocity-trends/:projectId
 * @desc    Get velocity trends and predictions for a project
 * @access  Private - Team Manager+
 * @query   periods (optional) - Number of periods to analyze (default: 6)
 * @returns {Object} Velocity trends, moving averages, and predictions
 * @note    This endpoint should be implemented in the controller
 */
router.get(
  '/velocity-trends/:projectId',
  authMiddleware.authMiddleware,
  requireTeamManager,
  validateProjectId,
  [
    query('periods')
      .optional()
      .isInt({ min: 3, max: 20 })
      .withMessage('Periods must be between 3 and 20'),
  ],
  // validateRequest, // Function not found
  (req, res) => {
    // TODO: Implement velocity trends
    res.status(501).json({
      success: false,
      message: 'Velocity trends functionality not yet implemented'
    });
  }
);

/**
 * @route   GET /api/analytics/burndown/:sprintId
 * @desc    Get burndown chart data for a specific sprint
 * @access  Private - Team Manager+
 * @returns {Object} Burndown chart data with ideal and actual burndown
 * @note    This endpoint should be implemented in the controller
 */
router.get(
  '/burndown/:sprintId',
  authMiddleware.authMiddleware,
  requireTeamManager,
  [
    param('sprintId')
      .isMongoId()
      .withMessage('Invalid sprint ID format'),
  ],
  // validateRequest, // Function not found
  (req, res) => {
    // TODO: Implement burndown chart
    res.status(501).json({
      success: false,
      message: 'Burndown chart functionality not yet implemented'
    });
  }
);

/**
 * @route   GET /api/analytics/capacity/:projectId
 * @desc    Get team capacity and allocation for a project
 * @access  Private - Team Manager+
 * @returns {Object} Team capacity, allocation, and availability
 * @note    This endpoint should be implemented in the controller
 */
router.get(
  '/capacity/:projectId',
  authMiddleware.authMiddleware,
  requireTeamManager,
  validateProjectId,
  // validateRequest, // Function not found
  (req, res) => {
    // TODO: Implement capacity planning
    res.status(501).json({
      success: false,
      message: 'Capacity planning functionality not yet implemented'
    });
  }
);

/**
 * @route   GET /api/analytics/cycle-time/:projectId
 * @desc    Get cycle time metrics for a project
 * @access  Private - Team Manager+
 * @query   startDate (optional) - Filter start date
 * @query   endDate (optional) - Filter end date
 * @returns {Object} Cycle time distribution and averages
 * @note    This endpoint should be implemented in the controller
 */
router.get(
  '/cycle-time/:projectId',
  authMiddleware.authMiddleware,
  requireTeamManager,
  validateProjectId,
  validateDateRange,
  // validateRequest, // Function not found
  (req, res) => {
    // TODO: Implement cycle time analysis
    res.status(501).json({
      success: false,
      message: 'Cycle time analysis not yet implemented'
    });
  }
);

/**
 * @route   GET /api/analytics/quality-metrics/:projectId
 * @desc    Get quality metrics (bugs, defects, code review time)
 * @access  Private - Team Manager+
 * @query   startDate (optional) - Filter start date
 * @query   endDate (optional) - Filter end date
 * @returns {Object} Quality metrics and defect density
 * @note    This endpoint should be implemented in the controller
 */
router.get(
  '/quality-metrics/:projectId',
  authMiddleware.authMiddleware,
  requireTeamManager,
  validateProjectId,
  validateDateRange,
  // validateRequest, // Function not found
  (req, res) => {
    // TODO: Implement quality metrics
    res.status(501).json({
      success: false,
      message: 'Quality metrics functionality not yet implemented'
    });
  }
);

/**
 * @route   POST /api/analytics/custom-report
 * @desc    Generate custom analytics report with specified metrics
 * @access  Private - Team Manager+
 * @body    {Object} Report configuration (metrics, filters, grouping)
 * @returns {Object} Custom report data
 * @note    This endpoint should be implemented in the controller
 */
router.post(
  '/custom-report',
  authMiddleware.authMiddleware,
  requireTeamManager,
  [
    body('metrics')
      .isArray({ min: 1 })
      .withMessage('At least one metric must be specified'),
    body('projectIds')
      .isArray()
      .withMessage('Project IDs must be an array'),
    body('projectIds.*')
      .isMongoId()
      .withMessage('Invalid project ID in array'),
    body('groupBy')
      .optional()
      .isIn(['project', 'sprint', 'user', 'priority', 'status'])
      .withMessage('Invalid groupBy value'),
  ],
  // validateRequest, // Function not found
  (req, res) => {
    // TODO: Implement custom report generation
    res.status(501).json({
      success: false,
      message: 'Custom report generation not yet implemented'
    });
  }
);

/**
 * @route   GET /api/analytics/cumulative-flow/:projectId
 * @desc    Get cumulative flow diagram data
 * @access  Private - Team Manager+
 * @query   startDate (optional) - Filter start date
 * @query   endDate (optional) - Filter end date
 * @returns {Object} Cumulative flow data by status over time
 * @note    This endpoint should be implemented in the controller
 */
router.get(
  '/cumulative-flow/:projectId',
  authMiddleware.authMiddleware,
  requireTeamManager,
  validateProjectId,
  validateDateRange,
  // validateRequest, // Function not found
  (req, res) => {
    // TODO: Implement cumulative flow diagram
    res.status(501).json({
      success: false,
      message: 'Cumulative flow diagram not yet implemented'
    });
  }
);

/**
 * @route   GET /api/analytics/lead-time/:projectId
 * @desc    Get lead time metrics for a project
 * @access  Private - Team Manager+
 * @query   startDate (optional) - Filter start date
 * @query   endDate (optional) - Filter end date
 * @returns {Object} Lead time distribution and percentiles
 * @note    This endpoint should be implemented in the controller
 */
router.get(
  '/lead-time/:projectId',
  authMiddleware.authMiddleware,
  requireTeamManager,
  validateProjectId,
  validateDateRange,
  // validateRequest, // Function not found
  (req, res) => {
    // TODO: Implement lead time analysis
    res.status(501).json({
      success: false,
      message: 'Lead time analysis not yet implemented'
    });
  }
);

/**
 * @route   GET /api/analytics/productivity-trends
 * @desc    Get productivity trends across all projects
 * @access  Private - Team Manager+
 * @query   startDate (optional) - Filter start date
 * @query   endDate (optional) - Filter end date
 * @query   userId (optional) - Filter by specific user
 * @returns {Object} Productivity metrics over time
 * @note    This endpoint should be implemented in the controller
 */
router.get(
  '/productivity-trends',
  authMiddleware.authMiddleware,
  requireTeamManager,
  [
    ...validateDateRange,
    query('userId')
      .optional()
      .isMongoId()
      .withMessage('Invalid user ID format'),
  ],
  // validateRequest, // Function not found
  (req, res) => {
    // TODO: Implement productivity trends
    res.status(501).json({
      success: false,
      message: 'Productivity trends not yet implemented'
    });
  }
);

/**
 * @route   GET /api/analytics/risk-assessment/:projectId
 * @desc    Get risk assessment for a project
 * @access  Private - Team Manager+
 * @returns {Object} Risk indicators and assessment scores
 * @note    This endpoint should be implemented in the controller
 */
router.get(
  '/risk-assessment/:projectId',
  authMiddleware.authMiddleware,
  requireTeamManager,
  validateProjectId,
  // validateRequest, // Function not found
  (req, res) => {
    // TODO: Implement risk assessment
    res.status(501).json({
      success: false,
      message: 'Risk assessment not yet implemented'
    });
  }
);

/**
 * @route   GET /api/analytics/compare-sprints
 * @desc    Compare multiple sprints across projects
 * @access  Private - Team Manager+
 * @query   sprintIds - Comma-separated sprint IDs to compare
 * @returns {Object} Comparative sprint metrics
 * @note    This endpoint should be implemented in the controller
 */
router.get(
  '/compare-sprints',
  authMiddleware.authMiddleware,
  requireTeamManager,
  [
    query('sprintIds')
      .notEmpty()
      .withMessage('Sprint IDs are required')
      .custom((value) => {
        const ids = value.split(',');
        if (ids.length < 2) {
          throw new Error('At least 2 sprint IDs required for comparison');
        }
        if (ids.length > 10) {
          throw new Error('Maximum 10 sprints can be compared');
        }
        ids.forEach(id => {
          if (!id.match(/^[0-9a-fA-F]{24}$/)) {
            throw new Error(`Invalid sprint ID: ${id}`);
          }
        });
        return true;
      }),
  ],
  // validateRequest, // Function not found
  (req, res) => {
    // TODO: Implement sprint comparison
    res.status(501).json({
      success: false,
      message: 'Sprint comparison not yet implemented'
    });
  }
);

/**
 * @route   GET /api/analytics/resource-utilization
 * @desc    Get resource utilization metrics across all projects
 * @access  Private - Team Manager+
 * @query   startDate (optional) - Filter start date
 * @query   endDate (optional) - Filter end date
 * @returns {Object} Resource allocation and utilization rates
 * @note    This endpoint should be implemented in the controller
 */
router.get(
  '/resource-utilization',
  authMiddleware.authMiddleware,
  requireTeamManager,
  validateDateRange,
  // validateRequest, // Function not found
  (req, res) => {
    // TODO: Implement resource utilization
    res.status(501).json({
      success: false,
      message: 'Resource utilization not yet implemented'
    });
  }
);

/**
 * @route   GET /api/analytics/forecast/:projectId
 * @desc    Get project completion forecast based on velocity
 * @access  Private - Team Manager+
 * @returns {Object} Completion forecast and projected timeline
 * @note    This endpoint should be implemented in the controller
 */
router.get(
  '/forecast/:projectId',
  authMiddleware.authMiddleware,
  requireTeamManager,
  validateProjectId,
  // validateRequest, // Function not found
  (req, res) => {
    // TODO: Implement project forecasting
    res.status(501).json({
      success: false,
      message: 'Project forecasting not yet implemented'
    });
  }
);

/**
 * @route   GET /api/analytics/health-score/:projectId
 * @desc    Get project health score with key indicators
 * @access  Private - Team Manager+
 * @returns {Object} Overall health score and contributing factors
 * @note    This endpoint should be implemented in the controller
 */
router.get(
  '/health-score/:projectId',
  authMiddleware.authMiddleware,
  requireTeamManager,
  validateProjectId,
  // validateRequest, // Function not found
  (req, res) => {
    // TODO: Implement health score calculation
    res.status(501).json({
      success: false,
      message: 'Health score calculation not yet implemented'
    });
  }
);

// ==================== ERROR HANDLING ====================

/**
 * Global error handler for analytics routes
 * Catches any unhandled errors and returns standardized response
 */
router.use((err, req, res, next) => {
  console.error('[ANALYTICS ROUTES] Error:', err);
  
  // Handle validation errors
  if (err.name === 'ValidationError') {
    return res.status(400).json({
      success: false,
      message: 'Validation error',
      errors: Object.values(err.errors).map(e => e.message)
    });
  }

  // Handle MongoDB cast errors
  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: 'Invalid ID format'
    });
  }

  // Default error response
  res.status(err.statusCode || 500).json({
    success: false,
    message: err.message || 'Internal server error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
});

// ==================== ROUTE DOCUMENTATION ====================

/**
 * Route Summary:
 * 
 * Implemented Routes:
 * - GET /projects/:projectId - Project analytics
 * - GET /team-performance - Team performance metrics
 * - GET /sprints/:projectId - Sprint metrics
 * - GET /dashboard - Dashboard overview
 * 
 * Planned Routes (TODO):
 * - GET /projects/:projectId/export - Export analytics
 * - GET /velocity-trends/:projectId - Velocity trends
 * - GET /burndown/:sprintId - Burndown chart
 * - GET /capacity/:projectId - Team capacity
 * - GET /cycle-time/:projectId - Cycle time metrics
 * - GET /quality-metrics/:projectId - Quality metrics
 * - POST /custom-report - Custom report generation
 * - GET /cumulative-flow/:projectId - Cumulative flow diagram
 * - GET /lead-time/:projectId - Lead time analysis
 * - GET /productivity-trends - Productivity trends
 * - GET /risk-assessment/:projectId - Risk assessment
 * - GET /compare-sprints - Sprint comparison
 * - GET /resource-utilization - Resource utilization
 * - GET /forecast/:projectId - Project forecasting
 * - GET /health-score/:projectId - Project health score
 */

module.exports = router;
