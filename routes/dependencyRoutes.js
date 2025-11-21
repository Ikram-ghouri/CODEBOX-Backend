const express = require('express');
const router = express.Router();
const { body, param, query } = require('express-validator');
const dependencyController = require('../controllers/dependencyController');
const { checkOperationPermission } = require('../middleware/projectAccessControl');
const authMiddleware = require('../middleware/authMiddleware');
const { generalLimiter, apiLimiter } = require('../middleware/rateLimiter');
const { dependencyTypes, dependencyStatus, criticality, workItemTypes } = require('../models/dependency');

// Apply authentication to all routes
router.use(authMiddleware);

// Validation schemas
const createDependencyValidation = [
  body('title')
    .notEmpty()
    .withMessage('Title is required')
    .isLength({ min: 3, max: 200 })
    .withMessage('Title must be between 3 and 200 characters'),
  
  body('description')
    .optional()
    .isLength({ max: 1000 })
    .withMessage('Description cannot exceed 1000 characters'),
  
  body('type')
    .optional()
    .isIn(Object.values(dependencyTypes))
    .withMessage('Invalid dependency type'),
  
  body('source.itemType')
    .notEmpty()
    .withMessage('Source item type is required')
    .isIn(Object.values(workItemTypes))
    .withMessage('Invalid source item type'),
  
  body('source.itemId')
    .notEmpty()
    .withMessage('Source item ID is required')
    .isMongoId()
    .withMessage('Invalid source item ID'),
  
  body('target.itemType')
    .notEmpty()
    .withMessage('Target item type is required')
    .isIn(Object.values(workItemTypes))
    .withMessage('Invalid target item type'),
  
  body('target.itemId')
    .notEmpty()
    .withMessage('Target item ID is required')
    .isMongoId()
    .withMessage('Invalid target item ID'),
  
  body('criticality')
    .optional()
    .isIn(Object.values(criticality))
    .withMessage('Invalid criticality level'),
  
  body('lag')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Lag must be a non-negative integer'),
  
  body('leadTime')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Lead time must be a non-negative integer'),
  
  body('impactAssessment.delayRisk')
    .optional()
    .isIn(Object.values(criticality))
    .withMessage('Invalid delay risk level'),
  
  body('impactAssessment.costImpact')
    .optional()
    .isIn(['none', 'low', 'medium', 'high', 'severe'])
    .withMessage('Invalid cost impact level'),
  
  body('impactAssessment.qualityImpact')
    .optional()
    .isIn(['none', 'low', 'medium', 'high', 'severe'])
    .withMessage('Invalid quality impact level'),
  
  body('impactAssessment.scopeImpact')
    .optional()
    .isIn(['none', 'low', 'medium', 'high', 'severe'])
    .withMessage('Invalid scope impact level'),
  
  body('tags')
    .optional()
    .isArray()
    .withMessage('Tags must be an array'),
  
  body('tags.*')
    .optional()
    .isString()
    .isLength({ min: 1, max: 50 })
    .withMessage('Each tag must be a string between 1 and 50 characters')
];

const updateDependencyValidation = [
  param('id')
    .isMongoId()
    .withMessage('Invalid dependency ID'),
  
  body('title')
    .optional()
    .isLength({ min: 3, max: 200 })
    .withMessage('Title must be between 3 and 200 characters'),
  
  body('description')
    .optional()
    .isLength({ max: 1000 })
    .withMessage('Description cannot exceed 1000 characters'),
  
  body('type')
    .optional()
    .isIn(Object.values(dependencyTypes))
    .withMessage('Invalid dependency type'),
  
  body('criticality')
    .optional()
    .isIn(Object.values(criticality))
    .withMessage('Invalid criticality level'),
  
  body('status')
    .optional()
    .isIn(Object.values(dependencyStatus))
    .withMessage('Invalid dependency status'),
  
  body('lag')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Lag must be a non-negative integer'),
  
  body('leadTime')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Lead time must be a non-negative integer')
];

