const express = require('express');
const { body, param, query } = require('express-validator');
const authMiddleware = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const { checkOperationPermission } = require('../middleware/projectAccessControl');
const rateLimiter = require('../middleware/rateLimiter');
const estimationController = require('../controllers/estimationController');

const router = express.Router();

// Apply authentication to all routes
router.use(authMiddleware);

/**
 * Validation middleware for estimation sessions
 */
const validateEstimationSession = [
  body('title')
    .trim()
    .isLength({ min: 3, max: 100 })
    .withMessage('Title must be between 3 and 100 characters'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Description must not exceed 500 characters'),
  body('userStories')
    .isArray({ min: 1 })
    .withMessage('At least one user story is required'),
  body('userStories.*')
    .isMongoId()
    .withMessage('Invalid user story ID'),
  body('estimationTechnique')
    .optional()
    .isIn(['planning-poker', 't-shirt-sizing', 'dot-voting'])
    .withMessage('Invalid estimation technique'),
  body('timeboxMinutes')
    .optional()
    .isInt({ min: 15, max: 480 })
    .withMessage('Timebox must be between 15 and 480 minutes'),
  body('participants')
    .optional()
    .isArray()
    .withMessage('Participants must be an array'),
  body('participants.*')
    .isMongoId()
    .withMessage('Invalid participant ID')
];

const validateEstimate = [
  body('value')
    .isNumeric()
    .withMessage('Estimate value must be numeric'),
  body('confidence')
    .optional()
    .isIn(['low', 'medium', 'high'])
    .withMessage('Confidence must be low, medium, or high'),
  body('reasoning')
    .optional()
    .trim()
    .isLength({ max: 300 })
    .withMessage('Reasoning must not exceed 300 characters')
];

const validateFinalizeEstimate = [
  body('finalEstimate')
    .isNumeric()
    .withMessage('Final estimate must be numeric'),
  body('reasoning')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Reasoning must not exceed 500 characters')
];

const validateDiscussionMessage = [
  body('message')
    .trim()
    .isLength({ min: 1, max: 500 })
    .withMessage('Message must be between 1 and 500 characters')
];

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

/**
 * @route GET /api/estimation-techniques
 * @desc Get available estimation techniques and scales
 * @access Private
 */
router.get('/estimation-techniques', 
  rateLimiter.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 100 }),
  estimationController.getEstimationTechniques
);

/**
 * @route POST /api/projects/:projectId/estimation-sessions
 * @desc Create a new estimation session
 * @access Private (Scrum Master, Product Owner)
 */
router.post('/projects/:projectId/estimation-sessions',
  validateProjectParam,
  checkOperationPermission('MANAGE_PROJECT'),
  requireRole(['scrum-master', 'product-owner', 'admin']),
  validateEstimationSession,
  rateLimiter.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 10 }),
  estimationController.createEstimationSession
);

/**
 * @route GET /api/projects/:projectId/estimation-sessions
 * @desc Get all estimation sessions for a project
 * @access Private
 */
router.get('/projects/:projectId/estimation-sessions',
  validateProjectParam,
  checkOperationPermission('MANAGE_PROJECT'),
  [
    query('status')
      .optional()
      .isIn(['planned', 'active', 'completed', 'cancelled'])
      .withMessage('Invalid status'),
    query('technique')
      .optional()
      .isIn(['planning-poker', 't-shirt-sizing', 'dot-voting'])
      .withMessage('Invalid technique'),
    query('facilitator')
      .optional()
      .isMongoId()
      .withMessage('Invalid facilitator ID'),
    query('sortBy')
      .optional()
      .isIn(['createdAt', 'startedAt', 'completedAt', 'title'])
      .withMessage('Invalid sort field'),
    query('sortOrder')
      .optional()
      .isIn(['asc', 'desc'])
      .withMessage('Invalid sort order'),
    query('page')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Page must be a positive integer'),
    query('limit')
      .optional()
      .isInt({ min: 1, max: 50 })
      .withMessage('Limit must be between 1 and 50')
  ],
  rateLimiter.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 100 }),
  estimationController.getEstimationSessions
);

/**
 * @route GET /api/projects/:projectId/estimation-sessions/:sessionId
 * @desc Get estimation session by ID
 * @access Private
 */
router.get('/projects/:projectId/estimation-sessions/:sessionId',
  validateProjectParam,
  validateSessionParam,
  checkOperationPermission('MANAGE_PROJECT'),
  rateLimiter.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 100 }),
  estimationController.getEstimationSessionById
);

/**
 * @route PUT /api/projects/:projectId/estimation-sessions/:sessionId/start
 * @desc Start an estimation session
 * @access Private (Facilitator)
 */
router.put('/projects/:projectId/estimation-sessions/:sessionId/start',
  validateProjectParam,
  validateSessionParam,
  checkOperationPermission('MANAGE_PROJECT'),
  rateLimiter.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 20 }),
  estimationController.startEstimationSession
);

/**
 * @route POST /api/projects/:projectId/estimation-sessions/:sessionId/estimate
 * @desc Submit an estimate for the current user story
 * @access Private (Session Participant)
 */
router.post('/projects/:projectId/estimation-sessions/:sessionId/estimate',
  validateProjectParam,
  validateSessionParam,
  checkOperationPermission('MANAGE_PROJECT'),
  validateEstimate,
  rateLimiter.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 50 }),
  estimationController.submitEstimate
);

/**
 * @route PUT /api/projects/:projectId/estimation-sessions/:sessionId/reveal
 * @desc Reveal estimates for the current user story
 * @access Private (Facilitator)
 */
router.put('/projects/:projectId/estimation-sessions/:sessionId/reveal',
  validateProjectParam,
  validateSessionParam,
  checkOperationPermission('MANAGE_PROJECT'),
  rateLimiter.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 30 }),
  estimationController.revealEstimates
);

/**
 * @route PUT /api/projects/:projectId/estimation-sessions/:sessionId/finalize
 * @desc Finalize estimate and move to next user story
 * @access Private (Facilitator)
 */
router.put('/projects/:projectId/estimation-sessions/:sessionId/finalize',
  validateProjectParam,
  validateSessionParam,
  checkOperationPermission('MANAGE_PROJECT'),
  validateFinalizeEstimate,
  rateLimiter.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 30 }),
  estimationController.finalizeEstimate
);

/**
 * @route POST /api/projects/:projectId/estimation-sessions/:sessionId/discussion
 * @desc Add a discussion message
 * @access Private (Session Participant)
 */
router.post('/projects/:projectId/estimation-sessions/:sessionId/discussion',
  validateProjectParam,
  validateSessionParam,
  checkOperationPermission('MANAGE_PROJECT'),
  validateDiscussionMessage,
  rateLimiter.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 100 }),
  estimationController.addDiscussionMessage
);

module.exports = router;