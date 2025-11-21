const express = require('express');
const router = express.Router();
const { body, param, query } = require('express-validator');
const releaseSprintController = require('../controllers/releaseSprintController');
const authMiddleware = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');

// Validation middlewares
const validateProjectId = [
  param('projectId')
    .isMongoId()
    .withMessage('Invalid project ID format')
];

const validateReleaseId = [
  param('releaseId')
    .isMongoId()
    .withMessage('Invalid release ID format')
];

const validateCreateRelease = [
  body('releaseName')
    .notEmpty()
    .trim()
    .isLength({ min: 3, max: 100 })
    .withMessage('Release name must be between 3-100 characters'),
  
  body('releaseVersion')
    .notEmpty()
    .trim()
    .matches(/^v?\d+\.\d+\.\d+(-[a-zA-Z0-9]+)?$/)
    .withMessage('Release version must follow semantic versioning (e.g., v1.2.3)'),
  
  body('releaseType')
    .isIn(['major', 'minor', 'patch', 'hotfix', 'beta', 'rc'])
    .withMessage('Invalid release type'),
  
  body('baseSprint')
    .isMongoId()
    .withMessage('Invalid base sprint ID'),
  
  body('plannedReleaseDate')
    .isISO8601()
    .withMessage('Planned release date must be valid ISO 8601 format'),
  
  body('releaseDeadline')
    .isISO8601()
    .withMessage('Release deadline must be valid ISO 8601 format'),
  
  body('releaseManager')
    .optional()
    .isMongoId()
    .withMessage('Invalid release manager ID'),
  
  body('riskLevel')
    .optional()
    .isIn(['low', 'medium', 'high', 'critical'])
    .withMessage('Invalid risk level'),
  
  body('minimumPassRate')
    .optional()
    .isInt({ min: 0, max: 100 })
    .withMessage('Minimum pass rate must be between 0-100')
];

const validateReadinessUpdate = [
  body('checklistItem')
    .isIn(['codeComplete', 'testingComplete', 'documentationComplete', 'securityReview', 'performanceValidation', 'deploymentReady'])
    .withMessage('Invalid checklist item'),
  
  body('status')
    .isIn(['pending', 'in-progress', 'completed', 'failed'])
    .withMessage('Invalid status'),
  
  body('notes')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Notes must not exceed 1000 characters')
];

const validateDeploymentUpdate = [
  body('stage')
    .isIn(['build', 'test', 'staging', 'production'])
    .withMessage('Invalid deployment stage'),
  
  body('status')
    .isIn(['pending', 'in-progress', 'completed', 'failed', 'skipped'])
    .withMessage('Invalid deployment status'),
  
  body('buildNumber')
    .optional()
    .trim()
    .isLength({ max: 50 })
    .withMessage('Build number must not exceed 50 characters'),
  
  body('buildUrl')
    .optional()
    .isURL()
    .withMessage('Build URL must be valid'),
  
  body('logs')
    .optional()
    .isArray()
    .withMessage('Logs must be an array'),
  
  body('logs.*.level')
    .optional()
    .isIn(['info', 'warning', 'error', 'debug'])
    .withMessage('Invalid log level'),
  
  body('logs.*.message')
    .optional()
    .notEmpty()
    .withMessage('Log message is required')
];

const validateTestUpdate = [
  body('suiteName')
    .notEmpty()
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Suite name must be between 1-100 characters'),
  
  body('testResult.testType')
    .isIn(['unit', 'integration', 'e2e', 'performance', 'security', 'compatibility'])
    .withMessage('Invalid test type'),
  
  body('testResult.status')
    .isIn(['pending', 'running', 'passed', 'failed', 'skipped'])
    .withMessage('Invalid test status'),
  
  body('testResult.totalTests')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Total tests must be non-negative integer'),
  
  body('testResult.passedTests')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Passed tests must be non-negative integer'),
  
  body('testResult.failedTests')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Failed tests must be non-negative integer'),
  
  body('testResult.coverage')
    .optional()
    .isFloat({ min: 0, max: 100 })
    .withMessage('Coverage must be between 0-100'),
  
  body('testResult.reportUrl')
    .optional()
    .isURL()
    .withMessage('Report URL must be valid')
];

const validateApproval = [
  body('approved')
    .isBoolean()
    .withMessage('Approved must be boolean'),
  
  body('comments')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Comments must not exceed 500 characters')
];

const validateCommunication = [
  body('type')
    .isIn(['announcement', 'update', 'warning', 'completion'])
    .withMessage('Invalid communication type'),
  
  body('audience')
    .isIn(['team', 'stakeholders', 'customers', 'all'])
    .withMessage('Invalid audience'),
  
  body('message')
    .notEmpty()
    .trim()
    .isLength({ min: 10, max: 1000 })
    .withMessage('Message must be between 10-1000 characters')
];

// Routes

/**
 * @route GET /api/projects/:projectId/release-sprints
 * @desc Get all release sprints for a project
 * @access Private - Team members
 */