const idValidation = [
  param('id')
    .isMongoId()
    .withMessage('Invalid dependency ID')
];

const workItemValidation = [
  param('itemType')
    .isIn(Object.values(workItemTypes))
    .withMessage('Invalid item type'),
  
  param('itemId')
    .isMongoId()
    .withMessage('Invalid item ID')
];

const projectValidation = [
  param('project')
    .isMongoId()
    .withMessage('Invalid project ID')
];

const violationValidation = [
  param('id')
    .isMongoId()
    .withMessage('Invalid dependency ID'),
  
  body('type')
    .notEmpty()
    .withMessage('Violation type is required')
    .isIn(['timing', 'constraint', 'circular', 'resource'])
    .withMessage('Invalid violation type'),
  
  body('description')
    .notEmpty()
    .withMessage('Violation description is required')
    .isLength({ min: 10, max: 500 })
    .withMessage('Description must be between 10 and 500 characters'),
  
  body('severity')
    .optional()
    .isIn(Object.values(criticality))
    .withMessage('Invalid severity level')
];

const mitigationValidation = [
  param('id')
    .isMongoId()
    .withMessage('Invalid dependency ID'),
  
  body('strategy')
    .notEmpty()
    .withMessage('Mitigation strategy is required')
    .isIn(['ignore', 'workaround', 'reschedule', 'resource_adjustment', 'scope_change'])
    .withMessage('Invalid mitigation strategy'),
  
  body('description')
    .notEmpty()
    .withMessage('Mitigation description is required')
    .isLength({ min: 10, max: 500 })
    .withMessage('Description must be between 10 and 500 characters')
];

const noteValidation = [
  param('id')
    .isMongoId()
    .withMessage('Invalid dependency ID'),
  
  body('content')
    .notEmpty()
    .withMessage('Note content is required')
    .isLength({ min: 5, max: 1000 })
    .withMessage('Note content must be between 5 and 1000 characters')
];

// Routes

// Get all dependencies with filtering and pagination
router.get('/', 
  apiLimiter,
  query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
  query('project').optional().isMongoId().withMessage('Invalid project ID'),
  query('status').optional().isIn(Object.values(dependencyStatus)).withMessage('Invalid status'),
  query('type').optional().isIn(Object.values(dependencyTypes)).withMessage('Invalid type'),
  query('criticality').optional().isIn(Object.values(criticality)).withMessage('Invalid criticality'),
  query('itemType').optional().isIn(Object.values(workItemTypes)).withMessage('Invalid item type'),
  query('itemId').optional().isMongoId().withMessage('Invalid item ID'),
  dependencyController.getDependencies
);

// Get dependency by ID
router.get('/:id',
  apiLimiter,
  idValidation,
  dependencyController.getDependencyById
);

// Create new dependency
router.post('/',
  generalLimiter,
  createDependencyValidation,
  dependencyController.createDependency
);

// Update dependency
router.put('/:id',
  generalLimiter,
  updateDependencyValidation,
  dependencyController.updateDependency
);

// Delete dependency
router.delete('/:id',
  generalLimiter,
  idValidation,
  dependencyController.deleteDependency
);

// Get dependencies for specific work item
router.get('/work-item/:itemType/:itemId',
  apiLimiter,
  workItemValidation,
  query('direction').optional().isIn(['incoming', 'outgoing', 'both']).withMessage('Invalid direction'),
  dependencyController.getWorkItemDependencies
);

// Get dependency graph for project
router.get('/project/:project/graph',
  apiLimiter,
  projectValidation,
  query('depth').optional().isInt({ min: 1, max: 10 }).withMessage('Depth must be between 1 and 10'),
  query('itemType').optional().isIn(Object.values(workItemTypes)).withMessage('Invalid item type'),
  query('itemId').optional().isMongoId().withMessage('Invalid item ID'),
  checkOperationPermission('read'),
  dependencyController.getDependencyGraph
);

