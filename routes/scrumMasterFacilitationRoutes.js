const express = require('express');
const router = express.Router();
const scrumMasterFacilitationController = require('../controllers/scrumMasterFacilitationController');
const authMiddleware = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const { body, param, query } = require('express-validator');

/**
 * SCRUM Scrum Master Facilitation Routes
 * Implements comprehensive Scrum Master role-specific API endpoints for SCRUM compliance
 * 
 * Route Structure:
 * - Core facilitation profile management
 * - Impediment removal and tracking
 * - Team coaching and development
 * - Organizational change leadership
 * - Servant leadership practices
 * - Performance metrics and analytics
 */

// Apply authentication middleware to all routes
router.use(authMiddleware);

// Validation schemas







// Core Scrum Master Facilitation Management Routes

/**
 * @route   POST /api/scrum-master-facilitation
 * @desc    Create new Scrum Master facilitation profile
 * @access  Private (Scrum Master role required)
 * @body    { scrumMaster, project, sprint? }
 */
router.post('/', 
  requireRole(['scrum-master', 'admin']),

  scrumMasterFacilitationController.createScrumMasterFacilitation
);

/**
 * @route   GET /api/scrum-master-facilitation/:id
 * @desc    Get Scrum Master facilitation profile by ID
 * @access  Private
 * @params  id: facilitation profile ID
 */
router.get('/:id',
  scrumMasterFacilitationController.getScrumMasterFacilitation
);

/**
 * @route   GET /api/scrum-master-facilitation
 * @desc    Get all Scrum Master facilitation profiles with filtering
 * @access  Private
 * @query   scrumMaster?, project?, sprint?, page?, limit?, sortBy?, sortOrder?
 */
router.get('/',
  scrumMasterFacilitationController.getAllScrumMasterFacilitations
);

// Impediment Removal and Tracking Routes

/**
 * @route   POST /api/scrum-master-facilitation/:facilitationId/impediments
 * @desc    Add new impediment
 * @access  Private (Team members and Scrum Master)
 * @params  facilitationId: facilitation profile ID
 * @body    { title, description, category, severity, impact, identifiedBy, assignedTo?, escalationLevel? }
 */
router.post('/:facilitationId/impediments',
  param('facilitationId').isMongoId().withMessage('Valid facilitation ID is required'),
  scrumMasterFacilitationController.addImpediment
);

/**
 * @route   PUT /api/scrum-master-facilitation/:facilitationId/impediments/:impedimentId/status
 * @desc    Update impediment status
 * @access  Private (Scrum Master role required)
 * @params  facilitationId: facilitation profile ID, impedimentId: impediment ID
 * @body    { status, resolutionData? }
 */
router.put('/:facilitationId/impediments/:impedimentId/status',
  requireRole(['scrum-master', 'admin']),
  param('facilitationId').isMongoId().withMessage('Valid facilitation ID is required'),
  param('impedimentId').isMongoId().withMessage('Valid impediment ID is required'),
  body('status').isIn(['identified', 'analyzing', 'escalated', 'in-progress', 'resolved', 'closed']).withMessage('Invalid status'),
  body('resolutionData').optional().isObject().withMessage('Resolution data must be an object'),
  body('resolutionData.preventionMeasures').optional().isArray().withMessage('Prevention measures must be an array'),
  body('resolutionData.lessonsLearned').optional().isString().withMessage('Lessons learned must be a string'),
  scrumMasterFacilitationController.updateImpedimentStatus
);

/**
 * @route   GET /api/scrum-master-facilitation/:facilitationId/impediments
 * @desc    Get active impediments with filtering
 * @access  Private
 * @params  facilitationId: facilitation profile ID
 * @query   status?, category?, severity?
 */
router.get('/:facilitationId/impediments',
  param('facilitationId').isMongoId().withMessage('Valid facilitation ID is required'),
  scrumMasterFacilitationController.getActiveImpediments
);

/**
 * @route   GET /api/scrum-master-facilitation/impediments/trends/:projectId
 * @desc    Get impediment trends for project
 * @access  Private
 * @params  projectId: project ID
 * @query   days?: number of days for trend analysis (default 30)
 */
router.get('/impediments/trends/:projectId',
  param('projectId').isMongoId().withMessage('Valid project ID is required'),
  query('days').optional().isInt({ min: 1, max: 365 }).withMessage('Days must be between 1 and 365'),
  scrumMasterFacilitationController.getImpedimentTrends
);

// Team Coaching and Development Routes

