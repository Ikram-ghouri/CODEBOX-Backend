const express = require('express');
const router = express.Router();
const productOwnerAccountabilityController = require('../controllers/productOwnerAccountabilityController');
const authMiddleware = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const { body, param, query } = require('express-validator');

/**
 * SCRUM Product Owner Accountability Routes
 * Implements comprehensive Product Owner role-specific API endpoints for SCRUM compliance
 * 
 * Route Structure:
 * - Core accountability profile management
 * - Product Backlog ownership and management
 * - Stakeholder communication and management
 * - Value maximization and business outcome tracking
 * - Development Team support and collaboration
 * - Product vision and strategy alignment
 * - Performance metrics and analytics
 */

// Apply authentication middleware to all routes
router.use(authMiddleware);

// Validation schemas
const backlogItemValidation = [
  body('itemId').isMongoId().withMessage('Valid item ID is required'),
  body('priority').optional().isInt({ min: 1 }).withMessage('Priority must be a positive integer'),
  body('businessValue').optional().isFloat({ min: 0 }).withMessage('Business value must be a positive number'),
  body('userValue').optional().isFloat({ min: 0 }).withMessage('User value must be a positive number'),
  body('effortEstimate').optional().isFloat({ min: 0 }).withMessage('Effort estimate must be a positive number')
];

const stakeholderValidation = [
  body('name').notEmpty().withMessage('Stakeholder name is required'),
  body('role').notEmpty().withMessage('Stakeholder role is required'),
  body('influence').optional().isIn(['low', 'medium', 'high']).withMessage('Invalid influence level'),
  body('interest').optional().isIn(['low', 'medium', 'high']).withMessage('Invalid interest level')
];

const communicationActivityValidation = [
  body('type').isIn(['meeting', 'email', 'documentation', 'presentation']).withMessage('Invalid communication type'),
  body('duration').optional().isInt({ min: 1 }).withMessage('Duration must be a positive number'),
  body('effectiveness').optional().isFloat({ min: 1, max: 10 }).withMessage('Effectiveness must be between 1 and 10')
];

const clarificationRequestValidation = [
  body('fromTeamMember').isMongoId().withMessage('Valid team member ID is required'),
  body('question').notEmpty().withMessage('Question is required'),
  body('urgency').optional().isIn(['low', 'medium', 'high', 'critical']).withMessage('Invalid urgency level')
];

const businessMetricValidation = [
  body('name').notEmpty().withMessage('Metric name is required'),
  body('category').notEmpty().withMessage('Metric category is required'),
  body('baseline').optional().isFloat().withMessage('Baseline must be a number'),
  body('target').optional().isFloat().withMessage('Target must be a number')
];

const productVisionValidation = [
  body('statement').notEmpty().withMessage('Vision statement is required'),
  body('stakeholderBuyIn').optional().isFloat({ min: 0, max: 100 }).withMessage('Stakeholder buy-in must be between 0 and 100'),
  body('clarityScore').optional().isFloat({ min: 1, max: 10 }).withMessage('Clarity score must be between 1 and 10')
];

const createAccountabilityValidation = [
  body('productOwner').isMongoId().withMessage('Valid Product Owner ID is required'),
  body('project').isMongoId().withMessage('Valid project ID is required'),
  body('sprint').optional().isMongoId().withMessage('Sprint ID must be valid if provided')
];


// Core Product Owner Accountability Management Routes

/**
 * @route   POST /api/product-owner-accountability
 * @desc    Create new Product Owner accountability profile
 * @access  Private (Product Owner role required)
 * @body    { productOwner, project, sprint? }
 */
router.post('/', 
  requireRole(['product-owner', 'admin']),
  createAccountabilityValidation,
  productOwnerAccountabilityController.createProductOwnerAccountability
);

/**
 * @route   GET /api/product-owner-accountability/:id
 * @desc    Get Product Owner accountability profile by ID
 * @access  Private
 * @params  id: accountability profile ID
 */
router.get('/:id',
    param('id').isMongoId().withMessage('Valid accountability profile ID is required'),
  productOwnerAccountabilityController.getProductOwnerAccountability
);

/**
 * @route   GET /api/product-owner-accountability
 * @desc    Get all Product Owner accountability profiles with filtering
 * @access  Private
 * @query   productOwner?, project?, sprint?, page?, limit?, sortBy?, sortOrder?
 */
router.get('/',
  productOwnerAccountabilityController.getAllProductOwnerAccountabilities
);

// Product Backlog Ownership and Management Routes

/**
 * @route   POST /api/product-owner-accountability/:accountabilityId/backlog-items
 * @desc    Add backlog item to Product Owner's accountability
 * @access  Private (Product Owner role required)
 * @params  accountabilityId: accountability profile ID
 * @body    { itemId, priority?, businessValue, userValue, effortEstimate, dependencies?, acceptanceCriteria? }
 */
router.post('/:accountabilityId/backlog-items',
  requireRole(['product-owner', 'admin']),
  param('accountabilityId').isMongoId().withMessage('Valid accountability ID is required'),
  backlogItemValidation,
  productOwnerAccountabilityController.addBacklogItem
);

