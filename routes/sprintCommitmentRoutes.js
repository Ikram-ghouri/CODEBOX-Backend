const express = require('express');
const router = express.Router();
const {
  getSprintCommitmentsForProject,
  createSprintCommitment,
  addCandidateItems,
  recordTeamVoting,
  finalizeCommitment,
  updateDailyProgress,
  conductMidSprintReview,
  adjustSprintCommitment,
  getCommitmentAnalytics,
  completeCommitmentRetrospective
} = require('../controllers/sprintCommitmentController');

const authMiddleware = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const { body, param, query, validationResult } = require('express-validator');

// Validation middleware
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

// SCRUM Sprint Commitment Validation Routes
// All routes require authentication and proper SCRUM role permissions

// Get sprint commitments for a project
router.get('/project/:projectId',
  authMiddleware,
  param('projectId').isMongoId().withMessage('Invalid project ID'),
  query('status').optional().isIn(['planning', 'draft', 'under-review', 'committed', 'in-progress', 'completed', 'retrospective-done']),
  query('sprintId').optional().isMongoId().withMessage('Invalid sprint ID'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
  query('page').optional().isInt({ min: 1 }).withMessage('Page must be greater than 0'),
  handleValidationErrors,
  getSprintCommitmentsForProject
);

// Create new sprint commitment (Scrum Master or Development Team)
router.post('/',
  authMiddleware,
  requireRole(['scrum-master', 'developer', 'senior-developer', 'lead-developer', 'product-owner']),
  [
    body('sprintId').isMongoId().withMessage('Valid sprint ID is required'),
    body('projectId').isMongoId().withMessage('Valid project ID is required'),
    body('developmentTeam.members').isArray({ min: 1 }).withMessage('Development team must have at least one member'),
    body('developmentTeam.members.*.userId').isMongoId().withMessage('Valid user ID required for team members'),
    body('developmentTeam.members.*.role').isIn(['developer', 'senior-developer', 'lead-developer', 'architect', 'qa-engineer', 'devops-engineer']),
    body('developmentTeam.members.*.experienceLevel').isIn(['junior', 'mid', 'senior', 'expert']),
    body('developmentTeam.members.*.availabilityPercentage').isFloat({ min: 0, max: 100 }).withMessage('Availability must be between 0 and 100'),
    body('developmentTeam.members.*.plannedVacationDays').optional().isInt({ min: 0 }).withMessage('Vacation days must be non-negative'),
    body('developmentTeam.commitmentPercentage').optional().isFloat({ min: 70, max: 90 }).withMessage('Commitment percentage must be between 70 and 90'),
    body('candidateItems').optional().isArray(),
    body('candidateItems.*.backlogItemId').optional().isMongoId().withMessage('Valid backlog item ID required'),
    body('candidateItems.*.estimatedStoryPoints').optional().isInt({ min: 1 }).withMessage('Story points must be positive'),
    body('candidateItems.*.estimatedHours').optional().isFloat({ min: 0.5 }).withMessage('Estimated hours must be at least 0.5'),
    body('candidateItems.*.complexity').optional().isIn(['simple', 'medium', 'complex', 'very-complex']),
    body('sprintGoal.primary').optional().isLength({ min: 10, max: 200 }).withMessage('Sprint goal must be 10-200 characters')
  ],
  handleValidationErrors,
  createSprintCommitment
);

// Add candidate items to commitment (Development Team)
router.put('/:commitmentId/candidate-items',
  authMiddleware,
  requireRole(['scrum-master', 'developer', 'senior-developer', 'lead-developer']),
  [
    param('commitmentId').isMongoId().withMessage('Invalid commitment ID'),
    body('candidateItems').isArray({ min: 1 }).withMessage('At least one candidate item is required'),
    body('candidateItems.*.backlogItemId').isMongoId().withMessage('Valid backlog item ID required'),
    body('candidateItems.*.title').isLength({ min: 1 }).withMessage('Title is required'),
    body('candidateItems.*.estimatedStoryPoints').isInt({ min: 1 }).withMessage('Story points must be positive'),
    body('candidateItems.*.estimatedHours').isFloat({ min: 0.5 }).withMessage('Estimated hours must be at least 0.5'),
    body('candidateItems.*.complexity').isIn(['simple', 'medium', 'complex', 'very-complex']),
    body('candidateItems.*.dependencies').optional().isArray(),
    body('candidateItems.*.acceptanceCriteria').isArray({ min: 1 }).withMessage('At least one acceptance criterion required'),
    body('candidateItems.*.acceptanceCriteria.*.criterion').isLength({ min: 5 }).withMessage('Acceptance criteria must be descriptive'),
    body('candidateItems.*.acceptanceCriteria.*.testable').isBoolean().withMessage('Testable flag required'),
    body('candidateItems.*.acceptanceCriteria.*.priority').isIn(['must-have', 'should-have', 'could-have']),
    body('candidateItems.*.teamAssessment.understandingLevel').optional().isIn(['well-understood', 'mostly-understood', 'partially-understood', 'unclear']),
    body('candidateItems.*.teamAssessment.readinessForDevelopment').optional().isIn(['ready', 'mostly-ready', 'needs-clarification', 'not-ready'])
  ],
  handleValidationErrors,
  addCandidateItems
);

// Record team voting on commitment (Development Team)
router.post('/:commitmentId/voting',
  authMiddleware,
  requireRole(['scrum-master', 'developer', 'senior-developer', 'lead-developer']),
  [
    param('commitmentId').isMongoId().withMessage('Invalid commitment ID'),
    body('proposedCommitment').isArray({ min: 1 }).withMessage('Proposed commitment items required'),
    body('proposedCommitment.*.itemId').isMongoId().withMessage('Valid item ID required'),
    body('proposedCommitment.*.storyPoints').isInt({ min: 1 }).withMessage('Story points must be positive'),
    body('votes').isArray({ min: 1 }).withMessage('Team votes required'),
    body('votes.*.memberId').isMongoId().withMessage('Valid member ID required'),
    body('votes.*.vote').isIn(['commit', 'stretch-goal', 'too-ambitious', 'needs-discussion']),
    body('votes.*.confidence').isInt({ min: 1, max: 10 }).withMessage('Confidence must be between 1 and 10'),
    body('votes.*.comments').optional().isLength({ max: 500 }).withMessage('Comments too long'),
    body('roundNumber').optional().isInt({ min: 1 }).withMessage('Round number must be positive')
  ],
  handleValidationErrors,
  recordTeamVoting
);

// Finalize sprint commitment (Requires team consensus)
router.post('/:commitmentId/finalize',
  authMiddleware,
  requireRole(['scrum-master', 'product-owner']),
  [
    param('commitmentId').isMongoId().withMessage('Invalid commitment ID'),
    body('committedItems').isArray({ min: 1 }).withMessage('Committed items required'),
    body('committedItems.*.backlogItemId').isMongoId().withMessage('Valid backlog item ID required'),
    body('committedItems.*.storyPoints').isInt({ min: 1 }).withMessage('Story points must be positive'),
    body('committedItems.*.estimatedHours').isFloat({ min: 0.5 }).withMessage('Estimated hours must be at least 0.5'),
    body('committedItems.*.assignedMembers').isArray({ min: 1 }).withMessage('At least one assigned member required'),
    body('committedItems.*.assignedMembers.*').isMongoId().withMessage('Valid member IDs required'),
    body('committedItems.*.priority').isInt({ min: 1 }).withMessage('Priority must be positive'),
    body('committedItems.*.commitmentType').optional().isIn(['firm-commitment', 'stretch-goal']),
    body('sprintGoal.primary').isLength({ min: 10, max: 200 }).withMessage('Sprint goal must be 10-200 characters'),
    body('sprintGoal.success_criteria').isArray({ min: 1 }).withMessage('Success criteria required'),
    body('sprintGoal.businessValue').optional().isLength({ max: 500 }).withMessage('Business value description too long'),
    body('sprintGoal.stakeholderValue').optional().isLength({ max: 500 }).withMessage('Stakeholder value description too long'),
    body('assumptions').optional().isArray(),
    body('constraints').optional().isArray(),
    body('dependencies').optional().isArray()
  ],
  handleValidationErrors,
  finalizeCommitment
);

// Update daily progress (Development Team)
router.post('/:commitmentId/progress',
  authMiddleware,
  requireRole(['scrum-master', 'developer', 'senior-developer', 'lead-developer']),
  [
    param('commitmentId').isMongoId().withMessage('Invalid commitment ID'),
    body('completedStoryPoints').isFloat({ min: 0 }).withMessage('Completed story points must be non-negative'),
    body('impediments').optional().isArray(),
    body('impediments.*').optional().isLength({ min: 1 }).withMessage('Impediment description required'),
    body('newRisks').optional().isArray(),
    body('newRisks.*').optional().isLength({ min: 1 }).withMessage('Risk description required'),
    body('adjustments').optional().isArray(),
    body('adjustments.*.reason').optional().isLength({ min: 5 }).withMessage('Adjustment reason required'),
    body('adjustments.*.action').optional().isLength({ min: 5 }).withMessage('Adjustment action required'),
    body('adjustments.*.impact').optional().isLength({ min: 5 }).withMessage('Adjustment impact required')
  ],
  handleValidationErrors,
  updateDailyProgress
);

// Conduct mid-sprint review (Scrum Master)
router.post('/:commitmentId/mid-sprint-review',
  authMiddleware,
  requireRole(['scrum-master']),
  [
    param('commitmentId').isMongoId().withMessage('Invalid commitment ID'),
    body('onTrackToMeetCommitment').isBoolean().withMessage('On track status required'),
    body('currentVelocity').optional().isFloat({ min: 0 }).withMessage('Current velocity must be non-negative'),
    body('projectedCompletion').optional().isFloat({ min: 0, max: 100 }).withMessage('Projected completion must be between 0 and 100'),
    body('necessaryAdjustments').optional().isArray(),
    body('teamConfidence').isIn(['very-confident', 'confident', 'somewhat-confident', 'concerned', 'very-concerned']),
    body('escalationNeeded').optional().isBoolean(),
    body('escalationReasons').optional().isArray()
  ],
  handleValidationErrors,
  conductMidSprintReview
);

// Adjust sprint commitment (Requires team consensus and PO approval for scope changes)
router.post('/:commitmentId/adjust',
  authMiddleware,
  requireRole(['scrum-master', 'product-owner']),
  [
    param('commitmentId').isMongoId().withMessage('Invalid commitment ID'),
    body('reason').isIn(['scope-change', 'impediment', 'resource-change', 'external-dependency', 'technical-challenge', 'requirement-clarification']),
    body('adjustmentType').isIn(['scope-reduction', 'scope-addition', 'timeline-adjustment', 'resource-reallocation']),
    body('itemsAffected').optional().isArray(),
    body('itemsAffected.*').optional().isMongoId().withMessage('Valid item IDs required'),
    body('teamConsensus').isBoolean().withMessage('Team consensus status required'),
    body('productOwnerApproval').optional().isBoolean(),
    body('impact').isLength({ min: 10 }).withMessage('Impact description required'),
    body('justification').isLength({ min: 10 }).withMessage('Justification required')
  ],
  handleValidationErrors,
  adjustSprintCommitment
);

// Get commitment analytics for project
router.get('/analytics/:projectId',
  authMiddleware,
  param('projectId').isMongoId().withMessage('Invalid project ID'),
  query('timeframe').optional().isIn(['3months', '6months', '1year']),
  handleValidationErrors,
  getCommitmentAnalytics
);

// Complete commitment retrospective (Scrum Master)
router.post('/:commitmentId/retrospective',
  authMiddleware,
  requireRole(['scrum-master']),
  [
    param('commitmentId').isMongoId().withMessage('Invalid commitment ID'),
    body('commitmentMet').isBoolean().withMessage('Commitment met status required'),
    body('actualVelocity').isFloat({ min: 0 }).withMessage('Actual velocity must be non-negative'),
    body('velocityVariance').optional().isFloat().withMessage('Velocity variance must be numeric'),
    body('whatWorkedWell').isArray().withMessage('What worked well items required'),
    body('whatDidntWork').isArray().withMessage('What didn\'t work items required'),
    body('impedimentsEncountered').optional().isArray(),
    body('lessonsLearned').isArray().withMessage('Lessons learned required'),
    body('estimationAccuracy.overestimated').isArray().withMessage('Overestimated items list required'),
    body('estimationAccuracy.underestimated').isArray().withMessage('Underestimated items list required'),
    body('estimationAccuracy.accurateEstimates').isArray().withMessage('Accurate estimates list required'),
    body('teamDynamics.collaboration').isIn(['excellent', 'good', 'fair', 'needs-improvement']),
    body('teamDynamics.communication').isIn(['excellent', 'good', 'fair', 'needs-improvement']),
    body('teamDynamics.commitmentOwnership').isIn(['excellent', 'good', 'fair', 'needs-improvement']),
    body('teamDynamics.decisionMaking').isIn(['excellent', 'good', 'fair', 'needs-improvement']),
    body('improvementActions').isArray().withMessage('Improvement actions required'),
    body('improvementActions.*.action').isLength({ min: 5 }).withMessage('Action description required'),
    body('improvementActions.*.category').isIn(['estimation', 'planning', 'communication', 'process', 'technical', 'team-dynamics']),
    body('improvementActions.*.priority').isIn(['high', 'medium', 'low']),
    body('improvementActions.*.assignee').optional().isMongoId().withMessage('Valid assignee ID required'),
    body('improvementActions.*.targetDate').optional().isISO8601().withMessage('Valid target date required'),
    body('improvementActions.*.measurableOutcome').optional().isLength({ min: 5 }).withMessage('Measurable outcome required')
  ],
  handleValidationErrors,
  completeCommitmentRetrospective
);

// Utility Routes

// Get commitment by ID
router.get('/:commitmentId',
  authMiddleware,
  param('commitmentId').isMongoId().withMessage('Invalid commitment ID'),
  handleValidationErrors,
  async (req, res) => {
    try {
      const commitment = await SprintCommitment.findById(req.params.commitmentId)
        .populate('sprint', 'sprintNumber startDate endDate status')
        .populate('project', 'name description')
        .populate('createdBy', 'name email role')
        .populate('facilitator', 'name email role')
        .populate('productOwner', 'name email role')
        .populate('developmentTeam.members.userId', 'name email role specializations')
        .populate('candidateItems.backlogItemId', 'title description priority estimatedStoryPoints status')
        .populate('finalCommitment.committedItems.backlogItemId', 'title description priority status')
        .populate('finalCommitment.committedItems.assignedMembers', 'name email role');

      if (!commitment) {
        return res.status(404).json({
          success: false,
          message: 'Sprint commitment not found'
        });
      }

      res.json({
        success: true,
        data: commitment
      });
    } catch (error) {
      console.error('Error fetching commitment:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch commitment',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }
);

// Get commitment validation status
router.get('/:commitmentId/validation',
  authMiddleware,
  param('commitmentId').isMongoId().withMessage('Invalid commitment ID'),
  handleValidationErrors,
  async (req, res) => {
    try {
      const commitment = await SprintCommitment.findById(req.params.commitmentId);
      
      if (!commitment) {
        return res.status(404).json({
          success: false,
          message: 'Sprint commitment not found'
        });
      }

      const feasibilityCheck = commitment.validateCommitmentFeasibility();
      const capacityUtilization = commitment.calculateCapacityUtilization();

      res.json({
        success: true,
        data: {
          feasibilityCheck,
          capacityUtilization,
          commitmentHealth: commitment.commitmentHealth,
          teamConsensusScore: commitment.teamConsensusScore,
          velocityAccuracy: commitment.velocityAccuracy,
          validation: commitment.validation
        }
      });
    } catch (error) {
      console.error('Error getting commitment validation:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to get commitment validation',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }
);

// Get team velocity forecast
router.get('/forecast/:projectId',
  authMiddleware,
  [
    param('projectId').isMongoId().withMessage('Invalid project ID'),
    query('teamMembers').isString().withMessage('Team members required'),
    query('sprintDuration').optional().isInt({ min: 1, max: 4 }).withMessage('Sprint duration must be 1-4 weeks'),
    query('adjustmentFactors').optional().isString()
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const { projectId } = req.params;
      const { teamMembers, sprintDuration = 2, adjustmentFactors } = req.query;

      const memberIds = JSON.parse(teamMembers);
      const adjustments = adjustmentFactors ? JSON.parse(adjustmentFactors) : [];

      // Get velocity history
      const velocityHistory = await SprintCommitment.getTeamVelocityHistory(
        memberIds.map(id => ({ userId: id })),
        projectId,
        6
      );

      // Generate forecast
      const historicalVelocities = velocityHistory.map(h => h.actualVelocity).filter(v => v > 0);
      const forecast = SprintCommitment.generateVelocityForecast(historicalVelocities, adjustments);

      // Calculate team capacity
      const teamData = memberIds.map(id => ({
        userId: id,
        availabilityPercentage: 100,
        plannedVacationDays: 0,
        otherCommitments: []
      }));

      const capacity = SprintCommitment.calculateTeamCapacity(teamData, sprintDuration);

      res.json({
        success: true,
        data: {
          forecast,
          capacity,
          velocityHistory,
          historicalVelocities,
          confidenceLevel: historicalVelocities.length >= 3 ? 'high' : 
                          historicalVelocities.length >= 1 ? 'medium' : 'low'
        }
      });
    } catch (error) {
      console.error('Error getting velocity forecast:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to get velocity forecast',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }
);

module.exports = router;