/**
 * @route   POST /api/scrum-master-facilitation/:facilitationId/coaching
 * @desc    Add coaching activity
 * @access  Private (Scrum Master role required)
 * @params  facilitationId: facilitation profile ID
 * @body    { type, focus, participants?, duration, objectives?, outcomes?, followUpActions?, effectiveness? }
 */
router.post('/:facilitationId/coaching',
  requireRole(['scrum-master', 'admin']),
  param('facilitationId').isMongoId().withMessage('Valid facilitation ID is required'),
  scrumMasterFacilitationController.addCoachingActivity
);

/**
 * @route   PUT /api/scrum-master-facilitation/:facilitationId/team-maturity
 * @desc    Update team maturity assessment
 * @access  Private (Scrum Master role required)
 * @params  facilitationId: facilitation profile ID
 * @body    { selfOrganization?, collaboration?, scrumAdherence?, continuousImprovement?, technicalPractices?, communicationQuality? }
 */
router.put('/:facilitationId/team-maturity',
  requireRole(['scrum-master', 'admin']),
  param('facilitationId').isMongoId().withMessage('Valid facilitation ID is required'),

  scrumMasterFacilitationController.updateTeamMaturity
);

/**
 * @route   POST /api/scrum-master-facilitation/:facilitationId/individual-development
 * @desc    Add or update individual development plan
 * @access  Private (Scrum Master role required)
 * @params  facilitationId: facilitation profile ID
 * @body    { teamMemberId, strengths?, improvementAreas?, developmentGoals?, coachingNotes? }
 */
router.post('/:facilitationId/individual-development',
  requireRole(['scrum-master', 'admin']),
  param('facilitationId').isMongoId().withMessage('Valid facilitation ID is required'),
  body('teamMemberId').isMongoId().withMessage('Valid team member ID is required'),
  body('strengths').optional().isArray().withMessage('Strengths must be an array'),
  body('improvementAreas').optional().isArray().withMessage('Improvement areas must be an array'),
  body('developmentGoals').optional().isArray().withMessage('Development goals must be an array'),
  body('developmentGoals.*.goal').optional().isString().withMessage('Goal must be a string'),
  body('developmentGoals.*.targetDate').optional().isISO8601().withMessage('Target date must be a valid date'),
  body('developmentGoals.*.status').optional().isIn(['not-started', 'in-progress', 'achieved', 'deferred']).withMessage('Invalid status'),
  body('coachingNotes').optional().isString().withMessage('Coaching notes must be a string'),
  scrumMasterFacilitationController.addIndividualDevelopment
);

/**
 * @route   GET /api/scrum-master-facilitation/:facilitationId/team-development
 * @desc    Get team development summary
 * @access  Private
 * @params  facilitationId: facilitation profile ID
 */
router.get('/:facilitationId/team-development',
  param('facilitationId').isMongoId().withMessage('Valid facilitation ID is required'),
  scrumMasterFacilitationController.getTeamDevelopmentSummary
);

// Organizational Change Leadership Routes

/**
 * @route   POST /api/scrum-master-facilitation/:facilitationId/change-initiatives
 * @desc    Add organizational change initiative
 * @access  Private (Scrum Master role required)
 * @params  facilitationId: facilitation profile ID
 * @body    { title, description, scope, type, targetDate?, stakeholders?, successMetrics? }
 */
router.post('/:facilitationId/change-initiatives',
  requireRole(['scrum-master', 'admin']),
  param('facilitationId').isMongoId().withMessage('Valid facilitation ID is required'),
  scrumMasterFacilitationController.addChangeInitiative
);

/**
 * @route   GET /api/scrum-master-facilitation/:facilitationId/change-initiatives
 * @desc    Get organizational change initiatives with filtering
 * @access  Private
 * @params  facilitationId: facilitation profile ID
 * @query   status?, scope?, type?
 */
router.get('/:facilitationId/change-initiatives',
  param('facilitationId').isMongoId().withMessage('Valid facilitation ID is required'),
  query('status').optional().isIn(['planning', 'implementing', 'monitoring', 'completed', 'cancelled']).withMessage('Invalid status'),
  query('scope').optional().isIn(['team-level', 'project-level', 'department-level', 'organization-level']).withMessage('Invalid scope'),
  query('type').optional().isIn(['process-improvement', 'tool-adoption', 'culture-change', 'practice-implementation', 'structure-change']).withMessage('Invalid type'),
  scrumMasterFacilitationController.getChangeInitiatives
);

// Scrum Event Facilitation Routes

/**
 * @route   PUT /api/scrum-master-facilitation/:facilitationId/event-facilitation
 * @desc    Update Scrum event facilitation score and data
 * @access  Private (Scrum Master role required)
 * @params  facilitationId: facilitation profile ID
 * @body    { eventType, facilitationData }
 */
