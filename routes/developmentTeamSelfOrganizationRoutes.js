const express = require('express');
const router = express.Router();
const developmentTeamSelfOrganizationController = require('../controllers/developmentTeamSelfOrganizationController');
const authMiddleware = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const { body, param } = require('express-validator');

/**
 * SCRUM Development Team Self-Organization Routes
 * Implements comprehensive Development Team role-specific API endpoints for SCRUM compliance
 * 
 * Route Structure:
 * - Core self-organization profile management
 * - Cross-functional collaboration management
 * - Collective ownership tracking
 * - Technical decision-making autonomy
 * - Self-organization assessment
 * - Team performance metrics and analytics
 */

// Apply authentication middleware to all routes
router.use(authMiddleware);

// Validation schemas
const createSelfOrganizationValidation = [
  body('team').isMongoId().withMessage('Valid team ID is required'),
  body('sprint').optional().isMongoId().withMessage('Valid sprint ID required'),
  body('teamMembers').optional().isArray().withMessage('Team members must be an array')
];

const teamMemberValidation = [
  body('memberId').isMongoId().withMessage('Valid member ID is required'),
  body('role').isString().notEmpty().withMessage('Role is required'),
  body('skills').optional().isArray().withMessage('Skills must be an array'),
  body('availability').optional().isNumeric().withMessage('Availability must be numeric')
];

const pairProgrammingValidation = [
  body('participants').isArray({ min: 2 }).withMessage('At least 2 participants required'),
  body('task').optional().isString().withMessage('Task must be a string'),
  body('duration').isNumeric().withMessage('Duration is required'),
  body('objectives').optional().isArray().withMessage('Objectives must be an array'),
  body('outcomes').optional().isArray().withMessage('Outcomes must be an array')
];

const knowledgeSharingValidation = [
  body('type').isString().notEmpty().withMessage('Type is required'),
  body('presenter').isMongoId().withMessage('Valid presenter ID is required'),
  body('attendees').optional().isArray().withMessage('Attendees must be an array'),
  body('topic').isString().notEmpty().withMessage('Topic is required'),
  body('description').optional().isString().withMessage('Description must be a string'),
  body('duration').isNumeric().withMessage('Duration is required')
];

const skillMatrixValidation = [
  body('skill').isString().notEmpty().withMessage('Skill is required'),
  body('requiredForProject').optional().isBoolean().withMessage('Required for project must be boolean'),
  body('currentCoverage').optional().isArray().withMessage('Current coverage must be an array')
];

const codeOwnershipValidation = [
  body('component').isString().notEmpty().withMessage('Component is required'),
  body('repository').optional().isString().withMessage('Repository must be a string'),
  body('primaryContributors').isArray({ min: 1 }).withMessage('At least one primary contributor required'),
  body('backupContributors').optional().isArray().withMessage('Backup contributors must be an array')
];

const technicalDecisionValidation = [
  body('title').isString().notEmpty().withMessage('Title is required'),
  body('description').isString().notEmpty().withMessage('Description is required'),
  body('category').isString().notEmpty().withMessage('Category is required'),
  body('initiatedBy').isMongoId().withMessage('Valid initiator ID is required'),
  body('participants').optional().isArray().withMessage('Participants must be an array'),
  body('options').isArray({ min: 1 }).withMessage('At least one option required')
];

const maturityAssessmentValidation = [
  body('autonomyScore').isNumeric({ min: 1, max: 5 }).withMessage('Autonomy score must be 1-5'),
  body('collaborationScore').isNumeric({ min: 1, max: 5 }).withMessage('Collaboration score must be 1-5'),
  body('accountabilityScore').isNumeric({ min: 1, max: 5 }).withMessage('Accountability score must be 1-5'),
  body('overallScore').isNumeric({ min: 1, max: 5 }).withMessage('Overall score must be 1-5'),
  body('improvementAreas').optional().isArray().withMessage('Improvement areas must be an array'),
  body('actionPlan').optional().isString().withMessage('Action plan must be a string'),
  body('assessedBy').optional().isMongoId().withMessage('Valid assessor ID required')
];

