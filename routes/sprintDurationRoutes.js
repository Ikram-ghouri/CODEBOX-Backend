const express = require('express');
const router = express.Router();
const { body, param, query } = require('express-validator');
const sprintDurationController = require('../controllers/sprintDurationController');
const authMiddleware = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const { preventSprintExtension } = require('../middleware/scrumRules');

// Validation middlewares
const validateProjectId = [
  param('projectId')
    .isMongoId()
    .withMessage('Invalid project ID format')
];

const validateSprintId = [
  param('sprintId')
    .isMongoId()
    .withMessage('Invalid sprint ID format')
];

const validateDurationSettings = [
  body('sprintConfiguration.maxDurationWeeks')
    .optional()
    .isInt({ min: 1, max: 4 })
    .withMessage('Max duration must be between 1-4 weeks per SCRUM guidelines'),
  
  body('sprintConfiguration.standardDurationWeeks')
    .optional()
    .isInt({ min: 1, max: 4 })
    .withMessage('Standard duration must be between 1-4 weeks'),
  
  body('sprintConfiguration.fixedCadence')
    .optional()
    .isBoolean()
    .withMessage('Fixed cadence must be boolean'),
  
  body('sprintConfiguration.allowDurationChanges')
    .optional()
    .isBoolean()
    .withMessage('Allow duration changes must be boolean'),
  
  body('sprintRhythm.startDayOfWeek')
    .optional()
    .isInt({ min: 1, max: 7 })
    .withMessage('Start day must be between 1 (Monday) and 7 (Sunday)'),
  
  body('sprintRhythm.startTimeHour')
    .optional()
    .isInt({ min: 0, max: 23 })
    .withMessage('Start time hour must be between 0-23'),
  
  body('sprintRhythm.timezone')
    .optional()
    .isString()
    .withMessage('Timezone must be a valid string'),
  
  body('extensionRules.allowExtensions')
    .optional()
    .isBoolean()
    .withMessage('Allow extensions must be boolean'),
  
  body('extensionRules.maxExtensionDays')
    .optional()
    .isInt({ min: 0, max: 0 })
    .withMessage('Max extension days should be 0 for SCRUM compliance')
];

const validateSprintDuration = [
  body('durationWeeks')
    .isFloat({ min: 0.1, max: 4 })
    .withMessage('Duration must be between 0.1 and 4 weeks'),
  
  body('startDate')
    .optional()
    .isISO8601()
    .withMessage('Start date must be valid ISO 8601 format')
];

const validateExtensionRequest = [
  body('reason')
    .notEmpty()
    .trim()
    .isLength({ min: 10, max: 500 })
    .withMessage('Reason must be between 10-500 characters'),
  
  body('daysRequested')
    .isInt({ min: 1, max: 7 })
    .withMessage('Days requested must be between 1-7')
];

const validateSprintSchedule = [
  body('startDate')
    .isISO8601()
    .withMessage('Start date must be valid ISO 8601 format'),
  
  body('numberOfSprints')
    .optional()
    .isInt({ min: 1, max: 20 })
    .withMessage('Number of sprints must be between 1-20')
];

const validateSprintStart = [
  body('startDate')
    .isISO8601()
    .withMessage('Start date must be valid ISO 8601 format'),
  
  body('plannedDurationWeeks')
    .isFloat({ min: 0.1, max: 4 })
    .withMessage('Planned duration must be between 0.1 and 4 weeks')
];

const validateSprintCompletion = [
  body('actualEndDate')
    .isISO8601()
    .withMessage('Actual end date must be valid ISO 8601 format')
];

// Routes

/**
 * @route GET /api/projects/:projectId/sprint-duration-control
 * @desc Get Sprint duration control settings for a project
 * @access Private - Team members
 */
router.get(
  '/projects/:projectId/sprint-duration-control',
  authMiddleware,
  validateProjectId,
  sprintDurationController.getDurationControlSettings
);

/**
 * @route PUT /api/projects/:projectId/sprint-duration-control
 * @desc Update Sprint duration control settings
 * @access Private - Product Owner, Scrum Master
 */
