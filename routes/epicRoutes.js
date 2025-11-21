const express = require('express');
const router = express.Router({ mergeParams: true });
const epicController = require('../controllers/epicController');
const { authMiddleware } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const { checkOperationPermission } = require('../middleware/projectAccessControl');
const { body, param, query, validationResult } = require('express-validator');

const auth = authMiddleware;

// Validation middleware
const validateEpic = [
  body('title').notEmpty().trim().isLength({ min: 3, max: 200 }).withMessage('Title must be 3-200 characters'),
  body('description').notEmpty().trim().isLength({ max: 2000 }).withMessage('Description cannot exceed 2000 characters'),
  body('theme').optional().isIn(['infrastructure', 'user-experience', 'performance', 'security', 'integration', 'analytics', 'general']).withMessage('Invalid theme'),
  body('businessValue').optional().isNumeric().withMessage('Business value must be numeric'),
  body('targetQuarter').optional().matches(/^Q[1-4]-\d{4}$/).withMessage('Target quarter must be in format Q1-2024'),
  body('priority').optional().isIn(['lowest', 'low', 'medium', 'high', 'highest']).withMessage('Invalid priority'),
  body('acceptanceCriteria').optional().isArray().withMessage('Acceptance criteria must be an array'),
  body('stakeholders').optional().isArray().withMessage('Stakeholders must be an array'),
  body('labels').optional().isArray().withMessage('Labels must be an array')
];

const validateEpicUpdate = [
  body('title').optional().trim().isLength({ min: 3, max: 200 }).withMessage('Title must be 3-200 characters'),
  body('description').optional().trim().isLength({ max: 2000 }).withMessage('Description cannot exceed 2000 characters'),
  body('theme').optional().isIn(['infrastructure', 'user-experience', 'performance', 'security', 'integration', 'analytics', 'general']).withMessage('Invalid theme'),
  body('businessValue').optional().isNumeric().withMessage('Business value must be numeric'),
  body('targetQuarter').optional().matches(/^Q[1-4]-\d{4}$/).withMessage('Target quarter must be in format Q1-2024'),
  body('priority').optional().isIn(['lowest', 'low', 'medium', 'high', 'highest']).withMessage('Invalid priority'),
  body('status').optional().isIn(['planning', 'in-progress', 'on-hold', 'completed', 'cancelled']).withMessage('Invalid status'),
  body('acceptanceCriteria').optional().isArray().withMessage('Acceptance criteria must be an array'),
  body('stakeholders').optional().isArray().withMessage('Stakeholders must be an array'),
  body('labels').optional().isArray().withMessage('Labels must be an array')
];

const validateStatusUpdate = [
  body('status').isIn(['planning', 'in-progress', 'on-hold', 'completed', 'cancelled']).withMessage('Invalid status'),
  body('reason').optional().trim().isLength({ max: 500 }).withMessage('Reason cannot exceed 500 characters')
];

const validateUserStoryAssignment = [
  body('userStoryId').isMongoId().withMessage('Invalid user story ID')
];

const validateEpicId = [
  param('epicId').isMongoId().withMessage('Invalid epic ID')
];

const validateProjectId = [
  param('projectId').isMongoId().withMessage('Invalid project ID')
];

/**
 * @route   GET /api/projects/:projectId/epics
 * @desc    Get all Epics for a project
 * @access  Private
 */
router.get('/',
  auth,
  validateProjectId,
  [
    query('status').optional().isIn(['planning', 'in-progress', 'on-hold', 'completed', 'cancelled']).withMessage('Invalid status filter'),
    query('theme').optional().isIn(['infrastructure', 'user-experience', 'performance', 'security', 'integration', 'analytics', 'general']).withMessage('Invalid theme filter'),
    query('priority').optional().isIn(['lowest', 'low', 'medium', 'high', 'highest']).withMessage('Invalid priority filter'),
    query('quarter').optional().matches(/^Q[1-4]-\d{4}$/).withMessage('Invalid quarter filter'),
    query('sortBy').optional().isIn(['title', 'priority', 'businessValue', 'createdAt', 'status']).withMessage('Invalid sort field'),
    query('sortOrder').optional().isIn(['asc', 'desc']).withMessage('Invalid sort order'),
    query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100')
  ],
  epicController.getEpics
);

/**
 * @route   POST /api/projects/:projectId/epics
 * @desc    Create a new Epic
 * @access  Private (Product Owner, Project Manager)
 */
router.post('/',
  auth,
  requireRole(['product_owner', 'project_manager']),
  checkOperationPermission('CREATE_EPIC'),
  validateProjectId,
  validateEpic,
  epicController.createEpic
);

/**
 * @route   GET /api/projects/:projectId/epics/:epicId
 * @desc    Get Epic by ID
 * @access  Private
 */
router.get('/:epicId',
  auth,
  validateProjectId,
  validateEpicId,
  epicController.getEpicById
);

/**
 * @route   PUT /api/projects/:projectId/epics/:epicId
 * @desc    Update Epic
 * @access  Private (Product Owner, Project Manager, Epic Creator)
 */
router.put('/:epicId',
  auth,
  checkOperationPermission('MANAGE_EPIC'),
  validateProjectId,
  validateEpicId,
  validateEpicUpdate,
  epicController.updateEpic
);

/**
 * @route   DELETE /api/projects/:projectId/epics/:epicId
 * @desc    Delete Epic
 * @access  Private (Product Owner, Project Manager, Epic Creator)
 */
router.delete('/:epicId',
  auth,
  checkOperationPermission('MANAGE_EPIC'),
  validateProjectId,
  validateEpicId,
  epicController.deleteEpic
);

/**
 * @route   PUT /api/projects/:projectId/epics/:epicId/status
 * @desc    Update Epic status
 * @access  Private (Product Owner, Project Manager)
 */
router.put('/:epicId/status',
  auth,
  requireRole(['product_owner', 'project_manager']),
  checkOperationPermission('MANAGE_EPIC'),
  validateProjectId,
  validateEpicId,
  validateStatusUpdate,
  epicController.updateEpicStatus
);

/**
 * @route   POST /api/projects/:projectId/epics/:epicId/user-stories
 * @desc    Add User Story to Epic
 * @access  Private (Product Owner, Scrum Master)
 */
router.post('/:epicId/user-stories',
  auth,
  requireRole(['product_owner', 'scrum_master']),
  checkOperationPermission('MANAGE_EPIC'),
  validateProjectId,
  validateEpicId,
  validateUserStoryAssignment,
  epicController.addUserStoryToEpic
);

/**
 * @route   DELETE /api/projects/:projectId/epics/:epicId/user-stories/:userStoryId
 * @desc    Remove User Story from Epic
 * @access  Private (Product Owner, Scrum Master)
 */
router.delete('/:epicId/user-stories/:userStoryId',
  auth,
  requireRole(['product_owner', 'scrum_master']),
  checkOperationPermission('MANAGE_EPIC'),
  validateProjectId,
  validateEpicId,
  [param('userStoryId').isMongoId().withMessage('Invalid user story ID')],
  epicController.removeUserStoryFromEpic
);

/**
 * @route   GET /api/projects/:projectId/epics/:epicId/metrics
 * @desc    Get Epic metrics and analytics
 * @access  Private
 */
router.get('/:epicId/metrics',
  auth,
  validateProjectId,
  validateEpicId,
  epicController.getEpicMetrics
);

module.exports = router;