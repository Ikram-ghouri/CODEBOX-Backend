const express = require('express');
const { body, param, query } = require('express-validator');
const authMiddleware = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const { checkOperationPermission } = require('../middleware/projectAccessControl');
const rateLimiter = require('../middleware/rateLimiter');
const RiskController = require('../controllers/riskController');

const router = express.Router();

/**
 * Risk Management Routes
 * All routes require authentication and appropriate role permissions
 */

// Apply authentication middleware to all routes
router.use(authMiddleware);

// ============================================================================
// RISK CRUD ROUTES
// ============================================================================

/**
 * @route   POST /api/v1/risks
 * @desc    Create a new risk
 * @access  Scrum Master, Product Owner, Team Lead, Admin
 */
router.post('/',
  requireRole(['scrum-master', 'product-owner', 'team-lead', 'admin']),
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
    body('category')
      .isIn(['technical', 'operational', 'financial', 'strategic', 'compliance', 'external', 'resource'])
      .withMessage('Invalid category'),
    body('type')
      .isIn(['project', 'product', 'process', 'organizational'])
      .withMessage('Invalid type'),
    body('project')
      .isMongoId()
      .withMessage('Valid project ID required'),
    body('sprint')
      .optional()
      .isMongoId()
      .withMessage('Valid sprint ID required'),
    body('epic')
      .optional()
      .isMongoId()
      .withMessage('Valid epic ID required'),
    body('source')
      .isIn(['internal', 'external', 'technical', 'business', 'regulatory'])
      .withMessage('Invalid source'),
    body('mitigationStrategy')
      .isIn(['avoid', 'mitigate', 'transfer', 'accept'])
      .withMessage('Invalid mitigation strategy'),
    body('phase')
      .isIn(['planning', 'development', 'testing', 'deployment', 'maintenance'])
      .withMessage('Invalid phase'),
    body('severity')
      .isIn(['low', 'medium', 'high', 'critical'])
      .withMessage('Invalid severity'),
    body('urgency')
      .isIn(['low', 'medium', 'high', 'urgent'])
      .withMessage('Invalid urgency'),
    body('assignedTo')
      .optional()
      .isMongoId()
      .withMessage('Valid user ID required for assignedTo'),
    body('targetResolutionDate')
      .optional()
      .isISO8601()
      .withMessage('Valid target resolution date required'),
    body('assessment.probability')
      .optional()
      .isIn(['very-low', 'low', 'medium', 'high', 'very-high'])
      .withMessage('Invalid probability'),
    body('assessment.impact')
      .optional()
      .isIn(['negligible', 'minor', 'moderate', 'major', 'catastrophic'])
      .withMessage('Invalid impact')
  ],
  rateLimiter.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 20 }),
  RiskController.createRisk
);

/**
 * @route   GET /api/v1/risks
 * @desc    Get all risks with filtering and pagination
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
    query('project')
      .optional()
      .isMongoId()
      .withMessage('Valid project ID required'),
    query('sprint')
      .optional()
      .isMongoId()
      .withMessage('Valid sprint ID required'),
    query('status')
      .optional()
      .isIn(['identified', 'assessed', 'mitigating', 'monitoring', 'escalated', 'closed', 'materialized'])
      .withMessage('Invalid status'),
    query('severity')
      .optional()
      .isIn(['low', 'medium', 'high', 'critical'])
      .withMessage('Invalid severity'),
    query('category')
      .optional()
      .isIn(['technical', 'operational', 'financial', 'strategic', 'compliance', 'external', 'resource'])
      .withMessage('Invalid category'),
    query('owner')
      .optional()
      .isMongoId()
      .withMessage('Valid owner ID required'),
    query('assignedTo')
      .optional()
      .isMongoId()
      .withMessage('Valid assignedTo ID required'),
    query('phase')
      .optional()
      .isIn(['planning', 'development', 'testing', 'deployment', 'maintenance'])
      .withMessage('Invalid phase'),
    query('sortBy')
      .optional()
      .isIn(['identifiedDate', 'title', 'severity', 'status', 'targetResolutionDate', 'riskScore'])
      .withMessage('Invalid sort field'),
    query('sortOrder')
      .optional()
      .isIn(['asc', 'desc'])
      .withMessage('Invalid sort order')
  ],
  rateLimiter.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 100 }),
  RiskController.getRisks
);

/**
 * @route   GET /api/v1/risks/analytics
 * @desc    Get risk analytics and insights
 * @access  Scrum Master, Product Owner, Team Lead, Admin
 */