// Core Development Team Self-Organization Management Routes

/**
 * @route   POST /api/development-team-self-organization
 * @desc    Create new Development Team self-organization profile
 * @access  Private (Development Team members, Scrum Master, Admin)
 * @body    { team, sprint?, teamMembers? }
 */
router.post('/', 
  requireRole(['developer', 'tester', 'designer', 'analyst', 'architect', 'devops', 'scrum-master', 'admin']),
  createSelfOrganizationValidation,
  developmentTeamSelfOrganizationController.createDevelopmentTeamSelfOrganization
);

/**
 * @route   GET /api/development-team-self-organization/:id
 * @desc    Get Development Team self-organization profile by ID
 * @access  Private
 * @params  id: self-organization profile ID
 */
router.get('/:id',
  param('id').isMongoId().withMessage('Valid ID is required'),
  developmentTeamSelfOrganizationController.getDevelopmentTeamSelfOrganization
);

/**
 * @route   GET /api/development-team-self-organization
 * @desc    Get all Development Team self-organization profiles with filtering
 * @access  Private
 * @query   team?, sprint?, page?, limit?, sortBy?, sortOrder?
 */
router.get('/',
  developmentTeamSelfOrganizationController.getAllDevelopmentTeamSelfOrganizations
);

// Team Member Management Routes

/**
 * @route   POST /api/development-team-self-organization/:selfOrganizationId/team-members
 * @desc    Add team member to self-organization
 * @access  Private (Development Team members, Scrum Master, Admin)
 * @params  selfOrganizationId: self-organization profile ID
 * @body    { memberId, role, skills?, availability? }
 */
router.post('/:selfOrganizationId/team-members',
  requireRole(['developer', 'tester', 'designer', 'analyst', 'architect', 'devops', 'scrum-master', 'admin']),
  param('selfOrganizationId').isMongoId().withMessage('Valid self-organization ID is required'),
  teamMemberValidation,
  developmentTeamSelfOrganizationController.addTeamMember
);

// Cross-Functional Collaboration Routes

/**
 * @route   POST /api/development-team-self-organization/:selfOrganizationId/pair-programming
 * @desc    Record pair programming session
 * @access  Private (Development Team members)
 * @params  selfOrganizationId: self-organization profile ID
 * @body    { participants, task?, duration, objectives?, outcomes?, knowledgeTransferred?, satisfaction?, followUpRequired? }
 */
router.post('/:selfOrganizationId/pair-programming',
  requireRole(['developer', 'tester', 'designer', 'analyst', 'architect', 'devops']),
  param('selfOrganizationId').isMongoId().withMessage('Valid self-organization ID is required'),
  pairProgrammingValidation,
  developmentTeamSelfOrganizationController.recordPairProgrammingSession
);

/**
 * @route   POST /api/development-team-self-organization/:selfOrganizationId/knowledge-sharing
 * @desc    Add knowledge sharing activity
 * @access  Private (Development Team members)
 * @params  selfOrganizationId: self-organization profile ID
 * @body    { type, presenter, attendees?, topic, description?, duration, materials?, learningObjectives?, feedback? }
 */
router.post('/:selfOrganizationId/knowledge-sharing',
  requireRole(['developer', 'tester', 'designer', 'analyst', 'architect', 'devops']),
  param('selfOrganizationId').isMongoId().withMessage('Valid self-organization ID is required'),
  knowledgeSharingValidation,
  developmentTeamSelfOrganizationController.addKnowledgeSharingActivity
);

/**
 * @route   POST /api/development-team-self-organization/:selfOrganizationId/skill-matrix
 * @desc    Add skill to team skill matrix
 * @access  Private (Development Team members, Scrum Master, Admin)
 * @params  selfOrganizationId: self-organization profile ID
 * @body    { skill, requiredForProject?, currentCoverage? }
 */
