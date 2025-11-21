const express = require('express');
const { requireRole } = require('../middleware/roleMiddleware');
const authMiddleware = require('../middleware/authMiddleware');
const { body, param, query } = require('express-validator');
const StakeholderController = require('../controllers/stakeholderController');

const router = express.Router();

/**
 * Stakeholder Management Routes
 * All routes require authentication and appropriate role permissions
 */

// Apply authentication middleware to all routes
router.use(authMiddleware);

// ============================================================================
// STAKEHOLDER MANAGEMENT ROUTES
// ============================================================================

/**
 * @route   POST /api/v1/stakeholders
 * @desc    Create a new stakeholder
 * @access  Scrum Master, Product Owner, Admin
 */
router.post('/',
  requireRole(['scrum-master', 'product-owner', 'admin']),
  [
    body('profile.name')
      .notEmpty()
      .withMessage('Name is required')
      .isLength({ max: 100 })
      .withMessage('Name must be less than 100 characters'),
    body('profile.email')
      .isEmail()
      .withMessage('Valid email is required')
      .normalizeEmail(),
    body('profile.phone')
      .optional()
      .isMobilePhone()
      .withMessage('Valid phone number required'),
    body('profile.company')
      .optional()
      .isLength({ max: 100 })
      .withMessage('Company name must be less than 100 characters'),
    body('projects')
      .optional()
      .isArray()
      .withMessage('Projects must be an array'),
    body('projects.*.project')
      .optional()
      .isMongoId()
      .withMessage('Valid project ID required'),
    body('projects.*.role')
      .optional()
      .isIn(['sponsor', 'business-owner', 'end-user', 'decision-maker', 'influencer', 'advisor'])
      .withMessage('Invalid stakeholder role'),
    body('projects.*.influence')
      .optional()
      .isIn(['high', 'medium', 'low'])
      .withMessage('Invalid influence level'),
    body('projects.*.interest')
      .optional()
      .isIn(['high', 'medium', 'low'])
      .withMessage('Invalid interest level')
  ],
  StakeholderController.createStakeholder
);

/**
 * @route   GET /api/v1/stakeholders
 * @desc    Get all stakeholders with filtering and pagination
 * @access  All authenticated users
 */
router.get('/',
  [
    query('page')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Page must be a positive integer'),
    query('limit')
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage('Limit must be between 1 and 100'),
    query('status')
      .optional()
      .isIn(['active', 'inactive', 'archived'])
      .withMessage('Invalid status'),
    query('role')
      .optional()
      .isIn(['sponsor', 'business-owner', 'end-user', 'decision-maker', 'influencer', 'advisor'])
      .withMessage('Invalid role'),
    query('projectId')
      .optional()
      .isMongoId()
      .withMessage('Valid project ID required'),
    query('influence')
      .optional()
      .isIn(['high', 'medium', 'low'])
      .withMessage('Invalid influence level'),
    query('interest')
      .optional()
      .isIn(['high', 'medium', 'low'])
      .withMessage('Invalid interest level'),
    query('sortBy')
      .optional()
      .isIn(['profile.name', 'profile.email', 'profile.company', 'createdAt', 'engagement.lastInteraction'])
      .withMessage('Invalid sort field'),
    query('sortOrder')
      .optional()
      .isIn(['asc', 'desc'])
      .withMessage('Invalid sort order')
  ],
  StakeholderController.getStakeholders
);

/**
 * @route   GET /api/v1/stakeholders/analytics
 * @desc    Get stakeholder analytics and insights
 * @access  Scrum Master, Product Owner, Admin
 */
router.get('/analytics',
  requireRole(['scrum-master', 'product-owner', 'admin']),
  [
    query('projectId')
      .optional()
      .isMongoId()
      .withMessage('Valid project ID required'),
    query('timeframe')
      .optional()
      .matches(/^\d+d$/)
      .withMessage('Timeframe must be in format "30d"')
  ],
  StakeholderController.getAnalytics
);

/**
 * @route   GET /api/v1/stakeholders/export
 * @desc    Export stakeholder data
 * @access  Scrum Master, Product Owner, Admin
 */
router.get('/export',
  requireRole(['scrum-master', 'product-owner', 'admin']),
  [
    query('format')
      .optional()
      .isIn(['csv', 'json'])
      .withMessage('Format must be csv or json'),
    query('projectId')
      .optional()
      .isMongoId()
      .withMessage('Valid project ID required')
  ],
  StakeholderController.exportStakeholders
);