router.get('/analytics',
  requireRole(['scrum-master', 'product-owner', 'team-lead', 'admin']),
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
  rateLimiter.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 50 }),
  RiskController.getRiskAnalytics
);

/**
 * @route   GET /api/v1/risks/attention
 * @desc    Get risks requiring immediate attention
 * @access  Scrum Master, Product Owner, Team Lead, Admin
 */
router.get('/attention',
  requireRole(['scrum-master', 'product-owner', 'team-lead', 'admin']),
  [
    query('projectId')
      .optional()
      .isMongoId()
      .withMessage('Valid project ID required')
  ],
  rateLimiter.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 50 }),
  RiskController.getRisksRequiringAttention
);

/**
 * @route   GET /api/v1/risks/export
 * @desc    Export risks data
 * @access  Scrum Master, Product Owner, Team Lead, Admin
 */
router.get('/export',
  requireRole(['scrum-master', 'product-owner', 'team-lead', 'admin']),
  [
    query('format')
      .optional()
      .isIn(['csv', 'json'])
      .withMessage('Format must be csv or json'),
    query('projectId')
      .optional()
      .isMongoId()
      .withMessage('Valid project ID required'),
    query('status')
      .optional()
      .isIn(['identified', 'assessed', 'mitigating', 'monitoring', 'escalated', 'closed', 'materialized'])
      .withMessage('Invalid status')
  ],
  rateLimiter.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 10 }),
  RiskController.exportRisks
);

/**
 * @route   GET /api/v1/risks/:id
 * @desc    Get risk by ID with detailed information
 * @access  All authenticated users
 */
router.get('/:id',
  [
    param('id')
      .isMongoId()
      .withMessage('Valid risk ID required')
  ],
  rateLimiter.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 100 }),
  RiskController.getRiskById
);

/**
 * @route   PUT /api/v1/risks/:id
 * @desc    Update risk information
 * @access  Risk Owner, Assignee, Scrum Master, Admin
 */
router.put('/:id',
  requireRole(['scrum-master', 'product-owner', 'team-lead', 'admin']),
  [
    param('id')
      .isMongoId()
      .withMessage('Valid risk ID required'),
    body('title')
      .optional()
      .isLength({ max: 200 })
      .withMessage('Title must be less than 200 characters'),
    body('description')
      .optional()
      .isLength({ max: 2000 })
      .withMessage('Description must be less than 2000 characters'),
    body('status')
      .optional()
      .isIn(['identified', 'assessed', 'mitigating', 'monitoring', 'escalated', 'closed', 'materialized'])
      .withMessage('Invalid status'),
    body('severity')
      .optional()
      .isIn(['low', 'medium', 'high', 'critical'])
      .withMessage('Invalid severity'),
    body('urgency')
      .optional()
      .isIn(['low', 'medium', 'high', 'urgent'])
      .withMessage('Invalid urgency'),
    body('assignedTo')
      .optional()
      .isMongoId()
      .withMessage('Valid user ID required'),
    body('targetResolutionDate')
      .optional()
      .isISO8601()
      .withMessage('Valid target resolution date required')
  ],
  rateLimiter.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 50 }),
  RiskController.updateRisk
);

/**
 * @route   DELETE /api/v1/risks/:id
 * @desc    Archive risk (soft delete)
 * @access  Risk Owner, Scrum Master, Admin
 */
router.delete('/:id',
  requireRole(['scrum-master', 'admin']),
  [
    param('id')
      .isMongoId()
      .withMessage('Valid risk ID required')
  ],
  rateLimiter.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 20 }),
  RiskController.deleteRisk
);

// ============================================================================
// RISK ASSESSMENT ROUTES
// ============================================================================

/**
 * @route   POST /api/v1/risks/:id/assess
 * @desc    Assess or reassess risk
 * @access  Risk Owner, Assignee, Scrum Master, Admin
 */
