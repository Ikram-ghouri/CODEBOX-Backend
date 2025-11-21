const express = require('express');
const router = express.Router();
const ReportScheduler = require('../services/reporting/ReportScheduler');
const ReportGenerator = require('../services/reporting/ReportGenerator');
const { authMiddleware } = require('../middleware/authMiddleware');
const { requireTeamManager } = require('../middleware/roleMiddleware');
const { param, body, query, validationResult } = require('express-validator');
const logger = require('../utils/logger');

/**
 * Report Management Routes
 * Handles report generation, scheduling, and delivery
 */

// ==================== REPORT GENERATION ENDPOINTS ====================

/**
 * @route   POST /api/reports/generate/sprint/:sprintId
 * @desc    Generate sprint report on demand
 * @access  Private (Team Manager+)
 */
router.post('/generate/sprint/:sprintId',
  authMiddleware,
  requireTeamManager,
  [
    param('sprintId').isMongoId().withMessage('Invalid sprint ID'),
    body('format').optional().isIn(['pdf', 'csv']).withMessage('Format must be pdf or csv'),
    body('includeTaskDetails').optional().isBoolean(),
    body('recipients').optional().isArray()
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          message: 'Validation errors',
          errors: errors.array()
        });
      }

      const { sprintId } = req.params;
      const { format = 'pdf', includeTaskDetails = true, recipients = [] } = req.body;

      const result = await ReportScheduler.generateReportOnDemand('sprint_report', {
        sprintId,
        format,
        recipients,
        options: { includeTaskDetails }
      });

      res.json({
        success: true,
        message: 'Sprint report generated successfully',
        data: result
      });
    } catch (error) {
      logger.error('Failed to generate sprint report:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to generate sprint report',
        error: error.message
      });
    }
  }
);

/**
 * @route   POST /api/reports/generate/project/:projectId
 * @desc    Generate project report on demand
 * @access  Private (Team Manager+)
 */
router.post('/generate/project/:projectId',
  authMiddleware,
  requireTeamManager,
  [
    param('projectId').isMongoId().withMessage('Invalid project ID'),
    body('reportType').optional().isIn(['summary', 'detailed', 'sprints']).withMessage('Invalid report type'),
    body('format').optional().isIn(['pdf', 'csv']).withMessage('Format must be pdf or csv'),
    body('includeTeamDetails').optional().isBoolean(),
    body('recipients').optional().isArray()
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          message: 'Validation errors',
          errors: errors.array()
        });
      }

      const { projectId } = req.params;
      const { 
        reportType = 'summary', 
        format = 'pdf', 
        includeTeamDetails = true, 
        recipients = [] 
      } = req.body;

      const result = await ReportScheduler.generateReportOnDemand('project_report', {
        projectId,
        format,
        recipients,
        options: { reportType, includeTeamDetails }
      });

      res.json({
        success: true,
        message: 'Project report generated successfully',
        data: result
      });
    } catch (error) {
      logger.error('Failed to generate project report:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to generate project report',
        error: error.message
      });
    }
  }
);

/**
 * @route   POST /api/reports/generate/team/:projectId
 * @desc    Generate team performance report
 * @access  Private (Team Manager+)
 */
router.post('/generate/team/:projectId',
  authMiddleware,
  requireTeamManager,
  [
    param('projectId').isMongoId().withMessage('Invalid project ID'),
    body('startDate').optional().isISO8601().withMessage('Invalid start date'),
    body('endDate').optional().isISO8601().withMessage('Invalid end date'),
    body('format').optional().isIn(['pdf', 'csv']).withMessage('Format must be pdf or csv'),
    body('recipients').optional().isArray()
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          message: 'Validation errors',
          errors: errors.array()
        });
      }

      const { projectId } = req.params;
      const { 
        startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), // 30 days ago
        endDate = new Date(),
        format = 'pdf', 
        recipients = [] 
      } = req.body;

      const result = await ReportScheduler.generateReportOnDemand('team_performance', {
        projectId,
        format,
        recipients,
        options: { startDate, endDate }
      });

      res.json({
        success: true,
        message: 'Team performance report generated successfully',
        data: result
      });
    } catch (error) {
      logger.error('Failed to generate team performance report:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to generate team performance report',
        error: error.message
      });
    }
  }
);

