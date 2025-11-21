const express = require('express');
const router = express.Router();
const productGoalController = require('../controllers/productGoalController');
const { authMiddleware } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const { body, param, query, validationResult } = require('express-validator');

// Validation middleware
const validateProductGoal = [
  body('title').notEmpty().trim().isLength({ min: 3, max: 200 }).withMessage('Title must be 3-200 characters'),
  body('description').notEmpty().trim().isLength({ max: 2000 }).withMessage('Description cannot exceed 2000 characters'),
  body('vision').notEmpty().trim().isLength({ max: 1000 }).withMessage('Vision cannot exceed 1000 characters'),
  body('project').isMongoId().withMessage('Invalid project ID'),
  body('valueProposition').notEmpty().trim().isLength({ max: 500 }).withMessage('Value proposition cannot exceed 500 characters'),
  body('targetAudience.primary').notEmpty().trim().withMessage('Primary target audience is required'),
  body('startDate').isISO8601().withMessage('Invalid start date'),
  body('targetDate').isISO8601().withMessage('Invalid target date')
];

const validateFeedback = [
  body('feedback').notEmpty().trim().isLength({ min: 10, max: 1000 }).withMessage('Feedback must be 10-1000 characters'),
  body('category').isIn(['vision', 'scope', 'timeline', 'value', 'concerns', 'approval']).withMessage('Invalid feedback category'),
  body('priority').optional().isIn(['low', 'medium', 'high', 'critical']).withMessage('Invalid priority')
];

const validateMilestone = [
  body('title').notEmpty().trim().isLength({ min: 3, max: 200 }).withMessage('Title must be 3-200 characters'),
  body('description').optional().trim().isLength({ max: 1000 }).withMessage('Description cannot exceed 1000 characters'),
  body('targetDate').isISO8601().withMessage('Invalid target date'),
  body('criteria').optional().isArray().withMessage('Criteria must be an array')
];

/**
 * @route   POST /api/product-goals
 * @desc    Create a new Product Goal
 * @access  Private (Product Owner, Scrum Master)
 */
router.post('/',
  authMiddleware,
  requireRole(['product_owner', 'scrum_master']),
  validateProductGoal,
  productGoalController.createProductGoal
);

/**
 * @route   GET /api/product-goals/project/:projectId
 * @desc    Get all Product Goals for a project
 * @access  Private
 */
router.get('/project/:projectId',
  authMiddleware,
  [
    param('projectId').isMongoId().withMessage('Invalid project ID'),
    query('status').optional().isIn(['draft', 'approved', 'active', 'on-hold', 'completed', 'cancelled']).withMessage('Invalid status'),
    query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100')
  ],
  productGoalController.getProductGoalsByProject
);

/**
 * @route   GET /api/product-goals/overdue
 * @desc    Get overdue Product Goals
 * @access  Private (Product Owner, Scrum Master)
 */
router.get('/overdue',
  authMiddleware,
  requireRole(['product_owner', 'scrum_master', 'team_lead', 'project_manager']),
  [query('projectId').optional().isMongoId().withMessage('Invalid project ID')],
  productGoalController.getOverdueGoals
);

/**
 * @route   GET /api/product-goals/:id
 * @desc    Get Product Goal by ID
 * @access  Private
 */
router.get('/:id',
  authMiddleware,
  [param('id').isMongoId().withMessage('Invalid goal ID')],
  productGoalController.getProductGoalById
);

/**
 * @route   GET /api/product-goals/:id/dashboard
 * @desc    Get Product Goal dashboard metrics
 * @access  Private
 */
router.get('/:id/dashboard',
  authMiddleware,
  [param('id').isMongoId().withMessage('Invalid goal ID')],
  productGoalController.getGoalDashboard
);

/**
 * @route   PUT /api/product-goals/:id
 * @desc    Update Product Goal
 * @access  Private (Product Owner, Scrum Master)
 */
router.put('/:id',
  authMiddleware,
  requireRole(['product_owner', 'scrum_master']),
  [
    param('id').isMongoId().withMessage('Invalid goal ID'),
    body('title').optional().trim().isLength({ min: 3, max: 200 }).withMessage('Title must be 3-200 characters'),
    body('description').optional().trim().isLength({ max: 2000 }).withMessage('Description cannot exceed 2000 characters'),
    body('vision').optional().trim().isLength({ max: 1000 }).withMessage('Vision cannot exceed 1000 characters'),
    body('valueProposition').optional().trim().isLength({ max: 500 }).withMessage('Value proposition cannot exceed 500 characters'),
    body('targetDate').optional().isISO8601().withMessage('Invalid target date')
  ],
  productGoalController.updateProductGoal
);

/**
 * @route   PUT /api/product-goals/:id/status
 * @desc    Update Product Goal status
 * @access  Private (Product Owner)
 */
router.put('/:id/status',
  authMiddleware,
  requireRole(['product_owner']),
  [
    param('id').isMongoId().withMessage('Invalid goal ID'),
    body('status').isIn(['draft', 'approved', 'active', 'on-hold', 'completed', 'cancelled']).withMessage('Invalid status')
  ],
  productGoalController.updateGoalStatus
);

/**
 * @route   POST /api/product-goals/:id/feedback
 * @desc    Add stakeholder feedback
 * @access  Private (Stakeholders)
 */
router.post('/:id/feedback',
  authMiddleware,
  [
    param('id').isMongoId().withMessage('Invalid goal ID'),
    ...validateFeedback
  ],
  productGoalController.addStakeholderFeedback
);

/**
 * @route   PUT /api/product-goals/:id/metrics/:metricName
 * @desc    Update metric value
 * @access  Private (Product Owner, Team Members)
 */
router.put('/:id/metrics/:metricName',
  authMiddleware,
  [
    param('id').isMongoId().withMessage('Invalid goal ID'),
    param('metricName').notEmpty().trim().withMessage('Metric name is required'),
    body('value').isNumeric().withMessage('Value must be numeric'),
    body('notes').optional().trim().isLength({ max: 500 }).withMessage('Notes cannot exceed 500 characters')
  ],
  productGoalController.updateMetricValue
);

/**
 * @route   POST /api/product-goals/:id/milestones
 * @desc    Add milestone to Product Goal
 * @access  Private (Product Owner, Scrum Master)
 */
router.post('/:id/milestones',
  authMiddleware,
  requireRole(['product_owner', 'scrum_master']),
  [
    param('id').isMongoId().withMessage('Invalid goal ID'),
    ...validateMilestone
  ],
  productGoalController.addMilestone
);

/**
 * @route   PUT /api/product-goals/:id/milestones/:milestoneIndex/complete
 * @desc    Complete milestone
 * @access  Private (Product Owner, Team Members)
 */
router.put('/:id/milestones/:milestoneIndex/complete',
  authMiddleware,
  [
    param('id').isMongoId().withMessage('Invalid goal ID'),
    param('milestoneIndex').isInt({ min: 0 }).withMessage('Invalid milestone index')
  ],
  productGoalController.completeMilestone
);

/**
 * @route   DELETE /api/product-goals/:id
 * @desc    Delete Product Goal
 * @access  Private (Product Owner)
 */
router.delete('/:id',
  authMiddleware,
  requireRole(['product_owner']),
  [param('id').isMongoId().withMessage('Invalid goal ID')],
  productGoalController.deleteProductGoal
);

module.exports = router;