router.post('/:id/assess',
  requireRole(['scrum-master', 'product-owner', 'team-lead', 'admin']),
  [
    param('id')
      .isMongoId()
      .withMessage('Valid risk ID required'),
    body('probability')
      .isIn(['very-low', 'low', 'medium', 'high', 'very-high'])
      .withMessage('Invalid probability'),
    body('impact')
      .isIn(['negligible', 'minor', 'moderate', 'major', 'catastrophic'])
      .withMessage('Invalid impact'),
    body('methodology')
      .optional()
      .isIn(['qualitative', 'quantitative', 'semi-quantitative'])
      .withMessage('Invalid methodology'),
    body('confidence')
      .optional()
      .isIn(['low', 'medium', 'high'])
      .withMessage('Invalid confidence level'),
    body('rationale')
      .optional()
      .isLength({ max: 1000 })
      .withMessage('Rationale must be less than 1000 characters')
  ],
  rateLimiter.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 30 }),
  RiskController.assessRisk
);

// ============================================================================
// MITIGATION MANAGEMENT ROUTES
// ============================================================================

/**
 * @route   POST /api/v1/risks/:id/mitigations
 * @desc    Add mitigation action to risk
 * @access  Risk Owner, Assignee, Scrum Master, Admin
 */
router.post('/:id/mitigations',
  requireRole(['scrum-master', 'product-owner', 'team-lead', 'admin']),
  [
    param('id')
      .isMongoId()
      .withMessage('Valid risk ID required'),
    body('strategy')
      .isIn(['avoid', 'mitigate', 'transfer', 'accept'])
      .withMessage('Invalid mitigation strategy'),
    body('action')
      .notEmpty()
      .withMessage('Action is required')
      .isLength({ max: 500 })
      .withMessage('Action must be less than 500 characters'),
    body('description')
      .optional()
      .isLength({ max: 1000 })
      .withMessage('Description must be less than 1000 characters'),
    body('assignedTo')
      .isMongoId()
      .withMessage('Valid user ID required for assignedTo'),
    body('dueDate')
      .isISO8601()
      .withMessage('Valid due date required'),
    body('priority')
      .optional()
      .isIn(['low', 'medium', 'high', 'urgent'])
      .withMessage('Invalid priority'),
    body('effort.hours')
      .optional()
      .isNumeric()
      .withMessage('Effort hours must be numeric'),
    body('effort.cost')
      .optional()
      .isNumeric()
      .withMessage('Effort cost must be numeric')
  ],
  rateLimiter.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 30 }),
  RiskController.addMitigationAction
);

/**
 * @route   PUT /api/v1/risks/:id/mitigations/:actionId
 * @desc    Update mitigation action progress
 * @access  Action Assignee, Risk Owner, Scrum Master, Admin
 */
router.put('/:id/mitigations/:actionId',
  requireRole(['scrum-master', 'product-owner', 'team-lead', 'team-member', 'admin']),
  [
    param('id')
      .isMongoId()
      .withMessage('Valid risk ID required'),
    param('actionId')
      .isMongoId()
      .withMessage('Valid action ID required'),
    body('status')
      .optional()
      .isIn(['planned', 'in-progress', 'completed', 'cancelled', 'overdue'])
      .withMessage('Invalid status'),
    body('percentage')
      .optional()
      .isInt({ min: 0, max: 100 })
      .withMessage('Percentage must be between 0 and 100'),
    body('notes')
      .optional()
      .isLength({ max: 1000 })
      .withMessage('Notes must be less than 1000 characters'),
    body('effectiveness.actualReduction')
      .optional()
      .isInt({ min: 0, max: 100 })
      .withMessage('Actual reduction must be between 0 and 100')
  ],
  rateLimiter.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 50 }),
  RiskController.updateMitigationProgress
);

// ============================================================================
// ESCALATION ROUTES
// ============================================================================

/**
 * @route   POST /api/v1/risks/:id/escalate
 * @desc    Escalate risk to higher authority
 * @access  Risk Owner, Assignee, Scrum Master, Admin
 */
router.post('/:id/escalate',
  requireRole(['scrum-master', 'product-owner', 'team-lead', 'admin']),
  [
    param('id')
      .isMongoId()
      .withMessage('Valid risk ID required'),
    body('escalateTo')
      .isMongoId()
      .withMessage('Valid user ID required for escalateTo'),
    body('reason')
      .notEmpty()
      .withMessage('Escalation reason is required')
      .isLength({ max: 500 })
      .withMessage('Reason must be less than 500 characters'),
    body('level')
      .optional()
      .isInt({ min: 1, max: 5 })
      .withMessage('Escalation level must be between 1 and 5')
  ],
  rateLimiter.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 20 }),
  RiskController.escalateRisk
);

module.exports = router;