// Get critical path analysis
router.get('/project/:project/critical-path',
  apiLimiter,
  projectValidation,
  query('startType').notEmpty().isIn(Object.values(workItemTypes)).withMessage('Valid start item type is required'),
  query('startId').notEmpty().isMongoId().withMessage('Valid start item ID is required'),
  query('endType').notEmpty().isIn(Object.values(workItemTypes)).withMessage('Valid end item type is required'),
  query('endId').notEmpty().isMongoId().withMessage('Valid end item ID is required'),
  checkOperationPermission('read'),
  dependencyController.getCriticalPath
);

// Get impact analysis for work item
router.get('/work-item/:itemType/:itemId/impact',
  apiLimiter,
  workItemValidation,
  query('changeType').optional().isIn(['delay', 'acceleration', 'cancellation']).withMessage('Invalid change type'),
  dependencyController.getImpactAnalysis
);

// Detect circular dependencies in project
router.get('/project/:project/circular',
  apiLimiter,
  projectValidation,
  checkOperationPermission('read'),
  dependencyController.detectCircularDependencies
);

// Get dependency health metrics for project
router.get('/project/:project/health',
  apiLimiter,
  projectValidation,
  checkOperationPermission('read'),
  dependencyController.getDependencyHealth
);

// Add violation to dependency
router.post('/:id/violations',
  generalLimiter,
  violationValidation,
  dependencyController.addViolation
);

// Resolve violation
router.patch('/:id/violations/:violationId/resolve',
  generalLimiter,
  param('id').isMongoId().withMessage('Invalid dependency ID'),
  param('violationId').isMongoId().withMessage('Invalid violation ID'),
  dependencyController.resolveViolation
);

// Apply mitigation strategy
router.post('/:id/mitigation',
  generalLimiter,
  mitigationValidation,
  dependencyController.applyMitigation
);

// Verify dependency
router.patch('/:id/verify',
  generalLimiter,
  idValidation,
  dependencyController.verifyDependency
);

// Add note to dependency
router.post('/:id/notes',
  generalLimiter,
  noteValidation,
  dependencyController.addNote
);

// Bulk operations

// Bulk create dependencies
router.post('/bulk/create',
  generalLimiter,
  body('dependencies')
    .isArray({ min: 1, max: 50 })
    .withMessage('Dependencies array must contain 1-50 items'),
  body('dependencies.*.title')
    .notEmpty()
    .withMessage('Each dependency must have a title'),
  body('dependencies.*.source.itemType')
    .isIn(Object.values(workItemTypes))
    .withMessage('Invalid source item type'),
  body('dependencies.*.source.itemId')
    .isMongoId()
    .withMessage('Invalid source item ID'),
  body('dependencies.*.target.itemType')
    .isIn(Object.values(workItemTypes))
    .withMessage('Invalid target item type'),
  body('dependencies.*.target.itemId')
    .isMongoId()
    .withMessage('Invalid target item ID'),
  async (req, res) => {
    try {
      const { dependencies } = req.body;
      const results = [];
      const errors = [];

      for (const depData of dependencies) {
        try {
          req.body = depData;
          const result = await dependencyController.createDependency(req, {
            json: (data) => results.push(data.data),
            status: () => ({ json: (data) => results.push(data.data) })
          });
        } catch (error) {
          errors.push({
            dependency: depData,
            error: error.message
          });
        }
      }

      res.json({
        success: true,
        message: `Created ${results.length} dependencies with ${errors.length} errors`,
        data: {
          created: results,
          errors
        }
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Bulk create failed',
        error: error.message
      });
    }
  }
);