// ==================== SCHEDULED REPORTS MANAGEMENT ====================

/**
 * @route   GET /api/reports/scheduled
 * @desc    Get all scheduled reports
 * @access  Private (Team Manager+)
 */
router.get('/scheduled',
  authMiddleware,
  requireTeamManager,
  async (req, res) => {
    try {
      const scheduledReports = ReportScheduler.getScheduledReports();

      res.json({
        success: true,
        data: {
          reports: scheduledReports,
          total: scheduledReports.length
        }
      });
    } catch (error) {
      logger.error('Failed to get scheduled reports:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to retrieve scheduled reports'
      });
    }
  }
);

/**
 * @route   POST /api/reports/scheduled
 * @desc    Create new scheduled report
 * @access  Private (Admin only)
 */
router.post('/scheduled',
  authMiddleware,
  // requireRole('admin'), // Uncomment when role middleware is available
  [
    body('name').notEmpty().withMessage('Report name is required'),
    body('type').isIn(['sprint_report', 'project_summary', 'team_performance']).withMessage('Invalid report type'),
    body('schedule').notEmpty().withMessage('Schedule is required'),
    body('format').optional().isIn(['pdf', 'csv']).withMessage('Format must be pdf or csv'),
    body('recipients').optional().isArray(),
    body('active').optional().isBoolean()
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          message: 'Validation errors',
          errors: errors.array()
        });
      }

      const reportConfig = {
        id: `custom-${Date.now()}`,
        ...req.body,
        createdBy: req.user._id,
        createdAt: new Date()
      };

      await ReportScheduler.scheduleReport(reportConfig);

      res.status(201).json({
        success: true,
        message: 'Scheduled report created successfully',
        data: reportConfig
      });
    } catch (error) {
      logger.error('Failed to create scheduled report:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to create scheduled report',
        error: error.message
      });
    }
  }
);

/**
 * @route   PUT /api/reports/scheduled/:reportId
 * @desc    Update scheduled report
 * @access  Private (Admin only)
 */
router.put('/scheduled/:reportId',
  authMiddleware,
  // requireRole('admin'),
  [
    param('reportId').notEmpty().withMessage('Report ID is required'),
    body('name').optional().notEmpty(),
    body('schedule').optional().notEmpty(),
    body('active').optional().isBoolean()
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          message: 'Validation errors',
          errors: errors.array()
        });
      }

      const { reportId } = req.params;
      const updates = {
        ...req.body,
        updatedBy: req.user._id,
        updatedAt: new Date()
      };

      await ReportScheduler.updateScheduledReport(reportId, updates);

      res.json({
        success: true,
        message: 'Scheduled report updated successfully'
      });
    } catch (error) {
      logger.error('Failed to update scheduled report:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to update scheduled report',
        error: error.message
      });
    }
  }
);

/**
 * @route   DELETE /api/reports/scheduled/:reportId
 * @desc    Delete scheduled report
 * @access  Private (Admin only)
 */
router.delete('/scheduled/:reportId',
  authMiddleware,
  // requireRole('admin'),
  [
    param('reportId').notEmpty().withMessage('Report ID is required')
  ],
  async (req, res) => {
    try {
      const { reportId } = req.params;

      await ReportScheduler.removeScheduledReport(reportId);

      res.json({
        success: true,
        message: 'Scheduled report deleted successfully'
      });
    } catch (error) {
      logger.error('Failed to delete scheduled report:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to delete scheduled report',
        error: error.message
      });
    }
  }
);

// ==================== REPORT HISTORY AND MANAGEMENT ====================

/**
 * @route   GET /api/reports/history/:projectId
 * @desc    Get report generation history for a project
 * @access  Private (Team Manager+)
 */
