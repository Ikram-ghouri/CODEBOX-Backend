const express = require('express');
const { body, param, query } = require('express-validator');
const authMiddleware = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const { checkOperationPermission } = require('../middleware/projectAccessControl');
const backlogRefinementController = require('../controllers/backlogRefinementController');

const router = express.Router();

// Apply authentication to all routes
router.use(authMiddleware);

/**
 * Product Backlog Refinement Routes
 * Implements SCRUM Product Backlog Refinement as per SCRUM Primer
 * "five or ten percent of each Sprint must be dedicated by the Team to refining the Product Backlog"
 */

// Validation middleware
const validateProjectParam = [
  param('projectId')
    .isMongoId()
    .withMessage('Invalid project ID')
];

const validateSessionParam = [
  param('sessionId')
    .isMongoId()
    .withMessage('Invalid session ID')
];

const validateSprintParam = [
  param('sprintId')
    .isMongoId()
    .withMessage('Invalid sprint ID')
];

const validateCreateSession = [
  body('title')
    .trim()
    .isLength({ min: 5, max: 200 })
    .withMessage('Session title must be between 5 and 200 characters'),
  
  body('sprintId')
    .isMongoId()
    .withMessage('Valid sprint ID is required'),
  
  body('scheduledStartTime')
    .isISO8601()
    .withMessage('Valid start time is required'),
  
  body('scheduledEndTime')
    .isISO8601()
    .withMessage('Valid end time is required')
    .custom((value, { req }) => {
      const startTime = new Date(req.body.scheduledStartTime);
      const endTime = new Date(value);
      if (endTime <= startTime) {
        throw new Error('End time must be after start time');
      }
      return true;
    }),
  
  body('sprintCapacityPercentage')
    .optional()
    .isFloat({ min: 5, max: 10 })
    .withMessage('Sprint capacity percentage must be between 5% and 10% per SCRUM guidelines'),
  
  body('sessionType')
    .optional()
    .isIn(['regular-grooming', 'estimation-session', 'story-splitting', 'epic-breakdown', 'dependency-mapping', 'risk-assessment'])
    .withMessage('Invalid session type'),
  
  body('focusArea')
    .optional()
    .isIn(['next-sprint', 'upcoming-sprints', 'epic-breakdown', 'technical-debt', 'dependencies'])
    .withMessage('Invalid focus area'),
  
  body('attendees')
    .optional()
    .isArray()
    .withMessage('Attendees must be an array'),
  
  body('attendees.*.user')
    .optional()
    .isMongoId()
    .withMessage('Valid user ID required for attendees'),
  
  body('goals')
    .optional()
    .isArray()
    .withMessage('Goals must be an array')
];

const validateAddRefinedItem = [
  body('backlogItemId')
    .isMongoId()
    .withMessage('Valid backlog item ID is required'),
  
  body('activityType')
    .isIn(['estimation', 'breakdown', 'clarification', 'acceptance-criteria', 'dependency-analysis', 'risk-assessment'])
    .withMessage('Invalid activity type'),
  
  body('timeSpent')
    .isInt({ min: 1, max: 480 })
    .withMessage('Time spent must be between 1 and 480 minutes'),
  
  body('participants')
    .optional()
    .isArray()
    .withMessage('Participants must be an array'),
  
  body('outcomes')
    .optional()
    .isObject()
    .withMessage('Outcomes must be an object'),
  
  body('notes')
    .optional()
    .isLength({ max: 2000 })
    .withMessage('Notes cannot exceed 2000 characters')
];

const validateCompleteSession = [
  body('sessionSummary')
    .optional()
    .isObject()
    .withMessage('Session summary must be an object'),
  
  body('sessionEffectiveness')
    .optional()
    .isObject()
    .withMessage('Session effectiveness must be an object'),
  
  body('sessionEffectiveness.overallEffectiveness')
    .optional()
    .isInt({ min: 1, max: 5 })
    .withMessage('Overall effectiveness must be between 1 and 5'),
  
  body('actionItems')
    .optional()
    .isArray()
    .withMessage('Action items must be an array'),
  
  body('nextSessionRecommendations')
    .optional()
    .isObject()
    .withMessage('Next session recommendations must be an object')
];

/**
 * @route GET /api/projects/:projectId/backlog-refinement
 * @desc Get all refinement sessions for a project
 * @access Private (Team members)
 */
router.get('/projects/:projectId/backlog-refinement',
  validateProjectParam,
  [
    query('sprintId').optional().isMongoId().withMessage('Invalid sprint ID'),
    query('status').optional().isIn(['scheduled', 'in-progress', 'completed', 'cancelled']).withMessage('Invalid status'),
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
    query('page').optional().isInt({ min: 1 }).withMessage('Page must be at least 1')
  ],
  backlogRefinementController.getRefinementSessions
);

/**
 * @route GET /api/projects/:projectId/backlog-refinement/:sessionId
 * @desc Get specific refinement session
 * @access Private (Team members)
 */
router.get('/projects/:projectId/backlog-refinement/:sessionId',
  validateProjectParam,
  validateSessionParam,
  backlogRefinementController.getRefinementSession
);

/**
 * @route POST /api/projects/:projectId/backlog-refinement
 * @desc Create new refinement session
 * @access Private (Scrum Master, Product Owner, Team Lead)
 */
router.post('/projects/:projectId/backlog-refinement',
  validateProjectParam,
  requireRole(['scrum_master', 'product_owner', 'team_lead']),
  validateCreateSession,
  backlogRefinementController.createRefinementSession
);

/**
 * @route POST /api/projects/:projectId/sprints/:sprintId/schedule-refinement
 * @desc Auto-schedule refinement sessions for a sprint (5-10% capacity allocation)
 * @access Private (Scrum Master, Product Owner, Team Lead)
 */
router.post('/projects/:projectId/sprints/:sprintId/schedule-refinement',
  validateProjectParam,
  validateSprintParam,
  requireRole(['scrum_master', 'product_owner', 'team_lead']),
  [
    body('sprintCapacityHours')
      .optional()
      .isInt({ min: 40, max: 2000 })
      .withMessage('Sprint capacity hours must be between 40 and 2000')
  ],
  backlogRefinementController.scheduleSprintRefinement
);

/**
 * @route PUT /api/backlog-refinement/:sessionId/start
 * @desc Start a refinement session
 * @access Private (Facilitator, Scrum Master, Team Lead)
 */
router.put('/backlog-refinement/:sessionId/start',
  validateSessionParam,
  backlogRefinementController.startRefinementSession
);

/**
 * @route POST /api/backlog-refinement/:sessionId/refined-items
 * @desc Add refined item to active session
 * @access Private (Session participants)
 */
router.post('/backlog-refinement/:sessionId/refined-items',
  validateSessionParam,
  validateAddRefinedItem,
  backlogRefinementController.addRefinedItem
);

/**
 * @route PUT /api/backlog-refinement/:sessionId/complete
 * @desc Complete a refinement session
 * @access Private (Facilitator, Scrum Master, Team Lead)
 */
router.put('/backlog-refinement/:sessionId/complete',
  validateSessionParam,
  validateCompleteSession,
  backlogRefinementController.completeRefinementSession
);

/**
 * @route GET /api/projects/:projectId/sprints/:sprintId/refinement-metrics
 * @desc Get sprint refinement allocation and compliance metrics
 * @access Private (Team members)
 */
router.get('/projects/:projectId/sprints/:sprintId/refinement-metrics',
  validateProjectParam,
  validateSprintParam,
  backlogRefinementController.getSprintRefinementMetrics
);

module.exports = router;
