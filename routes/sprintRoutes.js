const express = require('express');
const router = express.Router({ mergeParams: true });
const authMiddleware = require('../middleware/authMiddleware');
const sprintController = require('../controllers/sprintController');
const taskController = require('../controllers/taskControllers');
const { checkOperationPermission } = require('../middleware/projectAccessControl');
const { validateSprintLock, preventSprintExtension, validateSprintCapacity } = require('../middleware/scrumRules');
const { body, param, validationResult } = require('express-validator');

const auth = authMiddleware.authMiddleware;

// Basic sprint management (keeping existing functionality)
router.get('/', auth, taskController.getSprints);
router.post('/', auth, checkOperationPermission('CREATE_SPRINT'), validateSprintCapacity, taskController.createSprint);
router.put('/:sprintId', auth, checkOperationPermission('MANAGE_SPRINT'), preventSprintExtension, validateSprintLock, taskController.updateSprint);
router.delete('/:sprintId', auth, checkOperationPermission('MANAGE_SPRINT'), taskController.deleteSprint);

// Sprint lifecycle endpoints
router.post('/:sprintId/start',
  auth,
  checkOperationPermission('MANAGE_SPRINT'),
  sprintController.startSprint
);

router.post('/:sprintId/complete',
  auth,
  checkOperationPermission('MANAGE_SPRINT'),
  sprintController.completeSprint
);

// Sprint ceremonies - new routes
router.get('/:sprintId/ceremonies', auth, sprintController.getSprintCeremonies);

// Sprint Review ceremony routes
router.post('/:sprintId/ceremonies/review/start', 
  auth, 
  checkOperationPermission('MANAGE_SPRINT'),
  [
    body('productIncrementId').isMongoId().withMessage('Invalid product increment ID'),
    body('duration').optional().isInt({ min: 60, max: 480 }).withMessage('Duration must be between 60-480 minutes'),
    body('attendees').optional().isArray().withMessage('Attendees must be an array'),
    body('featuresDemo').optional().isArray().withMessage('Features demo must be an array')
  ],
  sprintController.startSprintReview
);

router.put('/:sprintId/ceremonies/review/demo',
  auth,
  [
    body('featureIndex').optional().isInt({ min: 0 }).withMessage('Feature index must be non-negative'),
    body('workingSoftwareShown').optional().isBoolean().withMessage('Working software shown must be boolean'),
    body('screenshots').optional().isArray().withMessage('Screenshots must be an array'),
    body('recordingUrl').optional().isURL().withMessage('Recording URL must be valid')
  ],
  sprintController.updateSprintReviewDemo
);

router.post('/:sprintId/ceremonies/review/feedback',
  auth,
  [
    body('feedback').notEmpty().trim().isLength({ min: 10, max: 1000 }).withMessage('Feedback must be 10-1000 characters'),
    body('rating').optional().isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1-5'),
    body('category').optional().isIn(['functionality', 'usability', 'performance', 'design', 'value', 'general']).withMessage('Invalid category'),
    body('priority').optional().isIn(['low', 'medium', 'high']).withMessage('Invalid priority')
  ],
  sprintController.addStakeholderFeedback
);

router.put('/:sprintId/ceremonies/review/complete',
  auth,
  checkOperationPermission('MANAGE_SPRINT'),
  [
    body('sprintGoalAchieved').optional().isBoolean().withMessage('Sprint goal achieved must be boolean'),
    body('achievements').optional().isArray().withMessage('Achievements must be an array'),
    body('challenges').optional().isArray().withMessage('Challenges must be an array')
  ],
  sprintController.completeSprintReview
);

// Sprint Retrospective ceremony routes
router.post('/:sprintId/ceremonies/retrospective/start',
  auth,
  checkOperationPermission('MANAGE_SPRINT'),
  [
    body('duration').optional().isInt({ min: 60, max: 300 }).withMessage('Duration must be between 60-300 minutes'),
    body('participants').optional().isArray().withMessage('Participants must be an array'),
    body('format').optional().isString().withMessage('Format must be a string'),
    body('facilitator').optional().isMongoId().withMessage('Invalid facilitator ID')
  ],
  sprintController.startSprintRetrospective
);

router.post('/:sprintId/ceremonies/retrospective/insights',
  auth,
  [
    body('type').isIn(['whatWentWell', 'whatCouldImprove', 'actionItems', 'impediments']).withMessage('Invalid insight type'),
    body('insight').notEmpty().trim().isLength({ min: 5, max: 500 }).withMessage('Insight must be 5-500 characters'),
    body('priority').optional().isIn(['low', 'medium', 'high']).withMessage('Invalid priority'),
    body('votes').optional().isInt({ min: 0 }).withMessage('Votes must be non-negative')
  ],
  sprintController.addRetrospectiveInsights
);

router.put('/:sprintId/ceremonies/retrospective/complete',
  auth,
  checkOperationPermission('MANAGE_SPRINT'),
  [
    body('teamMoodRating').optional().isInt({ min: 1, max: 10 }).withMessage('Team mood rating must be between 1-10'),
    body('teamDynamics').optional().isObject().withMessage('Team dynamics must be an object'),
    body('processImprovements').optional().isArray().withMessage('Process improvements must be an array')
  ],
  sprintController.completeSprintRetrospective
);

// Sprint metrics (also available under /api/scrum-metrics/...)
const scrumMetricsController = require('../controllers/scrumMetricsController');
router.get('/:sprintId/metrics', auth, scrumMetricsController.getSprintMetrics);

// Burndown endpoint (normalized shape for charts)
const burndownController = require('../controllers/burndownController');
router.get('/:sprintId/burndown', auth, burndownController.getSprintBurndown);

// Daily standup routes
const standupRoutes = require('./standupRoutes');
router.use('/:sprintId/standups', standupRoutes);

// Sprint retrospective routes
const retrospectiveRoutes = require('./retrospectiveRoutes');
router.use('/:sprintId/retrospective', retrospectiveRoutes);

module.exports = router;
