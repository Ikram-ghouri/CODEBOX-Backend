const express = require('express');
const router = express.Router();
const productIncrementController = require('../controllers/productIncrementController');
const { authMiddleware } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const { body, param, query, validationResult } = require('express-validator');

// Validation middleware
const validateProductIncrement = [
  body('title').notEmpty().trim().isLength({ min: 3, max: 200 }).withMessage('Title must be 3-200 characters'),
  body('description').notEmpty().trim().isLength({ max: 2000 }).withMessage('Description cannot exceed 2000 characters'),
  body('sprint').isMongoId().withMessage('Invalid sprint ID'),
  body('project').isMongoId().withMessage('Invalid project ID'),
  body('productGoal').isMongoId().withMessage('Invalid product goal ID'),
  body('businessValue').optional().isNumeric().withMessage('Business value must be numeric')
];

const validateDoDUpdate = [
  body('criteriaId').notEmpty().withMessage('Criteria ID is required'),
  body('isMet').isBoolean().withMessage('isMet must be boolean'),
  body('evidence').optional().trim().isLength({ max: 500 }).withMessage('Evidence cannot exceed 500 characters'),
  body('notes').optional().trim().isLength({ max: 500 }).withMessage('Notes cannot exceed 500 characters')
];

const validateFeedback = [
  body('feedback').notEmpty().trim().isLength({ min: 10, max: 1000 }).withMessage('Feedback must be 10-1000 characters'),
  body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1 and 5'),
  body('category').optional().isIn(['functionality', 'usability', 'performance', 'design', 'value', 'other']).withMessage('Invalid category')
];

/**
 * @route   POST /api/product-increments
 * @desc    Create a new Product Increment
 * @access  Private (Scrum Master, Product Owner, Team Lead)
 */
router.post('/',
  authMiddleware,
  requireRole(['scrum_master', 'product_owner', 'team_lead']),
  validateProductIncrement,
  productIncrementController.createProductIncrement
);

/**
 * @route   GET /api/product-increments/project/:projectId
 * @desc    Get all Product Increments for a project
 * @access  Private
 */
router.get('/project/:projectId',
  authMiddleware,
  [
    param('projectId').isMongoId().withMessage('Invalid project ID'),
    query('status').optional().isIn(['in-progress', 'ready-for-review', 'reviewed', 'accepted', 'rejected', 'shipped']).withMessage('Invalid status'),
    query('sprint').optional().isMongoId().withMessage('Invalid sprint ID'),
    query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100')
  ],
  productIncrementController.getProductIncrementsByProject
);

/**
 * @route   GET /api/product-increments/shippable/:projectId
 * @desc    Get potentially shippable increments
 * @access  Private (Product Owner, Stakeholders)
 */
router.get('/shippable/:projectId',
  authMiddleware,
  requireRole(['product_owner', 'scrum_master', 'team_lead', 'project_manager']),
  [param('projectId').isMongoId().withMessage('Invalid project ID')],
  productIncrementController.getShippableIncrements
);

/**
 * @route   GET /api/product-increments/:id
 * @desc    Get Product Increment by ID
 * @access  Private
 */
router.get('/:id',
  authMiddleware,
  [param('id').isMongoId().withMessage('Invalid increment ID')],
  productIncrementController.getProductIncrementById
);

/**
 * @route   PUT /api/product-increments/:id/dod-criteria
 * @desc    Update Definition of Done criteria
 * @access  Private (Team Members)
 */
router.put('/:id/dod-criteria',
  authMiddleware,
  [
    param('id').isMongoId().withMessage('Invalid increment ID'),
    ...validateDoDUpdate
  ],
  productIncrementController.updateDoDCriteria
);

/**
 * @route   PUT /api/product-increments/:id/mark-shippable
 * @desc    Mark increment as potentially shippable
 * @access  Private (Product Owner, Scrum Master)
 */
router.put('/:id/mark-shippable',
  authMiddleware,
  requireRole(['product_owner', 'scrum_master']),
  [param('id').isMongoId().withMessage('Invalid increment ID')],
  productIncrementController.markAsPotentiallyShippable
);

/**
 * @route   POST /api/product-increments/:id/feedback
 * @desc    Add stakeholder feedback
 * @access  Private (Stakeholders, Product Owner)
 */
router.post('/:id/feedback',
  authMiddleware,
  [
    param('id').isMongoId().withMessage('Invalid increment ID'),
    ...validateFeedback
  ],
  productIncrementController.addStakeholderFeedback
);

/**
 * @route   PUT /api/product-increments/:id/status
 * @desc    Update increment status
 * @access  Private (Product Owner, Scrum Master)
 */
router.put('/:id/status',
  authMiddleware,
  requireRole(['product_owner', 'scrum_master']),
  [
    param('id').isMongoId().withMessage('Invalid increment ID'),
    body('status').isIn(['in-progress', 'ready-for-review', 'reviewed', 'accepted', 'rejected', 'shipped']).withMessage('Invalid status'),
    body('rejectionReason').optional().trim().isLength({ max: 1000 }).withMessage('Rejection reason cannot exceed 1000 characters')
  ],
  productIncrementController.updateIncrementStatus
);

/**
 * @route   GET /api/product-increments/:id/metrics
 * @desc    Get increment metrics and analytics
 * @access  Private
 */
router.get('/:id/metrics',
  authMiddleware,
  [param('id').isMongoId().withMessage('Invalid increment ID')],
  productIncrementController.getIncrementMetrics
);

/**
 * @route   DELETE /api/product-increments/:id
 * @desc    Delete Product Increment
 * @access  Private (Scrum Master, Product Owner)
 */
router.delete('/:id',
  authMiddleware,
  requireRole(['scrum_master', 'product_owner']),
  [param('id').isMongoId().withMessage('Invalid increment ID')],
  productIncrementController.deleteProductIncrement
);

module.exports = router;