router.post('/:selfOrganizationId/skill-matrix',
  requireRole(['developer', 'tester', 'designer', 'analyst', 'architect', 'devops', 'scrum-master', 'admin']),
  param('selfOrganizationId').isMongoId().withMessage('Valid self-organization ID is required'),
  skillMatrixValidation,
  developmentTeamSelfOrganizationController.addSkillToMatrix
);

/**
 * @route   GET /api/development-team-self-organization/skill-gap-analysis/:teamId
 * @desc    Get skill gap analysis for team
 * @access  Private
 * @params  teamId: team (project) ID
 */
router.get('/skill-gap-analysis/:teamId',
  param('teamId').isMongoId().withMessage('Valid team ID is required'),
  developmentTeamSelfOrganizationController.getSkillGapAnalysis
);

// Collective Ownership Routes

/**
 * @route   POST /api/development-team-self-organization/:selfOrganizationId/code-ownership
 * @desc    Update code ownership information
 * @access  Private (Development Team members)
 * @params  selfOrganizationId: self-organization profile ID
 * @body    { component, repository?, primaryContributors, backupContributors? }
 */
router.post('/:selfOrganizationId/code-ownership',
  requireRole(['developer', 'tester', 'designer', 'analyst', 'architect', 'devops']),
  param('selfOrganizationId').isMongoId().withMessage('Valid self-organization ID is required'),
  codeOwnershipValidation,
  developmentTeamSelfOrganizationController.updateCodeOwnership
);

// Technical Decision-Making Routes

/**
 * @route   POST /api/development-team-self-organization/:selfOrganizationId/technical-decisions
 * @desc    Make technical decision
 * @access  Private (Development Team members)
 * @params  selfOrganizationId: self-organization profile ID
 * @body    { title, description, category, initiatedBy, participants?, options, decisionProcess? }
 */
router.post('/:selfOrganizationId/technical-decisions',
  requireRole(['developer', 'tester', 'designer', 'analyst', 'architect', 'devops']),
  param('selfOrganizationId').isMongoId().withMessage('Valid self-organization ID is required'),
  technicalDecisionValidation,
  developmentTeamSelfOrganizationController.makeTechnicalDecision
);

/**
 * @route   PUT /api/development-team-self-organization/:selfOrganizationId/technical-decisions/:decisionId/outcome
 * @desc    Update technical decision outcome
 * @access  Private (Development Team members)
 * @params  selfOrganizationId: self-organization profile ID, decisionId: decision ID
 * @body    { selectedOption, rationale?, consensusLevel?, dissent? }
 */
router.put('/:selfOrganizationId/technical-decisions/:decisionId/outcome',
  requireRole(['developer', 'tester', 'designer', 'analyst', 'architect', 'devops']),
  param('selfOrganizationId').isMongoId().withMessage('Valid self-organization ID is required'),
  param('decisionId').isMongoId().withMessage('Valid decision ID is required'),
  body('selectedOption').notEmpty().withMessage('Selected option is required'),
  body('rationale').optional().isLength({ max: 1000 }).withMessage('Rationale must be 1000 characters or less'),
  body('consensusLevel').optional().isIn(['unanimous', 'strong-consensus', 'majority', 'disputed']).withMessage('Invalid consensus level'),
  body('dissent').optional().isArray().withMessage('Dissent must be an array'),
  body('dissent.*.memberId').optional().isMongoId().withMessage('Valid member ID is required'),
  body('dissent.*.concern').optional().notEmpty().withMessage('Concern description is required'),
  body('dissent.*.severity').optional().isIn(['minor', 'moderate', 'major']).withMessage('Invalid severity level'),
  developmentTeamSelfOrganizationController.updateDecisionOutcome
);

// Self-Organization Assessment Routes

/**
 * @route   PUT /api/development-team-self-organization/:selfOrganizationId/maturity-assessment
 * @desc    Update team maturity assessment
 * @access  Private (Development Team members, Scrum Master, Admin)
 * @params  selfOrganizationId: self-organization profile ID
 * @body    { autonomyScore, collaborationScore, accountabilityScore, overallScore, improvementAreas?, actionPlan?, assessedBy? }
 */