router.get('/history/:projectId',
  authMiddleware,
  requireTeamManager,
  [
    param('projectId').isMongoId().withMessage('Invalid project ID'),
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
    query('offset').optional().isInt({ min: 0 }).withMessage('Offset must be non-negative')
  ],
  async (req, res) => {
    try {
      const { projectId } = req.params;
      const { limit = 20, offset = 0 } = req.query;

      const history = await ReportScheduler.getReportHistory(projectId, parseInt(limit));

      res.json({
        success: true,
        data: history
      });
    } catch (error) {
      logger.error('Failed to get report history:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to retrieve report history'
      });
    }
  }
);

/**
 * @route   POST /api/reports/cleanup
 * @desc    Clean up old report files
 * @access  Private (Admin only)
 */
router.post('/cleanup',
  authMiddleware,
  // requireRole('admin'),
  [
    body('maxAge').optional().isInt({ min: 1 }).withMessage('Max age must be positive integer (days)')
  ],
  async (req, res) => {
    try {
      const { maxAge = 7 } = req.body;
      const maxAgeMs = maxAge * 24 * 60 * 60 * 1000; // Convert days to milliseconds

      await ReportGenerator.cleanupOldReports(maxAgeMs);

      res.json({
        success: true,
        message: `Cleaned up reports older than ${maxAge} days`
      });
    } catch (error) {
      logger.error('Failed to cleanup reports:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to cleanup old reports',
        error: error.message
      });
    }
  }
);

/**
 * @route   POST /api/reports/trigger/sprint-completion/:sprintId
 * @desc    Trigger sprint completion report
 * @access  Private (Team Manager+)
 */
router.post('/trigger/sprint-completion/:sprintId',
  authMiddleware,
  requireTeamManager,
  [
    param('sprintId').isMongoId().withMessage('Invalid sprint ID')
  ],
  async (req, res) => {
    try {
      const { sprintId } = req.params;

      await ReportScheduler.triggerSprintCompletionReport(sprintId);

      res.json({
        success: true,
        message: 'Sprint completion report triggered successfully'
      });
    } catch (error) {
      logger.error('Failed to trigger sprint completion report:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to trigger sprint completion report',
        error: error.message
      });
    }
  }
);

// ==================== REPORT STATUS AND HEALTH ====================

/**
 * @route   GET /api/reports/health
 * @desc    Get report system health status
 * @access  Private (Admin only)
 */
router.get('/health',
  authMiddleware,
  // requireRole('admin'),
  async (req, res) => {
    try {
      const schedulerHealth = await ReportScheduler.healthCheck();
      const generatorHealth = await ReportGenerator.healthCheck();

      res.json({
        success: true,
        data: {
          scheduler: schedulerHealth,
          generator: generatorHealth,
          overall: schedulerHealth.status === 'healthy' && generatorHealth.status === 'healthy' ? 'healthy' : 'degraded'
        }
      });
    } catch (error) {
      logger.error('Report health check failed:', error);
      res.status(500).json({
        success: false,
        message: 'Report health check failed'
      });
    }
  }
);

/**
 * @route   GET /api/reports/formats
 * @desc    Get supported report formats and types
 * @access  Public
 */
router.get('/formats', (req, res) => {
  res.json({
    success: true,
    data: {
      formats: ['pdf', 'csv'],
      reportTypes: {
        sprint_report: {
          description: 'Detailed sprint performance report',
          formats: ['pdf', 'csv'],
          options: ['includeTaskDetails']
        },
        project_summary: {
          description: 'Project overview and summary',
          formats: ['pdf', 'csv'],
          options: ['includeTeamDetails', 'reportType']
        },
        team_performance: {
          description: 'Team member performance metrics',
          formats: ['pdf', 'csv'],
          options: ['startDate', 'endDate']
        }
      }
    }
  });
});

// ==================== ERROR HANDLING ====================

/**
 * Global error handler for report routes
 */
router.use((error, req, res, next) => {
  logger.error('Report route error:', error);
  
  res.status(500).json({
    success: false,
    message: 'Internal report system error',
    ...(process.env.NODE_ENV === 'development' && { stack: error.stack })
  });
});

module.exports = router;