router.put(
  '/projects/:projectId/sprint-duration-control',
  authMiddleware,
  requireRole(['product-owner', 'scrum-master']),
  validateProjectId,
  validateDurationSettings,
  sprintDurationController.updateDurationControlSettings
);

/**
 * @route POST /api/projects/:projectId/sprint-duration-control/validate
 * @desc Validate Sprint duration against SCRUM guidelines
 * @access Private - Team members
 */
router.post(
  '/projects/:projectId/sprint-duration-control/validate',
  authMiddleware,
  validateProjectId,
  validateSprintDuration,
  sprintDurationController.validateSprintDuration
);

/**
 * @route POST /api/projects/:projectId/sprints/:sprintId/request-extension
 * @desc Request Sprint extension (BLOCKED per SCRUM framework - Sprints cannot be extended)
 * @access Private - Development Team, Scrum Master
 */
router.post(
  '/projects/:projectId/sprints/:sprintId/request-extension',
  authMiddleware,
  preventSprintExtension, // SCRUM RULE: Block all extension requests
  requireRole(['development-team', 'scrum-master', 'product-owner']),
  validateProjectId,
  validateSprintId,
  validateExtensionRequest,
  sprintDurationController.requestSprintExtension
);

/**
 * @route POST /api/projects/:projectId/sprint-duration-control/generate-schedule
 * @desc Generate Sprint schedule with consistent cadence
 * @access Private - Product Owner, Scrum Master
 */
router.post(
  '/projects/:projectId/sprint-duration-control/generate-schedule',
  authMiddleware,
  requireRole(['product-owner', 'scrum-master']),
  validateProjectId,
  validateSprintSchedule,
  sprintDurationController.generateSprintSchedule
);

/**
 * @route GET /api/projects/:projectId/sprint-duration-control/metrics
 * @desc Get Sprint duration compliance metrics
 * @access Private - Team members
 */
router.get(
  '/projects/:projectId/sprint-duration-control/metrics',
  authMiddleware,
  validateProjectId,
  sprintDurationController.getSprintDurationMetrics
);

/**
 * @route POST /api/projects/:projectId/sprints/:sprintId/record-start
 * @desc Record Sprint start and validate duration compliance
 * @access Private - Scrum Master, Product Owner
 */
router.post(
  '/projects/:projectId/sprints/:sprintId/record-start',
  authMiddleware,
  requireRole(['scrum-master', 'product-owner']),
  validateProjectId,
  validateSprintId,
  validateSprintStart,
  sprintDurationController.recordSprintStart
);

/**
 * @route POST /api/projects/:projectId/sprints/:sprintId/record-completion
 * @desc Record Sprint completion and calculate duration compliance
 * @access Private - Scrum Master, Product Owner
 */
router.post(
  '/projects/:projectId/sprints/:sprintId/record-completion',
  authMiddleware,
  requireRole(['scrum-master', 'product-owner']),
  validateProjectId,
  validateSprintId,
  validateSprintCompletion,
  sprintDurationController.recordSprintCompletion
);

// Additional utility routes

/**
 * @route GET /api/projects/:projectId/sprint-duration-control/schedule-preview
 * @desc Preview Sprint schedule without saving
 * @access Private - Team members
 */
router.get(
  '/projects/:projectId/sprint-duration-control/schedule-preview',
  authMiddleware,
  validateProjectId,
  [
    query('startDate')
      .isISO8601()
      .withMessage('Start date must be valid ISO 8601 format'),
    query('numberOfSprints')
      .optional()
      .isInt({ min: 1, max: 20 })
      .withMessage('Number of sprints must be between 1-20')
  ],
  async (req, res) => {
    try {
      const { projectId } = req.params;
      const { startDate, numberOfSprints = 6 } = req.query;

      // Reuse the generate schedule logic but don't save
      req.body = { startDate, numberOfSprints: parseInt(numberOfSprints) };
      await sprintDurationController.generateSprintSchedule(req, res);
    } catch (error) {
      res.status(500).json({ 
        message: 'Failed to preview Sprint schedule',
        error: error.message 
      });
    }
  }
);