// Bulk update dependencies
router.patch('/bulk/update',
  generalLimiter,
  body('dependencyIds')
    .isArray({ min: 1, max: 50 })
    .withMessage('Dependency IDs array must contain 1-50 items'),
  body('dependencyIds.*')
    .isMongoId()
    .withMessage('Each dependency ID must be valid'),
  body('updates')
    .isObject()
    .withMessage('Updates must be an object'),
  async (req, res) => {
    try {
      const { dependencyIds, updates } = req.body;
      const results = [];
      const errors = [];

      for (const id of dependencyIds) {
        try {
          const dependency = await dependencyController.Dependency.findByIdAndUpdate(
            id,
            { ...updates, updatedBy: req.user.id },
            { new: true }
          );
          if (dependency) {
            results.push(dependency);
          } else {
            errors.push({ id, error: 'Dependency not found' });
          }
        } catch (error) {
          errors.push({ id, error: error.message });
        }
      }

      res.json({
        success: true,
        message: `Updated ${results.length} dependencies with ${errors.length} errors`,
        data: {
          updated: results,
          errors
        }
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Bulk update failed',
        error: error.message
      });
    }
  }
);

// Analytics and reporting routes

// Get dependency trends
router.get('/analytics/trends',
  apiLimiter,
  query('project').optional().isMongoId().withMessage('Invalid project ID'),
  query('period').optional().isIn(['7d', '30d', '90d', '1y']).withMessage('Invalid period'),
  async (req, res) => {
    try {
      const { project, period = '30d' } = req.query;
      
      const days = {
        '7d': 7,
        '30d': 30,
        '90d': 90,
        '1y': 365
      };

      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days[period]);

      const pipeline = [
        {
          $match: {
            createdAt: { $gte: startDate },
            ...(project && {
              $or: [
                { 'source.project': project },
                { 'target.project': project }
              ]
            })
          }
        },
        {
          $group: {
            _id: {
              $dateToString: {
                format: '%Y-%m-%d',
                date: '$createdAt'
              }
            },
            created: { $sum: 1 },
            critical: {
              $sum: {
                $cond: [{ $eq: ['$criticality', 'critical'] }, 1, 0]
              }
            },
            violated: {
              $sum: {
                $cond: [{ $gt: [{ $size: '$violations' }, 0] }, 1, 0]
              }
            }
          }
        },
        { $sort: { _id: 1 } }
      ];

      const trends = await dependencyController.Dependency.aggregate(pipeline);

      res.json({
        success: true,
        data: trends
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Failed to get dependency trends',
        error: error.message
      });
    }
  }
);

// Export dependencies
router.get('/export',
  apiLimiter,
  query('project').optional().isMongoId().withMessage('Invalid project ID'),
  query('format').optional().isIn(['csv', 'json', 'xlsx']).withMessage('Invalid format'),
  async (req, res) => {
    try {
      const { project, format = 'csv' } = req.query;
      
      const query = project ? {
        $or: [
          { 'source.project': project },
          { 'target.project': project }
        ]
      } : {};

      const dependencies = await dependencyController.Dependency.find(query)
        .populate('createdBy', 'name email')
        .sort({ createdAt: -1 });

      if (format === 'json') {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', 'attachment; filename=dependencies.json');
        return res.json(dependencies);
      }

      if (format === 'csv') {
        const csv = dependencies.map(dep => [
          dep.title,
          dep.type,
          dep.source.itemType,
          dep.source.itemTitle,
          dep.target.itemType,
          dep.target.itemTitle,
          dep.criticality,
          dep.status,
          dep.riskScore,
          dep.createdBy?.name || '',
          dep.createdAt.toISOString()
        ].join(',')).join('\n');

        const header = 'Title,Type,Source Type,Source Title,Target Type,Target Title,Criticality,Status,Risk Score,Created By,Created At\n';
        
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename=dependencies.csv');
        return res.send(header + csv);
      }

      res.status(400).json({
        success: false,
        message: 'Unsupported format'
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Export failed',
        error: error.message
      });
    }
  }
);

module.exports = router;