router.put('/:selfOrganizationId/maturity-assessment',
  requireRole(['developer', 'tester', 'designer', 'analyst', 'architect', 'devops', 'scrum-master', 'admin']),
 ),
  maturityAssessmentValidation,
  developmentTeamSelfOrganizationController.updateMaturityAssessment

// Performance Metrics and Analytics Routes

/**
 * @route   GET /api/development-team-self-organization/team-metrics/:teamId
 * @desc    Get team performance metrics
 * @access  Private
 * @params  teamId: team (project) ID
 */
router.get('/team-metrics/:teamId',
  param('teamId').isMongoId().withMessage('Valid team ID is required'),
  developmentTeamSelfOrganizationController.getTeamMetrics
);

/**
 * @route   GET /api/development-team-self-organization/team-metrics/:teamId/:sprintId
 * @desc    Get team performance metrics for specific sprint
 * @access  Private
 * @params  teamId: team (project) ID, sprintId: sprint ID
 */
router.get('/team-metrics/:teamId/:sprintId',
  param('teamId').isMongoId().withMessage('Valid team ID is required'),
  param('sprintId').isMongoId().withMessage('Valid sprint ID is required'),
  developmentTeamSelfOrganizationController.getTeamMetrics
);

/**
 * @route   GET /api/development-team-self-organization/:selfOrganizationId/dashboard
 * @desc    Get self-organization dashboard
 * @access  Private
 * @params  selfOrganizationId: self-organization profile ID
 */
router.get('/:selfOrganizationId/dashboard',
  param('selfOrganizationId').isMongoId().withMessage('Valid self-organization ID is required'),
  developmentTeamSelfOrganizationController.getSelfOrganizationDashboard
);

// Utility and Report Routes

/**
 * @route   GET /api/development-team-self-organization/:selfOrganizationId/collaboration-summary
 * @desc    Get collaboration activities summary
 * @access  Private
 * @params  selfOrganizationId: self-organization profile ID
 */
router.get('/:selfOrganizationId/collaboration-summary',
  param('selfOrganizationId').isMongoId().withMessage('Valid self-organization ID is required'),
  async (req, res) => {
    try {
      const selfOrganization = await DevelopmentTeamSelfOrganization.findById(req.params.selfOrganizationId)
        .populate('crossFunctionalCollaboration.pairProgrammingSessions.participants', 'username email')
        .populate('crossFunctionalCollaboration.knowledgeSharingActivities.presenter', 'username email')
        .populate('crossFunctionalCollaboration.knowledgeSharingActivities.attendees', 'username email');
      
      if (!selfOrganization) {
        return res.status(404).json({
          success: false,
          message: 'Development Team self-organization profile not found'
        });
      }
      
      const collaboration = selfOrganization.crossFunctionalCollaboration;
      const summary = {
        totalPairSessions: collaboration.pairProgrammingSessions.length,
        totalKnowledgeSharing: collaboration.knowledgeSharingActivities.length,
        skillMatrixSize: collaboration.skillMatrix.length,
        teamSkillCoverage: selfOrganization.teamSkillCoverage,
        collaborationMetrics: collaboration.collaborationMetrics,
        recentPairSessions: collaboration.pairProgrammingSessions
          .sort((a, b) => new Date(b.date) - new Date(a.date))
          .slice(0, 5),
        recentKnowledgeSharing: collaboration.knowledgeSharingActivities
          .sort((a, b) => new Date(b.date) - new Date(a.date))
          .slice(0, 5)
      };
      
      res.json({
        success: true,
        data: summary
      });
      
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Failed to generate collaboration summary',
        error: error.message
      });
    }
  }
);

/**
 * @route   GET /api/development-team-self-organization/:selfOrganizationId/ownership-report
 * @desc    Get collective ownership report
 * @access  Private
 * @params  selfOrganizationId: self-organization profile ID
 */