router.get(
  '/projects/:projectId/release-sprints',
  authMiddleware,
  validateProjectId,
  [
    query('status')
      .optional()
      .isIn(['planning', 'preparation', 'testing', 'ready', 'deploying', 'deployed', 'failed', 'cancelled'])
      .withMessage('Invalid status filter'),
    query('upcoming')
      .optional()
      .isBoolean()
      .withMessage('Upcoming must be boolean')
  ],
  releaseSprintController.getReleaseSprintsForProject
);

/**
 * @route POST /api/projects/:projectId/release-sprints
 * @desc Create a new release sprint
 * @access Private - Product Owner, Scrum Master, Release Manager
 */
router.post(
  '/projects/:projectId/release-sprints',
  authMiddleware,
  requireRole(['product-owner', 'scrum-master', 'release-manager']),
  validateProjectId,
  validateCreateRelease,
  releaseSprintController.createReleaseSprint
);

/**
 * @route GET /api/projects/:projectId/release-sprints/:releaseId
 * @desc Get a specific release sprint
 * @access Private - Team members
 */
router.get(
  '/projects/:projectId/release-sprints/:releaseId',
  authMiddleware,
  validateProjectId,
  validateReleaseId,
  releaseSprintController.getReleaseSprint
);

/**
 * @route PUT /api/projects/:projectId/release-sprints/:releaseId/readiness
 * @desc Update readiness checklist item
 * @access Private - Team members (role-specific items)
 */
router.put(
  '/projects/:projectId/release-sprints/:releaseId/readiness',
  authMiddleware,
  validateProjectId,
  validateReleaseId,
  validateReadinessUpdate,
  releaseSprintController.updateReadinessChecklist
);

/**
 * @route PUT /api/projects/:projectId/release-sprints/:releaseId/deployment
 * @desc Update deployment stage
 * @access Private - DevOps, Release Manager, Scrum Master
 */
router.put(
  '/projects/:projectId/release-sprints/:releaseId/deployment',
  authMiddleware,
  requireRole(['devops', 'release-manager', 'scrum-master']),
  validateProjectId,
  validateReleaseId,
  validateDeploymentUpdate,
  releaseSprintController.updateDeploymentStage
);

/**
 * @route PUT /api/projects/:projectId/release-sprints/:releaseId/tests
 * @desc Update integration test results
 * @access Private - QA, Developers, Release Manager
 */
router.put(
  '/projects/:projectId/release-sprints/:releaseId/tests',
  authMiddleware,
  requireRole(['qa-lead', 'developer', 'release-manager', 'scrum-master']),
  validateProjectId,
  validateReleaseId,
  validateTestUpdate,
  releaseSprintController.updateIntegrationTests
);

/**
 * @route PUT /api/projects/:projectId/release-sprints/:releaseId/approval
 * @desc Add or update approval for release
 * @access Private - Authorized approvers only
 */
router.put(
  '/projects/:projectId/release-sprints/:releaseId/approval',
  authMiddleware,
  validateProjectId,
  validateReleaseId,
  validateApproval,
  releaseSprintController.updateApproval
);

/**
 * @route GET /api/projects/:projectId/release-sprints/:releaseId/validate
 * @desc Validate production readiness
 * @access Private - Team members
 */
router.get(
  '/projects/:projectId/release-sprints/:releaseId/validate',
  authMiddleware,
  validateProjectId,
  validateReleaseId,
  releaseSprintController.validateProductionReadiness
);

/**
 * @route GET /api/projects/:projectId/release-dashboard
 * @desc Get release dashboard data
 * @access Private - Team members
 */
router.get(
  '/projects/:projectId/release-dashboard',
  authMiddleware,
  validateProjectId,
  releaseSprintController.getReleaseDashboard
);

/**
 * @route POST /api/projects/:projectId/release-sprints/:releaseId/communication
 * @desc Add communication/announcement
 * @access Private - Release Manager, Product Owner, Scrum Master
 */
router.post(
  '/projects/:projectId/release-sprints/:releaseId/communication',
  authMiddleware,
  requireRole(['release-manager', 'product-owner', 'scrum-master']),
  validateProjectId,
  validateReleaseId,
  validateCommunication,
  releaseSprintController.addCommunication
);

// Additional utility routes

/**
 * @route GET /api/projects/:projectId/release-sprints/:releaseId/checklist-summary
 * @desc Get readiness checklist summary
 * @access Private - Team members
 */