/**
 * @route   GET /api/v1/stakeholders/:id
 * @desc    Get stakeholder by ID with detailed information
 * @access  All authenticated users
 */
router.get('/:id',
  [
    param('id')
      .isMongoId()
      .withMessage('Valid stakeholder ID required')
  ],
  StakeholderController.getStakeholderById
);

/**
 * @route   PUT /api/v1/stakeholders/:id
 * @desc    Update stakeholder information
 * @access  Scrum Master, Product Owner, Admin
 */
router.put('/:id',
  requireRole(['scrum-master', 'product-owner', 'admin']),
  [
    param('id')
      .isMongoId()
      .withMessage('Valid stakeholder ID required'),
    body('profile.name')
      .optional()
      .isLength({ max: 100 })
      .withMessage('Name must be less than 100 characters'),
    body('profile.email')
      .optional()
      .isEmail()
      .withMessage('Valid email required')
      .normalizeEmail(),
    body('profile.phone')
      .optional()
      .isMobilePhone()
      .withMessage('Valid phone number required'),
    body('status')
      .optional()
      .isIn(['active', 'inactive', 'archived'])
      .withMessage('Invalid status')
  ],
  StakeholderController.updateStakeholder
);

/**
 * @route   DELETE /api/v1/stakeholders/:id
 * @desc    Archive stakeholder (soft delete)
 * @access  Admin only
 */
router.delete('/:id',
  requireRole(['admin']),
  [
    param('id')
      .isMongoId()
      .withMessage('Valid stakeholder ID required')
  ],
  StakeholderController.deleteStakeholder
);

// ============================================================================
// FEEDBACK MANAGEMENT ROUTES
// ============================================================================

/**
 * @route   POST /api/v1/stakeholders/feedback
 * @desc    Submit feedback from stakeholder
 * @access  All authenticated users
 */
router.post('/feedback',
  [
    body('author')
      .isMongoId()
      .withMessage('Valid stakeholder ID required'),
    body('category')
      .isIn(['feature-request', 'bug-report', 'improvement', 'complaint', 'praise', 'general'])
      .withMessage('Invalid feedback category'),
    body('priority')
      .optional()
      .isIn(['low', 'medium', 'high', 'critical'])
      .withMessage('Invalid priority level'),
    body('title')
      .notEmpty()
      .withMessage('Title is required')
      .isLength({ max: 200 })
      .withMessage('Title must be less than 200 characters'),
    body('description')
      .notEmpty()
      .withMessage('Description is required')
      .isLength({ max: 2000 })
      .withMessage('Description must be less than 2000 characters'),
    body('tags')
      .optional()
      .isArray()
      .withMessage('Tags must be an array'),
    body('relatedItems')
      .optional()
      .isArray()
      .withMessage('Related items must be an array')
  ],
  StakeholderController.submitFeedback
);

/**
 * @route   GET /api/v1/stakeholders/feedback
 * @desc    Get feedback with filtering and pagination
 * @access  All authenticated users
 */
router.get('/feedback',
  [
    query('page')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Page must be a positive integer'),
    query('limit')
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage('Limit must be between 1 and 100'),
    query('category')
      .optional()
      .isIn(['feature-request', 'bug-report', 'improvement', 'complaint', 'praise', 'general'])
      .withMessage('Invalid category'),
    query('priority')
      .optional()
      .isIn(['low', 'medium', 'high', 'critical'])
      .withMessage('Invalid priority'),
    query('status')
      .optional()
      .isIn(['submitted', 'reviewed', 'in-progress', 'resolved', 'rejected'])
      .withMessage('Invalid status'),
    query('author')
      .optional()
      .isMongoId()
      .withMessage('Valid author ID required'),
    query('assignedTo')
      .optional()
      .isMongoId()
      .withMessage('Valid assignee ID required')
  ],
  StakeholderController.getFeedback
);

/**
 * @route   PUT /api/v1/stakeholders/feedback/:id
 * @desc    Update feedback status and resolution
 * @access  Scrum Master, Product Owner, Admin
 */