/**
 * @route GET /api/projects/:projectId/sprint-duration-control/compliance-report
 * @desc Get detailed SCRUM compliance report
 * @access Private - Product Owner, Scrum Master
 */
router.get(
  '/projects/:projectId/sprint-duration-control/compliance-report',
  authMiddleware,
  requireRole(['product-owner', 'scrum-master']),
  validateProjectId,
  async (req, res) => {
    try {
      const { projectId } = req.params;
      
      const SprintDurationControl = require('../models/sprintDurationControl');
      const durationControl = await SprintDurationControl.findOne({ project: projectId })
        .populate('sprintHistory.sprintId', 'name sprintNumber status startDate endDate');

      if (!durationControl) {
        return res.status(404).json({ message: 'Duration control settings not found' });
      }

      // Generate comprehensive compliance report
      const totalViolations = durationControl.sprintHistory.reduce((sum, sprint) => sum + sprint.violations.length, 0);
      const totalExtensionRequests = durationControl.sprintHistory.reduce((sum, sprint) => sum + sprint.extensionRequests.length, 0);
      
      const violationsByType = {};
      durationControl.sprintHistory.forEach(sprint => {
        sprint.violations.forEach(violation => {
          violationsByType[violation.violationType] = (violationsByType[violation.violationType] || 0) + 1;
        });
      });

      const complianceReport = {
        summary: {
          totalSprints: durationControl.complianceMetrics.totalSprints,
          compliantSprints: durationControl.complianceMetrics.compliantSprints,
          compliancePercentage: durationControl.compliancePercentage,
          scrumComplianceScore: durationControl.complianceMetrics.scrumComplianceScore,
          cadenceConsistencyScore: durationControl.complianceMetrics.cadenceConsistencyScore
        },
        violations: {
          total: totalViolations,
          byType: violationsByType,
          recentViolations: durationControl.sprintHistory
            .slice(-5)
            .flatMap(sprint => sprint.violations.map(v => ({
              sprintId: sprint.sprintId._id,
              sprintName: sprint.sprintId.name,
              violationType: v.violationType,
              description: v.description,
              severity: v.severity,
              date: v.detectedDate
            })))
        },
        extensions: {
          totalRequests: totalExtensionRequests,
          autoRejected: totalExtensionRequests, // All should be auto-rejected for SCRUM compliance
          approved: 0 // Should be 0 for SCRUM compliance
        },
        recommendations: [
          {
            category: 'Duration Control',
            recommendations: durationControl.complianceMetrics.scrumComplianceScore < 90 
              ? ['Implement stricter Sprint duration validation', 'Review team capacity planning']
              : ['Maintain current duration discipline']
          },
          {
            category: 'Cadence Management',
            recommendations: durationControl.complianceMetrics.cadenceConsistencyScore < 90
              ? ['Establish fixed Sprint start days', 'Implement automated scheduling']
              : ['Continue consistent Sprint rhythm']
          }
        ],
        scrumAdherence: {
          maxDurationCompliant: durationControl.sprintConfiguration.maxDurationWeeks <= 4,
          extensionsDisabled: !durationControl.extensionRules.allowExtensions,
          fixedCadenceEnabled: durationControl.sprintConfiguration.fixedCadence,
          overallScrumCompliant: durationControl.scrumComplianceStatus === 'fully-compliant'
        }
      };

      res.json({
        success: true,
        complianceReport: complianceReport,
        generatedAt: new Date(),
        reportPeriod: {
          firstSprint: durationControl.sprintHistory[0]?.startDate,
          lastSprint: durationControl.sprintHistory[durationControl.sprintHistory.length - 1]?.startDate
        }
      });

    } catch (error) {
      console.error('Error generating compliance report:', error);
      res.status(500).json({ 
        message: 'Failed to generate compliance report',
        error: error.message 
      });
    }
  }
);

module.exports = router;
