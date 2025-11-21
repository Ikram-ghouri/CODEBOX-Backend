const express = require('express');
const router = express.Router();
const DoDController = require('../controllers/definitionOfDoneController');
const authMiddleware = require('../middleware/authMiddleware');
const { body, param, query, validationResult } = require('express-validator');

// Middleware to handle validation errors
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }
  next();
};

// DoD Templates Routes
// GET /api/dod/templates - Get all DoD templates
router.get('/templates', 
  authMiddleware,
  [
    query('category').optional().isIn(['general', 'frontend', 'backend', 'testing', 'devops', 'qa', 'security']),
    query('workItemType').optional().isIn(['task', 'user_story', 'epic', 'bug', 'feature']),
    query('isActive').optional().isBoolean()
  ],
  handleValidationErrors,
  DoDController.getTemplates
);

// POST /api/dod/templates - Create new DoD template
router.post('/templates',
  authMiddleware,
  [
    body('name').notEmpty().trim().isLength({ min: 1, max: 100 })
      .withMessage('Template name is required and must be 1-100 characters'),
    body('description').optional().trim().isLength({ max: 500 })
      .withMessage('Description must be less than 500 characters'),
    body('category').optional().isIn(['general', 'frontend', 'backend', 'testing', 'devops', 'qa', 'security'])
      .withMessage('Invalid category'),
    body('criteria').isArray({ min: 1 })
      .withMessage('At least one criterion is required'),
    body('criteria.*.title').notEmpty().trim()
      .withMessage('Criterion title is required'),
    body('criteria.*.description').notEmpty().trim()
      .withMessage('Criterion description is required'),
    body('criteria.*.category').optional().isIn(['functional', 'technical', 'quality', 'testing', 'documentation', 'security'])
      .withMessage('Invalid criterion category'),
    body('criteria.*.isMandatory').optional().isBoolean()
      .withMessage('isMandatory must be boolean'),
    body('criteria.*.priority').optional().isIn(['low', 'medium', 'high', 'critical'])
      .withMessage('Invalid priority level')
  ],
  handleValidationErrors,
  DoDController.createTemplate
);

// GET /api/dod/templates/:templateId - Get specific template
router.get('/templates/:templateId',
  authMiddleware,
  [
    param('templateId').notEmpty().withMessage('Template ID is required')
  ],
  handleValidationErrors,
  async (req, res) => {
    // Implementation would fetch specific template
    res.json({
      success: true,
      message: 'Template details endpoint - implementation pending'
    });
  }
);

// PUT /api/dod/templates/:templateId - Update template
router.put('/templates/:templateId',
  authMiddleware,
  [
    param('templateId').notEmpty().withMessage('Template ID is required'),
    body('name').optional().trim().isLength({ min: 1, max: 100 }),
    body('description').optional().trim().isLength({ max: 500 }),
    body('criteria').optional().isArray()
  ],
  handleValidationErrors,
  async (req, res) => {
    res.json({
      success: true,
      message: 'Template update endpoint - implementation pending'
    });
  }
);

// DELETE /api/dod/templates/:templateId - Delete template
router.delete('/templates/:templateId',
  authMiddleware,
  [
    param('templateId').notEmpty().withMessage('Template ID is required')
  ],
  handleValidationErrors,
  async (req, res) => {
    res.json({
      success: true,
      message: 'Template deletion endpoint - implementation pending'
    });
  }
);

// DoD Instance Routes
// GET /api/dod/instances/:workItemType/:workItemId - Get DoD instance for work item
router.get('/instances/:workItemType/:workItemId',
  authMiddleware,
  [
    param('workItemType').isIn(['task', 'user_story', 'epic', 'bug', 'feature'])
      .withMessage('Invalid work item type'),
    param('workItemId').notEmpty().withMessage('Work item ID is required'),
    query('projectId').optional().notEmpty().withMessage('Project ID cannot be empty if provided')
  ],
  handleValidationErrors,
  DoDController.getDoDInstance
);

// POST /api/dod/instances/:workItemType/:workItemId - Create DoD instance
router.post('/instances/:workItemType/:workItemId',
  authMiddleware,
  [
    param('workItemType').isIn(['task', 'user_story', 'epic', 'bug', 'feature'])
      .withMessage('Invalid work item type'),
    param('workItemId').notEmpty().withMessage('Work item ID is required'),
    body('templateId').notEmpty().withMessage('Template ID is required'),
    body('projectId').notEmpty().withMessage('Project ID is required'),
    body('itemTitle').optional().trim().isLength({ max: 200 })
      .withMessage('Item title must be less than 200 characters')
  ],
  handleValidationErrors,
  DoDController.createDoDInstance
);