router.get(
  '/projects/:projectId/release-sprints/:releaseId/checklist-summary',
  authMiddleware,
  validateProjectId,
  validateReleaseId,
  async (req, res) => {
    try {
      const { projectId, releaseId } = req.params;
      
      const ReleaseSprint = require('../models/releaseSprint');
      const releaseSprint = await ReleaseSprint.findOne({
        _id: releaseId,
        project: projectId
      });

      if (!releaseSprint) {
        return res.status(404).json({ message: 'Release sprint not found' });
      }

      const checklist = releaseSprint.readinessChecklist;
      const checklistItems = [
        'codeComplete',
        'testingComplete', 
        'documentationComplete',
        'securityReview',
        'performanceValidation',
        'deploymentReady'
      ];

      const summary = {
        totalItems: checklistItems.length,
        completed: checklistItems.filter(item => checklist[item].status === 'completed').length,
        inProgress: checklistItems.filter(item => checklist[item].status === 'in-progress').length,
        pending: checklistItems.filter(item => checklist[item].status === 'pending').length,
        failed: checklistItems.filter(item => checklist[item].status === 'failed').length,
        readinessPercentage: releaseSprint.readinessPercentage,
        blockers: checklistItems.filter(item => checklist[item].status === 'failed').map(item => ({
          item: item,
          notes: checklist[item].notes
        }))
      };

      res.json({
        success: true,
        checklistSummary: summary,
        detailedChecklist: checklist
      });

    } catch (error) {
      console.error('Error fetching checklist summary:', error);
      res.status(500).json({ 
        message: 'Failed to fetch checklist summary',
        error: error.message 
      });
    }
  }
);

/**
 * @route GET /api/projects/:projectId/release-sprints/:releaseId/deployment-logs
 * @desc Get deployment logs for a release
 * @access Private - DevOps, Release Manager
 */
router.get(
  '/projects/:projectId/release-sprints/:releaseId/deployment-logs',
  authMiddleware,
  requireRole(['devops', 'release-manager', 'scrum-master']),
  validateProjectId,
  validateReleaseId,
  async (req, res) => {
    try {
      const { projectId, releaseId } = req.params;
      const { stage } = req.query;
      
      const ReleaseSprint = require('../models/releaseSprint');
      const releaseSprint = await ReleaseSprint.findOne({
        _id: releaseId,
        project: projectId
      });

      if (!releaseSprint) {
        return res.status(404).json({ message: 'Release sprint not found' });
      }

      let logs = [];
      if (stage) {
        const deploymentStage = releaseSprint.deploymentPipeline.deploymentStages.find(s => s.stage === stage);
        if (deploymentStage) {
          logs = deploymentStage.logs;
        }
      } else {
        // Return all logs from all stages
        releaseSprint.deploymentPipeline.deploymentStages.forEach(stage => {
          logs.push(...stage.logs.map(log => ({ ...log, stage: stage.stage })));
        });
        // Sort by timestamp
        logs.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
      }

      res.json({
        success: true,
        logs: logs,
        totalLogs: logs.length,
        stages: releaseSprint.deploymentPipeline.deploymentStages.map(s => ({
          stage: s.stage,
          status: s.status,
          logCount: s.logs.length
        }))
      });

    } catch (error) {
      console.error('Error fetching deployment logs:', error);
      res.status(500).json({ 
        message: 'Failed to fetch deployment logs',
        error: error.message 
      });
    }
  }
);

/**
 * @route POST /api/projects/:projectId/release-sprints/:releaseId/emergency-rollback
 * @desc Trigger emergency rollback
 * @access Private - DevOps, Release Manager
 */
router.post(
  '/projects/:projectId/release-sprints/:releaseId/emergency-rollback',
  authMiddleware,
  requireRole(['devops', 'release-manager']),
  validateProjectId,
  validateReleaseId,
  [
    body('reason')
      .notEmpty()
      .trim()
      .isLength({ min: 10, max: 500 })
      .withMessage('Rollback reason must be between 10-500 characters')
  ],
  async (req, res) => {
    try {
      const { projectId, releaseId } = req.params;
      const { reason } = req.body;
      
      const ReleaseSprint = require('../models/releaseSprint');
      const releaseSprint = await ReleaseSprint.findOne({
        _id: releaseId,
        project: projectId
      });

      if (!releaseSprint) {
        return res.status(404).json({ message: 'Release sprint not found' });
      }

      if (releaseSprint.status !== 'deployed') {
        return res.status(400).json({ 
          message: 'Can only rollback deployed releases',
          currentStatus: releaseSprint.status 
        });
      }

      // Add rollback log
      const rollbackStage = releaseSprint.deploymentPipeline.deploymentStages.find(s => s.stage === 'production');
      if (rollbackStage) {
        rollbackStage.logs.push({
          level: 'warning',
          message: `Emergency rollback initiated by ${req.user.name}: ${reason}`
        });
      }

      // Update status
      releaseSprint.status = 'failed';
      
      // Add communication about rollback
      releaseSprint.addCommunication('warning', 'all', 
        `Emergency rollback initiated for ${releaseSprint.releaseName} (${releaseSprint.releaseVersion}): ${reason}`,
        req.user.id
      );

      await releaseSprint.save();

      res.json({
        success: true,
        message: 'Emergency rollback initiated',
        status: releaseSprint.status,
        rollbackInitiatedBy: req.user.name,
        rollbackReason: reason
      });

    } catch (error) {
      console.error('Error initiating emergency rollback:', error);
      res.status(500).json({ 
        message: 'Failed to initiate emergency rollback',
        error: error.message 
      });
    }
  }
);

module.exports = router;