/**
 * @route   PUT /api/product-owner-accountability/:accountabilityId/backlog-items/:itemId/priority
 * @desc    Update backlog item priority
 * @access  Private (Product Owner role required)
 * @params  accountabilityId: accountability profile ID, itemId: backlog item ID
 * @body    { priority, rationale? }
 */
router.put('/:accountabilityId/backlog-items/:itemId/priority',
  requireRole(['product-owner', 'admin']),
  param('accountabilityId').isMongoId().withMessage('Valid accountability ID is required'),
  param('itemId').isMongoId().withMessage('Valid item ID is required'),
  body('priority').isInt({ min: 1 }).withMessage('Priority must be a positive integer'),
  body('rationale').optional().isLength({ max: 1000 }).withMessage('Rationale must be 1000 characters or less'),
  productOwnerAccountabilityController.updateItemPriority
);

/**
 * @route   GET /api/product-owner-accountability/:accountabilityId/backlog-health
 * @desc    Get backlog health summary
 * @access  Private
 * @params  accountabilityId: accountability profile ID
 */
router.get('/:accountabilityId/backlog-health',
  param('accountabilityId').isMongoId().withMessage('Valid accountability ID is required'),
  productOwnerAccountabilityController.getBacklogHealthSummary
);

// Stakeholder Communication and Management Routes

/**
 * @route   POST /api/product-owner-accountability/:accountabilityId/stakeholders
 * @desc    Add stakeholder
 * @access  Private (Product Owner role required)
 * @params  accountabilityId: accountability profile ID
 * @body    { stakeholderId, role, influence?, interest?, communicationPreference?, frequency?, satisfactionScore? }
 */
router.post('/:accountabilityId/stakeholders',
  requireRole(['product-owner', 'admin']),
  param('accountabilityId').isMongoId().withMessage('Valid accountability ID is required'),
  stakeholderValidation,
  productOwnerAccountabilityController.addStakeholder
);

/**
 * @route   POST /api/product-owner-accountability/:accountabilityId/communication-activities
 * @desc    Record communication activity
 * @access  Private (Product Owner role required)
 * @params  accountabilityId: accountability profile ID
 * @body    { type, participants?, duration, agenda?, outcomes?, actionItems?, feedbackReceived?, effectiveness? }
 */
router.post('/:accountabilityId/communication-activities',
  requireRole(['product-owner', 'admin']),
  param('accountabilityId').isMongoId().withMessage('Valid accountability ID is required'),
  communicationActivityValidation,
  productOwnerAccountabilityController.recordCommunicationActivity
);

/**
 * @route   GET /api/product-owner-accountability/:accountabilityId/stakeholder-engagement
 * @desc    Get stakeholder engagement summary
 * @access  Private
 * @params  accountabilityId: accountability profile ID
 */
router.get('/:accountabilityId/stakeholder-engagement',
  param('accountabilityId').isMongoId().withMessage('Valid accountability ID is required'),
  productOwnerAccountabilityController.getStakeholderEngagementSummary
);

// Development Team Support and Collaboration Routes

/**
 * @route   POST /api/product-owner-accountability/:accountabilityId/clarification-requests
 * @desc    Add clarification request from Development Team
 * @access  Private (Development Team members)
 * @params  accountabilityId: accountability profile ID
 * @body    { fromTeamMember, relatedItem?, question, urgency? }
 */
router.post('/:accountabilityId/clarification-requests',
  param('accountabilityId').isMongoId().withMessage('Valid accountability ID is required'),
  clarificationRequestValidation,
  productOwnerAccountabilityController.addClarificationRequest
);

/**
 * @route   PUT /api/product-owner-accountability/:accountabilityId/clarification-requests/:requestId/response
 * @desc    Respond to clarification request
 * @access  Private (Product Owner role required)
 * @params  accountabilityId: accountability profile ID, requestId: request ID
 * @body    { response, resolution?, followUpRequired? }
 */
router.put('/:accountabilityId/clarification-requests/:requestId/response',
  requireRole(['product-owner', 'admin']),
  param('accountabilityId').isMongoId().withMessage('Valid accountability ID is required'),
  param('requestId').isMongoId().withMessage('Valid request ID is required'),
  body('response').isLength({ max: 2000 }).withMessage('Response must be 2000 characters or less'),
  body('resolution').optional().isIn(['answered', 'escalated', 'deferred', 'requires-refinement']).withMessage('Invalid resolution status'),
  body('followUpRequired').optional().isBoolean().withMessage('Follow up required must be a boolean'),
  productOwnerAccountabilityController.respondToClarification
);

// Value Maximization and Business Outcome Tracking Routes

/**
 * @route   POST /api/product-owner-accountability/:accountabilityId/business-metrics
 * @desc    Add business metric for value tracking
 * @access  Private (Product Owner role required)
 * @params  accountabilityId: accountability profile ID
 * @body    { name, description?, category, baseline, target, measurementFrequency? }
 */
router.post('/:accountabilityId/business-metrics',
  requireRole(['product-owner', 'admin']),
  param('accountabilityId').isMongoId().withMessage('Valid accountability ID is required'),
  businessMetricValidation,
  productOwnerAccountabilityController.addBusinessMetric
);