router.get('/:selfOrganizationId/ownership-report',
  param('selfOrganizationId').isMongoId().withMessage('Valid self-organization ID is required'),
  async (req, res) => {
    try {
      const selfOrganization = await DevelopmentTeamSelfOrganization.findById(req.params.selfOrganizationId)
        .populate('collectiveOwnership.codeOwnership.primaryContributors.memberId', 'username email')
        .populate('collectiveOwnership.codeOwnership.backupContributors.memberId', 'username email');
      
      if (!selfOrganization) {
        return res.status(404).json({
          success: false,
          message: 'Development Team self-organization profile not found'
        });
      }
      
      const ownership = selfOrganization.collectiveOwnership;
      const report = {
        totalComponents: ownership.codeOwnership.length,
        ownershipMetrics: ownership.ownershipMetrics,
        qualityMetrics: ownership.qualityResponsibility.qualityMetrics,
        riskComponents: ownership.codeOwnership.filter(comp => 
          comp.riskFactors && comp.riskFactors.length > 0
        ).length,
        singleOwnerComponents: ownership.codeOwnership.filter(comp => 
          comp.primaryContributors.length === 1 && comp.backupContributors.length === 0
        ).length,
        wellDistributedComponents: ownership.codeOwnership.filter(comp => 
          comp.primaryContributors.length > 1 || comp.backupContributors.length > 0
        ).length,
        codeOwnership: ownership.codeOwnership
      };
      
      res.json({
        success: true,
        data: report
      });
      
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Failed to generate ownership report',
        error: error.message
      });
    }
  }
);

/**
 * @route   GET /api/development-team-self-organization/:selfOrganizationId/decision-log
 * @desc    Get technical decision log
 * @access  Private
 * @params  selfOrganizationId: self-organization profile ID
 */
router.get('/:selfOrganizationId/decision-log',
  param('selfOrganizationId').isMongoId().withMessage('Valid self-organization ID is required'),
  async (req, res) => {
    try {
      const selfOrganization = await DevelopmentTeamSelfOrganization.findById(req.params.selfOrganizationId)
        .populate('technicalDecisionMaking.technicalDecisions.initiatedBy', 'username email')
        .populate('technicalDecisionMaking.technicalDecisions.participants.memberId', 'username email');
      
      if (!selfOrganization) {
        return res.status(404).json({
          success: false,
          message: 'Development Team self-organization profile not found'
        });
      }
      
      const decisions = selfOrganization.technicalDecisionMaking.technicalDecisions
        .sort((a, b) => new Date(b.createdAt || b.outcome?.decisionDate || 0) - new Date(a.createdAt || a.outcome?.decisionDate || 0));
      
      const decisionLog = {
        totalDecisions: decisions.length,
        decisionMakingEffectiveness: selfOrganization.decisionMakingEffectiveness,
        decisionMetrics: selfOrganization.technicalDecisionMaking.decisionMakingMetrics,
        decisions: decisions,
        decisionsByCategory: {
          architecture: decisions.filter(d => d.category === 'architecture').length,
          technologyChoice: decisions.filter(d => d.category === 'technology-choice').length,
          implementationApproach: decisions.filter(d => d.category === 'implementation-approach').length,
          toolSelection: decisions.filter(d => d.category === 'tool-selection').length,
          processImprovement: decisions.filter(d => d.category === 'process-improvement').length
        }
      };
      
      res.json({
        success: true,
        data: decisionLog
      });
      
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Failed to generate decision log',
        error: error.message
      });
    }
  }
);

/**
 * @route   GET /api/development-team-self-organization/health-check
 * @desc    Health check endpoint for Development Team self-organization service
 * @access  Public
 */
router.get('/health-check', (req, res) => {
  res.json({
    success: true,
    message: 'Development Team Self-Organization Service is operational',
    timestamp: new Date().toISOString(),
    features: [
      'Cross-Functional Collaboration Management',
      'Collective Ownership Tracking',
      'Technical Decision-Making Autonomy',
      'Self-Organization Assessment',
      'Team Performance Metrics',
      'Skill Gap Analysis and Development'
    ]
  });
});

module.exports = router;