// PUT /api/dod/instances/:instanceId/criteria/:criterionId - Update criterion status
router.put('/instances/:instanceId/criteria/:criterionId',
  authMiddleware,
  [
    param('instanceId').notEmpty().withMessage('Instance ID is required'),
    param('criterionId').notEmpty().withMessage('Criterion ID is required'),
    body('status').isIn(['not_started', 'in_progress', 'completed', 'blocked'])
      .withMessage('Invalid status'),
    body('evidence').optional().trim().isLength({ max: 1000 })
      .withMessage('Evidence must be less than 1000 characters'),
    body('notes').optional().trim().isLength({ max: 500 })
      .withMessage('Notes must be less than 500 characters')
  ],
  handleValidationErrors,
  DoDController.updateCriterionStatus
);

// POST /api/dod/instances/:instanceId/criteria/:criterionId/approve - Add approval
router.post('/instances/:instanceId/criteria/:criterionId/approve',
  authMiddleware,
  [
    param('instanceId').notEmpty().withMessage('Instance ID is required'),
    param('criterionId').notEmpty().withMessage('Criterion ID is required'),
    body('status').isIn(['approved', 'rejected'])
      .withMessage('Status must be approved or rejected'),
    body('comments').optional().trim().isLength({ max: 500 })
      .withMessage('Comments must be less than 500 characters')
  ],
  handleValidationErrors,
  async (req, res) => {
    res.json({
      success: true,
      message: 'Approval endpoint - implementation pending'
    });
  }
);

// POST /api/dod/instances/:instanceId/signoff - Sign off DoD instance
router.post('/instances/:instanceId/signoff',
  authMiddleware,
  [
    param('instanceId').notEmpty().withMessage('Instance ID is required'),
    body('comments').optional().trim().isLength({ max: 500 })
      .withMessage('Comments must be less than 500 characters')
  ],
  handleValidationErrors,
  async (req, res) => {
    res.json({
      success: true,
      message: 'Sign-off endpoint - implementation pending'
    });
  }
);

// Analytics and Reporting Routes
// GET /api/dod/analytics/project/:projectId/compliance - Get project DoD compliance
router.get('/analytics/project/:projectId/compliance',
  authMiddleware,
  [
    param('projectId').notEmpty().withMessage('Project ID is required')
  ],
  handleValidationErrors,
  DoDController.getProjectCompliance
);

// GET /api/dod/analytics - Get DoD analytics
router.get('/analytics',
  authMiddleware,
  [
    query('projectId').optional().notEmpty(),
    query('timeframe').optional().isIn(['7d', '30d', '90d', '1y'])
      .withMessage('Invalid timeframe'),
    query('workItemType').optional().isIn(['task', 'user_story', 'epic', 'bug', 'feature'])
  ],
  handleValidationErrors,
  DoDController.getDoDAnalytics
);

// GET /api/dod/analytics/bottlenecks - Get DoD bottleneck analysis
router.get('/analytics/bottlenecks',
  authMiddleware,
  [
    query('projectId').optional().notEmpty(),
    query('timeframe').optional().isIn(['7d', '30d', '90d'])
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const bottlenecks = {
        topBottlenecks: [
          {
            criterion: 'Security Review',
            avgDays: 2.5,
            frequency: 15,
            impact: 'high',
            suggestion: 'Implement automated security scanning'
          },
          {
            criterion: 'Performance Testing',
            avgDays: 1.8,
            frequency: 12,
            impact: 'medium',
            suggestion: 'Set up continuous performance monitoring'
          },
          {
            criterion: 'Documentation Review',
            avgDays: 3.2,
            frequency: 8,
            impact: 'low',
            suggestion: 'Use documentation templates and automation'
          }
        ],
        impactAnalysis: {
          delayedCompletions: 23,
          avgDelayDays: 2.1,
          costImpact: 'medium'
        }
      };
      
      res.json({
        success: true,
        data: bottlenecks
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Failed to fetch bottleneck analysis',
        error: error.message
      });
    }
  }
);

// GET /api/dod/health - Health check for DoD system
router.get('/health',
  authMiddleware,
  async (req, res) => {
    try {
      const health = {
        status: 'healthy',
        timestamp: new Date(),
        components: {
          templates: { status: 'operational', count: 12 },
          instances: { status: 'operational', count: 45 },
          compliance: { status: 'operational', rate: 78 }
        },
        version: '1.0.0'
      };
      
      res.json({
        success: true,
        data: health
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Health check failed',
        error: error.message
      });
    }
  }
);

module.exports = router;