router.put('/feedback/:id',
  requireRole(['scrum-master', 'product-owner', 'admin']),
  [
    param('id')
      .isMongoId()
      .withMessage('Valid feedback ID required'),
    body('status')
      .optional()
      .isIn(['submitted', 'reviewed', 'in-progress', 'resolved', 'rejected'])
      .withMessage('Invalid status'),
    body('assignedTo')
      .optional()
      .isMongoId()
      .withMessage('Valid assignee ID required'),
    body('resolution.response')
      .optional()
      .isLength({ max: 1000 })
      .withMessage('Resolution response must be less than 1000 characters'),
    body('resolution.satisfactionRating')
      .optional()
      .isInt({ min: 1, max: 5 })
      .withMessage('Satisfaction rating must be between 1 and 5')
  ],
  StakeholderController.updateFeedback
);

// ============================================================================
// APPROVAL MANAGEMENT ROUTES
// ============================================================================

/**
 * @route   POST /api/v1/stakeholders/approvals
 * @desc    Create approval request
 * @access  Scrum Master, Product Owner, Admin
 */
router.post('/approvals',
  requireRole(['scrum-master', 'product-owner', 'admin']),
  [
    body('title')
      .notEmpty()
      .withMessage('Title is required')
      .isLength({ max: 200 })
      .withMessage('Title must be less than 200 characters'),
    body('description')
      .notEmpty()
      .withMessage('Description is required')
      .isLength({ max: 2000 })
      .withMessage('Description must be less than 2000 characters'),
    body('requestType')
      .isIn(['sprint-goal', 'release-plan', 'scope-change', 'budget-change', 'timeline-change', 'resource-allocation'])
      .withMessage('Invalid request type'),
    body('priority')
      .optional()
      .isIn(['low', 'medium', 'high', 'urgent'])
      .withMessage('Invalid priority level'),
    body('approvers')
      .isArray({ min: 1 })
      .withMessage('At least one approver is required'),
    body('approvers.*.stakeholder')
      .isMongoId()
      .withMessage('Valid stakeholder ID required for approver'),
    body('approvers.*.required')
      .optional()
      .isBoolean()
      .withMessage('Required field must be boolean'),
    body('deadline')
      .optional()
      .isISO8601()
      .withMessage('Valid deadline date required'),
    body('relatedProject')
      .optional()
      .isMongoId()
      .withMessage('Valid project ID required')
  ],
  StakeholderController.createApprovalRequest
);

/**
 * @route   PUT /api/v1/stakeholders/approvals/:id/respond
 * @desc    Respond to approval request
 * @access  All authenticated users (stakeholders)
 */
router.put('/approvals/:id/respond',
  [
    param('id')
      .isMongoId()
      .withMessage('Valid approval request ID required'),
    body('stakeholderId')
      .isMongoId()
      .withMessage('Valid stakeholder ID required'),
    body('decision')
      .isIn(['approved', 'rejected', 'delegated'])
      .withMessage('Decision must be approved, rejected, or delegated'),
    body('response')
      .optional()
      .isLength({ max: 1000 })
      .withMessage('Response must be less than 1000 characters'),
    body('delegatedTo')
      .optional()
      .isMongoId()
      .withMessage('Valid stakeholder ID required for delegation')
  ],
  StakeholderController.respondToApproval
);

// ============================================================================
// COMMUNICATION MANAGEMENT ROUTES
// ============================================================================

/**
 * @route   POST /api/v1/stakeholders/communications
 * @desc    Log communication with stakeholder
 * @access  All authenticated users
 */
router.post('/communications',
  [
    body('stakeholder')
      .isMongoId()
      .withMessage('Valid stakeholder ID required'),
    body('type')
      .isIn(['email', 'phone', 'meeting', 'presentation', 'demo', 'review', 'feedback-session'])
      .withMessage('Invalid communication type'),
    body('subject')
      .notEmpty()
      .withMessage('Subject is required')
      .isLength({ max: 200 })
      .withMessage('Subject must be less than 200 characters'),
    body('content')
      .optional()
      .isLength({ max: 5000 })
      .withMessage('Content must be less than 5000 characters'),
    body('participants')
      .optional()
      .isArray()
      .withMessage('Participants must be an array'),
    body('duration')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Duration must be a positive integer (minutes)'),
    body('scheduledAt')
      .optional()
      .isISO8601()
      .withMessage('Valid scheduled date required'),
    body('relatedProject')
      .optional()
      .isMongoId()
      .withMessage('Valid project ID required')
  ],
  StakeholderController.logCommunication
);

module.exports = router;