/**
 * @route   GET /api/product-owner-accountability/value-trends/:projectId
 * @desc    Get value delivery trends for project
 * @access  Private
 * @params  projectId: project ID
 * @query   days?: number of days for trend analysis (default 30)
 */
router.get('/value-trends/:projectId',
  param('projectId').isMongoId().withMessage('Valid project ID is required'),
  query('days').optional().isInt({ min: 1, max: 365 }).withMessage('Days must be between 1 and 365'),
  productOwnerAccountabilityController.getValueTrends
);

// Product Vision and Strategy Alignment Routes

/**
 * @route   PUT /api/product-owner-accountability/:accountabilityId/product-vision
 * @desc    Update product vision
 * @access  Private (Product Owner role required)
 * @params  accountabilityId: accountability profile ID
 * @body    { statement, stakeholderBuyIn?, clarityScore? }
 */
router.put('/:accountabilityId/product-vision',
  requireRole(['product-owner', 'admin']),
  param('accountabilityId').isMongoId().withMessage('Valid accountability ID is required'),
  productVisionValidation,
  productOwnerAccountabilityController.updateProductVision
);

// Performance Metrics and Analytics Routes

/**
 * @route   PUT /api/product-owner-accountability/:accountabilityId/performance-metrics
 * @desc    Update performance metrics
 * @access  Private (Product Owner role required)
 * @params  accountabilityId: accountability profile ID
 * @body    { backlogManagement?, stakeholderManagement?, valueDelivery?, teamSupport? }
 */
router.put('/:accountabilityId/performance-metrics',
  requireRole(['product-owner', 'admin']),
  param('accountabilityId').isMongoId().withMessage('Valid accountability ID is required'),
  body('backlogManagement').optional().isObject().withMessage('Backlog management must be an object'),
  body('stakeholderManagement').optional().isObject().withMessage('Stakeholder management must be an object'),
  body('valueDelivery').optional().isObject().withMessage('Value delivery must be an object'),
  body('teamSupport').optional().isObject().withMessage('Team support must be an object'),
  productOwnerAccountabilityController.updatePerformanceMetrics
);

/**
 * @route   GET /api/product-owner-accountability/metrics/:productOwnerId
 * @desc    Get Product Owner performance metrics
 * @access  Private
 * @params  productOwnerId: Product Owner user ID
 */
router.get('/metrics/:productOwnerId',
  param('productOwnerId').isMongoId().withMessage('Valid Product Owner ID is required'),
  productOwnerAccountabilityController.getProductOwnerMetrics
);

/**
 * @route   GET /api/product-owner-accountability/metrics/:productOwnerId/:projectId
 * @desc    Get Product Owner performance metrics for specific project
 * @access  Private
 * @params  productOwnerId: Product Owner user ID, projectId: project ID
 */
router.get('/metrics/:productOwnerId/:projectId',
  param('productOwnerId').isMongoId().withMessage('Valid Product Owner ID is required'),
  param('projectId').isMongoId().withMessage('Valid project ID is required'),
  productOwnerAccountabilityController.getProductOwnerMetrics
);

// Utility and Report Routes

/**
 * @route   GET /api/product-owner-accountability/:accountabilityId/accountability-summary
 * @desc    Get overall accountability summary
 * @access  Private
 * @params  accountabilityId: accountability profile ID
 */
router.get('/:accountabilityId/accountability-summary',
  param('accountabilityId').isMongoId().withMessage('Valid accountability ID is required'),
  productOwnerAccountabilityController.getAccountabilitySummary
);

/**
 * @route   GET /api/product-owner-accountability/:accountabilityId/decision-log
 * @desc    Get prioritization decision log
 * @access  Private
 * @params  accountabilityId: accountability profile ID
 */
router.get('/:accountabilityId/decision-log',
  param('accountabilityId').isMongoId().withMessage('Valid accountability ID is required'),
  productOwnerAccountabilityController.getDecisionLog
);

/**
 * @route   GET /api/product-owner-accountability/:accountabilityId/team-support-dashboard
 * @desc    Get Development Team support dashboard
 * @access  Private
 * @params  accountabilityId: accountability profile ID
 */
router.get('/:accountabilityId/team-support-dashboard',
  param('accountabilityId').isMongoId().withMessage('Valid accountability ID is required'),
  productOwnerAccountabilityController.getTeamSupportDashboard
);

/**
 * @route   GET /api/product-owner-accountability/health-check
 * @desc    Health check endpoint for Product Owner accountability service
 * @access  Public
 */
router.get('/health-check', (req, res) => {
  res.json({
    success: true,
    message: 'Product Owner Accountability Service is operational',
    timestamp: new Date().toISOString(),
    features: [
      'Product Backlog Ownership and Management',
      'Stakeholder Communication and Management',
      'Value Maximization and Business Outcome Tracking',
      'Development Team Support and Collaboration',
      'Product Vision and Strategy Alignment',
      'Performance Metrics and Analytics'
    ]
  });
});

module.exports = router;