router.put('/:facilitationId/event-facilitation',
  requireRole(['scrum-master', 'admin']),
  param('facilitationId').isMongoId().withMessage('Valid facilitation ID is required'),
  scrumMasterFacilitationController.updateEventFacilitation
);

// Servant Leadership Practices Routes

/**
 * @route   PUT /api/scrum-master-facilitation/:facilitationId/servant-leadership
 * @desc    Update servant leadership assessment
 * @access  Private (Scrum Master role required)
 * @params  facilitationId: facilitation profile ID
 * @body    { leadershipStyle?, serviceActivities?, teamSatisfaction? }
 */
router.put('/:facilitationId/servant-leadership',
  requireRole(['scrum-master', 'admin']),
  param('facilitationId').isMongoId().withMessage('Valid facilitation ID is required'),
  scrumMasterFacilitationController.updateServantLeadership
);

// Performance Metrics and Analytics Routes

/**
 * @route   PUT /api/scrum-master-facilitation/:facilitationId/performance-metrics
 * @desc    Update performance metrics
 * @access  Private (Scrum Master role required)
 * @params  facilitationId: facilitation profile ID
 * @body    { facilitationMetrics?, coachingMetrics?, impedimentMetrics?, leadershipMetrics? }
 */
router.put('/:facilitationId/performance-metrics',
  requireRole(['scrum-master', 'admin']),
  param('facilitationId').isMongoId().withMessage('Valid facilitation ID is required'),
  body('facilitationMetrics').optional().isObject().withMessage('Facilitation metrics must be an object'),
  body('facilitationMetrics.eventsPerSprint').optional().isFloat({ min: 0 }).withMessage('Events per sprint must be a positive number'),
  body('facilitationMetrics.averageEventRating').optional().isFloat({ min: 1, max: 10 }).withMessage('Average event rating must be between 1 and 10'),
  body('facilitationMetrics.timeboxComplianceRate').optional().isFloat({ min: 0, max: 100 }).withMessage('Timebox compliance rate must be between 0 and 100'),
  body('coachingMetrics').optional().isObject().withMessage('Coaching metrics must be an object'),
  body('impedimentMetrics').optional().isObject().withMessage('Impediment metrics must be an object'),
  body('leadershipMetrics').optional().isObject().withMessage('Leadership metrics must be an object'),
  scrumMasterFacilitationController.updatePerformanceMetrics
);

/**
 * @route   GET /api/scrum-master-facilitation/metrics/:scrumMasterId
 * @desc    Get Scrum Master performance metrics
 * @access  Private
 * @params  scrumMasterId: Scrum Master user ID
 */
router.get('/metrics/:scrumMasterId',
  param('scrumMasterId').isMongoId().withMessage('Valid Scrum Master ID is required'),
  scrumMasterFacilitationController.getScrumMasterMetrics
);

/**
 * @route   GET /api/scrum-master-facilitation/metrics/:scrumMasterId/:projectId
 * @desc    Get Scrum Master performance metrics for specific project
 * @access  Private
 * @params  scrumMasterId: Scrum Master user ID, projectId: project ID
 */
router.get('/metrics/:scrumMasterId/:projectId',
  param('scrumMasterId').isMongoId().withMessage('Valid Scrum Master ID is required'),
  param('projectId').isMongoId().withMessage('Valid project ID is required'),
  scrumMasterFacilitationController.getScrumMasterMetrics
);

// Utility and Report Routes

/**
 * @route   GET /api/scrum-master-facilitation/:facilitationId/effectiveness-summary
 * @desc    Get overall effectiveness summary
 * @access  Private
 * @params  facilitationId: facilitation profile ID
 */
router.get('/:facilitationId/effectiveness-summary',
  param('facilitationId').isMongoId().withMessage('Valid facilitation ID is required'),
  scrumMasterFacilitationController.getEffectivenessSummary
);

/**
 * @route   GET /api/scrum-master-facilitation/health-check
 * @desc    Health check endpoint for Scrum Master facilitation service
 * @access  Public
 */
router.get('/health-check', (req, res) => {
  res.json({
    success: true,
    message: 'Scrum Master Facilitation Service is operational',
    timestamp: new Date().toISOString(),
    features: [
      'Event Facilitation Management',
      'Impediment Removal and Tracking', 
      'Team Coaching and Development',
      'Organizational Change Leadership',
      'Servant Leadership Practices',
      'Performance Metrics and Analytics'
    ]
  });
});

module.exports = router;
