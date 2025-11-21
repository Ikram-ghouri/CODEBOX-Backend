const express = require('express');
const router = express.Router();
const { body, param, query, validationResult } = require('express-validator');
const sprintRetrospectiveController = require('../controllers/sprintRetrospectiveController');
const authMiddleware = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');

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

// SCRUM Sprint Retrospective Routes
// Implements timeboxed Sprint Retrospective meetings with team reflection and continuous improvement

// Get sprint retrospectives for a project
router.get('/project/:projectId',
  authMiddleware,
  [
    param('projectId').isMongoId().withMessage('Invalid project ID'),
    query('sprintId').optional().isMongoId().withMessage('Invalid sprint ID'),
    query('status').optional().isIn(['scheduled', 'in-progress', 'completed', 'cancelled']).withMessage('Invalid status'),
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
    query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer')
  ],
  handleValidationErrors,
  sprintRetrospectiveController.getSprintRetrospectives
);

// Get upcoming sprint retrospectives
router.get('/upcoming/:projectId',
  authMiddleware,
  [
    param('projectId').isMongoId().withMessage('Invalid project ID'),
    query('days').optional().isInt({ min: 1, max: 90 }).withMessage('Days must be between 1 and 90')
  ],
  handleValidationErrors,
  sprintRetrospectiveController.getUpcomingRetrospectives
);

// Get sprint retrospective by ID
router.get('/:retrospectiveId',
  authMiddleware,
  [
    param('retrospectiveId').isMongoId().withMessage('Invalid retrospective ID')
  ],
  handleValidationErrors,
  sprintRetrospectiveController.getSprintRetrospectiveById
);

// Create new sprint retrospective
router.post('/',
  authMiddleware,
  requireRole(['scrum-master', 'admin']),
  [
    body('sprintId').isMongoId().withMessage('Sprint ID is required and must be valid'),
    body('projectId').isMongoId().withMessage('Project ID is required and must be valid'),
    body('meetingSchedule.scheduledDate').isISO8601().toDate().withMessage('Valid scheduled date is required'),
    body('meetingSchedule.scheduledTime').matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).withMessage('Valid time format required (HH:MM)'),
    body('meetingSchedule.location').optional().isIn(['virtual', 'physical', 'hybrid']).withMessage('Invalid location type'),
    body('participants.scrumMaster').isMongoId().withMessage('Scrum Master ID is required'),
    body('participants.developmentTeam').isArray().withMessage('Development team must be an array'),
    body('participants.developmentTeam.*').isMongoId().withMessage('All development team members must have valid IDs')
  ],
  handleValidationErrors,
  sprintRetrospectiveController.createSprintRetrospective
);

// Start sprint retrospective meeting
router.post('/:retrospectiveId/start',
  authMiddleware,
  requireRole(['scrum-master']),
  [
    param('retrospectiveId').isMongoId().withMessage('Invalid retrospective ID'),
    body('attendees').optional().isArray().withMessage('Attendees must be an array'),
    body('attendees.*.userId').optional().isMongoId().withMessage('Attendee user ID must be valid'),
    body('attendees.*.role').optional().isIn(['scrum-master', 'developer']).withMessage('Invalid attendee role')
  ],
  handleValidationErrors,
  sprintRetrospectiveController.startSprintRetrospective
);

// Set the stage (Phase 1)
router.post('/:retrospectiveId/set-stage',
  authMiddleware,
  requireRole(['scrum-master']),
  [
    param('retrospectiveId').isMongoId().withMessage('Invalid retrospective ID'),
    body('welcomeMessage').optional().isLength({ max: 500 }).withMessage('Welcome message must not exceed 500 characters'),
    body('retrospectiveGoal').optional().isLength({ max: 500 }).withMessage('Retrospective goal must not exceed 500 characters'),
    body('groundRules').optional().isArray().withMessage('Ground rules must be an array'),
    body('safetyRatings').optional().isArray().withMessage('Safety ratings must be an array'),
    body('safetyRatings.*.teamMemberId').optional().isMongoId().withMessage('Team member ID must be valid'),
    body('safetyRatings.*.rating').optional().isInt({ min: 1, max: 5 }).withMessage('Safety rating must be between 1 and 5'),
    body('iceBreaker.activity').optional().isLength({ max: 300 }).withMessage('Ice breaker activity must not exceed 300 characters'),
    body('iceBreaker.responses').optional().isArray().withMessage('Ice breaker responses must be an array')
  ],
  handleValidationErrors,
  sprintRetrospectiveController.setTheStage
);

// Gather data (Phase 2)
router.post('/:retrospectiveId/gather-data',
  authMiddleware,
  requireRole(['scrum-master', 'developer']),
  [
    param('retrospectiveId').isMongoId().withMessage('Invalid retrospective ID'),
    body('sprintMetrics.velocityAchieved').optional().isNumeric().withMessage('Velocity achieved must be numeric'),
    body('sprintMetrics.qualityMetrics.bugsFound').optional().isInt({ min: 0 }).withMessage('Bugs found must be non-negative integer'),
    body('timelineEvents').optional().isArray().withMessage('Timeline events must be an array'),
    body('timelineEvents.*.event').optional().isLength({ min: 5, max: 200 }).withMessage('Event description must be between 5 and 200 characters'),
    body('timelineEvents.*.impact').optional().isIn(['positive', 'negative', 'neutral']).withMessage('Invalid event impact'),
    body('timelineEvents.*.category').optional().isIn(['technical', 'process', 'team', 'external', 'communication']).withMessage('Invalid event category'),
    body('feelingCards').optional().isArray().withMessage('Feeling cards must be an array'),
    body('feelingCards.*.emotion').optional().isIn(['excited', 'happy', 'satisfied', 'neutral', 'concerned', 'frustrated', 'overwhelmed']).withMessage('Invalid emotion'),
    body('feelingCards.*.intensity').optional().isInt({ min: 1, max: 10 }).withMessage('Intensity must be between 1 and 10')
  ],
  handleValidationErrors,
  sprintRetrospectiveController.gatherData
);

// Add insight (Phase 3)
router.post('/:retrospectiveId/insights',
  authMiddleware,
  requireRole(['scrum-master', 'developer']),
  [
    param('retrospectiveId').isMongoId().withMessage('Invalid retrospective ID'),
    body('phase').isIn(['whatWentWell', 'whatDidntGoWell', 'puzzles']).withMessage('Invalid insight phase'),
    body('insight.description').isLength({ min: 10, max: 500 }).withMessage('Insight description must be between 10 and 500 characters'),
    body('insight.category').isIn(['process', 'teamwork', 'technical', 'communication', 'tools', 'environment']).withMessage('Invalid insight category'),
    body('insight.impact').optional().isIn(['high', 'medium', 'low']).withMessage('Invalid impact level'),
    body('insight.severity').optional().isIn(['critical', 'high', 'medium', 'low']).withMessage('Invalid severity level'),
    body('insight.frequency').optional().isIn(['always', 'often', 'sometimes', 'rarely']).withMessage('Invalid frequency'),
    body('insight.question').optional().isLength({ max: 300 }).withMessage('Question must not exceed 300 characters'),
    body('insight.context').optional().isLength({ max: 500 }).withMessage('Context must not exceed 500 characters')
  ],
  handleValidationErrors,
  sprintRetrospectiveController.addInsight
);

// Vote on insight
router.post('/:retrospectiveId/insights/:insightId/vote',
  authMiddleware,
  requireRole(['scrum-master', 'developer']),
  [
    param('retrospectiveId').isMongoId().withMessage('Invalid retrospective ID'),
    param('insightId').isAlphanumeric().withMessage('Invalid insight ID'),
    body('phase').isIn(['whatWentWell', 'whatDidntGoWell', 'puzzles']).withMessage('Invalid insight phase'),
    body('voteType').optional().isIn(['dot-vote', 'thumb-up', 'priority-vote']).withMessage('Invalid vote type')
  ],
  handleValidationErrors,
  sprintRetrospectiveController.voteOnInsight
);

// Add improvement action (Phase 4)
router.post('/:retrospectiveId/improvement-actions',
  authMiddleware,
  requireRole(['scrum-master', 'developer']),
  [
    param('retrospectiveId').isMongoId().withMessage('Invalid retrospective ID'),
    body('title').isLength({ min: 10, max: 200 }).withMessage('Action title must be between 10 and 200 characters'),
    body('description').isLength({ min: 20, max: 1000 }).withMessage('Action description must be between 20 and 1000 characters'),
    body('category').isIn(['process-improvement', 'team-building', 'technical-improvement', 'communication', 'tools', 'environment']).withMessage('Invalid action category'),
    body('priority').isIn(['urgent', 'high', 'medium', 'low']).withMessage('Invalid priority'),
    body('effort').isIn(['low', 'medium', 'high']).withMessage('Invalid effort level'),
    body('impact').isIn(['low', 'medium', 'high']).withMessage('Invalid impact level'),
    body('assignedTo').isArray().withMessage('Assigned to must be an array'),
    body('assignedTo.*').isMongoId().withMessage('All assigned users must have valid IDs'),
    body('dueDate').optional().isISO8601().toDate().withMessage('Due date must be valid'),
    body('successCriteria').isLength({ min: 10, max: 500 }).withMessage('Success criteria must be between 10 and 500 characters'),
    body('estimatedCompletionSprint').optional().isInt({ min: 1 }).withMessage('Estimated completion sprint must be positive integer')
  ],
  handleValidationErrors,
  sprintRetrospectiveController.addImprovementAction
);

// Vote on improvement action
router.post('/:retrospectiveId/improvement-actions/:actionId/vote',
  authMiddleware,
  requireRole(['scrum-master', 'developer']),
  [
    param('retrospectiveId').isMongoId().withMessage('Invalid retrospective ID'),
    param('actionId').isAlphanumeric().withMessage('Invalid action ID'),
    body('voteCount').optional().isInt({ min: 1, max: 10 }).withMessage('Vote count must be between 1 and 10')
  ],
  handleValidationErrors,
  sprintRetrospectiveController.voteOnImprovementAction
);

// Close retrospective (Phase 5)
router.post('/:retrospectiveId/close',
  authMiddleware,
  requireRole(['scrum-master']),
  [
    param('retrospectiveId').isMongoId().withMessage('Invalid retrospective ID'),
    body('summaryOfActions').optional().isLength({ max: 1000 }).withMessage('Summary must not exceed 1000 characters'),
    body('teamSentimentRatings').optional().isArray().withMessage('Team sentiment ratings must be an array'),
    body('teamSentimentRatings.*.teamMemberId').optional().isMongoId().withMessage('Team member ID must be valid'),
    body('teamSentimentRatings.*.rating').optional().isInt({ min: 1, max: 10 }).withMessage('Sentiment rating must be between 1 and 10'),
    body('retrospectiveRatings').optional().isArray().withMessage('Retrospective ratings must be an array'),
    body('retrospectiveRatings.*.teamMemberId').optional().isMongoId().withMessage('Team member ID must be valid'),
    body('retrospectiveRatings.*.rating').optional().isInt({ min: 1, max: 5 }).withMessage('Retrospective rating must be between 1 and 5'),
    body('appreciations').optional().isArray().withMessage('Appreciations must be an array'),
    body('appreciations.*.from').optional().isMongoId().withMessage('From user ID must be valid'),
    body('appreciations.*.to').optional().isMongoId().withMessage('To user ID must be valid'),
    body('appreciations.*.message').optional().isLength({ min: 5, max: 300 }).withMessage('Appreciation message must be between 5 and 300 characters'),
    body('appreciations.*.category').optional().isIn(['collaboration', 'technical-skill', 'leadership', 'problem-solving', 'communication', 'support']).withMessage('Invalid appreciation category')
  ],
  handleValidationErrors,
  sprintRetrospectiveController.closeRetrospective
);

// End sprint retrospective meeting
router.post('/:retrospectiveId/end',
  authMiddleware,
  requireRole(['scrum-master']),
  [
    param('retrospectiveId').isMongoId().withMessage('Invalid retrospective ID'),
    body('facilitation.participationMetrics.participationBalance').optional().isFloat({ min: 0, max: 1 }).withMessage('Participation balance must be between 0 and 1'),
    body('facilitation.facilitation.timeManagement').optional().isInt({ min: 1, max: 10 }).withMessage('Time management score must be between 1 and 10'),
    body('facilitation.facilitation.engagementLevel').optional().isInt({ min: 1, max: 10 }).withMessage('Engagement level must be between 1 and 10'),
    body('effectiveness.improvementTrends.processMaturity').optional().isInt({ min: 1, max: 5 }).withMessage('Process maturity must be between 1 and 5'),
    body('effectiveness.improvementTrends.teamCoheation').optional().isInt({ min: 1, max: 10 }).withMessage('Team cohesion must be between 1 and 10'),
    body('overtimeReason').optional().isLength({ max: 200 }).withMessage('Overtime reason must not exceed 200 characters')
  ],
  handleValidationErrors,
  sprintRetrospectiveController.endSprintRetrospective
);

// Record timer intervention
router.post('/:retrospectiveId/timer-intervention',
  authMiddleware,
  requireRole(['scrum-master']),
  [
    param('retrospectiveId').isMongoId().withMessage('Invalid retrospective ID'),
    body('type').isIn(['30-minute-warning', '15-minute-warning', '5-minute-warning', 'time-up', 'overtime-alert']).withMessage('Invalid intervention type'),
    body('action').isIn(['warning-given', 'time-extension-requested', 'meeting-continued', 'meeting-concluded']).withMessage('Invalid action'),
    body('facilitatorNotes').optional().isLength({ max: 500 }).withMessage('Facilitator notes must not exceed 500 characters')
  ],
  handleValidationErrors,
  sprintRetrospectiveController.recordTimerIntervention
);

// Get sprint retrospective metrics
router.get('/metrics/:projectId',
  authMiddleware,
  [
    param('projectId').isMongoId().withMessage('Invalid project ID'),
    query('sprintId').optional().isMongoId().withMessage('Invalid sprint ID')
  ],
  handleValidationErrors,
  sprintRetrospectiveController.getSprintRetrospectiveMetrics
);

// Get timer status for active retrospective
router.get('/:retrospectiveId/timer-status',
  authMiddleware,
  [
    param('retrospectiveId').isMongoId().withMessage('Invalid retrospective ID')
  ],
  handleValidationErrors,
  sprintRetrospectiveController.getTimerStatus
);

// Update improvement action status
router.patch('/:retrospectiveId/improvement-actions/:actionId',
  authMiddleware,
  requireRole(['scrum-master', 'developer']),
  [
    param('retrospectiveId').isMongoId().withMessage('Invalid retrospective ID'),
    param('actionId').isAlphanumeric().withMessage('Action ID must be alphanumeric'),
    body('status').isIn(['open', 'in-progress', 'completed', 'cancelled', 'deferred']).withMessage('Invalid status'),
    body('completionPercentage').optional().isInt({ min: 0, max: 100 }).withMessage('Completion percentage must be between 0 and 100'),
    body('blockers').optional().isArray().withMessage('Blockers must be an array'),
    body('outcomes').optional().isLength({ max: 1000 }).withMessage('Outcomes must not exceed 1000 characters')
  ],
  handleValidationErrors,
  sprintRetrospectiveController.updateImprovementActionStatus
);

// Utility routes for Sprint Retrospective management

// Get retrospective techniques and templates
router.get('/techniques/available',
  authMiddleware,
  async (req, res) => {
    try {
      const techniques = {
        setStage: [
          {
            name: 'Safety Check',
            description: 'Rate safety level 1-5 for open discussion',
            duration: '5 minutes',
            suitable: 'All teams'
          },
          {
            name: 'Working Agreements',
            description: 'Establish ground rules for retrospective',
            duration: '5 minutes',
            suitable: 'New teams'
          }
        ],
        gatherData: [
          {
            name: 'Timeline',
            description: 'Create chronological view of sprint events',
            duration: '15-20 minutes',
            suitable: 'Event-driven sprints'
          },
          {
            name: 'Feeling Cards',
            description: 'Express emotions about sprint experience',
            duration: '10-15 minutes',
            suitable: 'Team building focus'
          }
        ],
        generateInsights: [
          {
            name: 'Mad Sad Glad',
            description: 'Categorize experiences into emotions',
            duration: '20-30 minutes',
            suitable: 'Emotional processing'
          },
          {
            name: 'What Went Well / What Didn\'t Go Well',
            description: 'Simple categorization of experiences',
            duration: '15-25 minutes',
            suitable: 'Most teams'
          },
          {
            name: 'Start Stop Continue',
            description: 'Actions to start, stop, and continue',
            duration: '20-30 minutes',
            suitable: 'Action-focused teams'
          }
        ],
        decideActions: [
          {
            name: 'Dot Voting',
            description: 'Vote on most important items to address',
            duration: '10-15 minutes',
            suitable: 'Prioritization needed'
          },
          {
            name: 'Force Field Analysis',
            description: 'Analyze driving and restraining forces',
            duration: '20-30 minutes',
            suitable: 'Complex problems'
          }
        ],
        close: [
          {
            name: 'Appreciations',
            description: 'Share positive feedback with team members',
            duration: '10-15 minutes',
            suitable: 'Team building'
          },
          {
            name: 'Temperature Reading',
            description: 'Rate satisfaction with retrospective',
            duration: '5 minutes',
            suitable: 'Process improvement'
          }
        ]
      };
      
      res.status(200).json({
        success: true,
        data: techniques
      });
    } catch (error) {
      console.error('Error fetching retrospective techniques:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch retrospective techniques',
        error: error.message
      });
    }
  }
);

// Get retrospective templates based on sprint duration
router.get('/templates/duration/:weeks',
  authMiddleware,
  [
    param('weeks').isInt({ min: 1, max: 4 }).withMessage('Sprint duration must be between 1 and 4 weeks')
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const { weeks } = req.params;
      const duration = parseInt(weeks);
      
      // SCRUM guideline: 45 minutes per week of Sprint duration, max 3 hours
      const targetDuration = Math.min(duration * 45, 180); // minutes
      
      const template = {
        duration: targetDuration,
        phases: {
          setTheStage: {
            allocatedTime: Math.floor(targetDuration * 0.08), // 8%
            activities: ['Welcome', 'Goal Setting', 'Safety Check', 'Ground Rules'],
            description: 'Create safe environment and set expectations'
          },
          gatherData: {
            allocatedTime: Math.floor(targetDuration * 0.25), // 25%
            activities: ['Sprint Metrics Review', 'Timeline Creation', 'Feeling Cards'],
            description: 'Collect objective and subjective data about the Sprint'
          },
          generateInsights: {
            allocatedTime: Math.floor(targetDuration * 0.33), // 33%
            activities: ['What Went Well', 'What Didn\'t Go Well', 'Pattern Identification'],
            description: 'Analyze data to generate insights and understanding'
          },
          decideWhatToDo: {
            allocatedTime: Math.floor(targetDuration * 0.25), // 25%
            activities: ['Improvement Actions', 'Voting', 'Commitment Making'],
            description: 'Create actionable plans for continuous improvement'
          },
          closeRetrospective: {
            allocatedTime: Math.floor(targetDuration * 0.08), // 8%
            activities: ['Appreciations', 'Summary', 'Retrospective Rating'],
            description: 'Wrap up with positive energy and feedback'
          }
        },
        scrumGuidelines: {
          purpose: 'Inspect how the last Sprint went with regards to individuals, interactions, processes, tools, and their Definition of Done',
          participants: ['Development Team', 'Scrum Master'],
          outcomes: [
            'Identified ways to increase quality and effectiveness',
            'Created action items for next Sprint',
            'Adapted Definition of Done if appropriate',
            'Planned process improvements'
          ]
        }
      };
      
      res.status(200).json({
        success: true,
        data: template
      });
    } catch (error) {
      console.error('Error generating retrospective template:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to generate retrospective template',
        error: error.message
      });
    }
  }
);

// Get active retrospectives requiring attention
router.get('/active/attention-required',
  authMiddleware,
  async (req, res) => {
    try {
      const currentTime = new Date();
      
      // Find retrospectives that need attention
      const retrospectivesNeedingAttention = await SprintRetrospective.find({
        $or: [
          // Retrospectives scheduled for today but not started
          {
            status: 'scheduled',
            'meetingSchedule.scheduledDate': {
              $gte: new Date(currentTime.getFullYear(), currentTime.getMonth(), currentTime.getDate()),
              $lt: new Date(currentTime.getFullYear(), currentTime.getMonth(), currentTime.getDate() + 1)
            }
          },
          // Retrospectives that are overtime
          {
            status: 'in-progress',
            'timeboxing.timeboxCompliance': 'overtime'
          },
          // Retrospectives with pending improvement actions
          {
            status: 'completed',
            'retrospectiveStructure.decideWhatToDo.improvementActions.status': { $in: ['open', 'in-progress'] },
            'retrospectiveStructure.decideWhatToDo.improvementActions.dueDate': { $lte: new Date(currentTime.getTime() + 7 * 24 * 60 * 60 * 1000) } // Due within 7 days
          }
        ]
      })
      .populate('sprint', 'sprintNumber')
      .populate('project', 'name')
      .populate('participants.scrumMaster', 'name email')
      .sort({ 'meetingSchedule.scheduledDate': 1 });
      
      res.status(200).json({
        success: true,
        data: retrospectivesNeedingAttention
      });
    } catch (error) {
      console.error('Error fetching retrospectives needing attention:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch retrospectives needing attention',
        error: error.message
      });
    }
  }
);

// Get improvement actions summary across retrospectives
router.get('/improvement-actions/summary/:projectId',
  authMiddleware,
  [
    param('projectId').isMongoId().withMessage('Invalid project ID'),
    query('status').optional().isIn(['open', 'in-progress', 'completed', 'cancelled', 'deferred']).withMessage('Invalid status'),
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100')
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const { projectId } = req.params;
      const { status, limit = 50 } = req.query;
      
      const matchQuery = { project: projectId };
      if (status) {
        matchQuery['retrospectiveStructure.decideWhatToDo.improvementActions.status'] = status;
      }
      
      const retrospectives = await SprintRetrospective.find(matchQuery)
        .populate('sprint', 'sprintNumber')
        .populate('retrospectiveStructure.decideWhatToDo.improvementActions.assignedTo', 'name email')
        .sort({ 'meetingSchedule.scheduledDate': -1 });
      
      let allActions = [];
      retrospectives.forEach(retro => {
        if (retro.retrospectiveStructure?.decideWhatToDo?.improvementActions) {
          retro.retrospectiveStructure.decideWhatToDo.improvementActions.forEach(action => {
            if (!status || action.status === status) {
              allActions.push({
                ...action.toObject(),
                retrospectiveId: retro._id,
                sprintNumber: retro.sprint?.sprintNumber,
                retrospectiveDate: retro.meetingSchedule.scheduledDate
              });
            }
          });
        }
      });
      
      // Sort by priority and due date
      allActions.sort((a, b) => {
        const priorityOrder = { urgent: 4, high: 3, medium: 2, low: 1 };
        if (priorityOrder[a.priority] !== priorityOrder[b.priority]) {
          return priorityOrder[b.priority] - priorityOrder[a.priority];
        }
        if (a.dueDate && b.dueDate) {
          return new Date(a.dueDate) - new Date(b.dueDate);
        }
        return 0;
      });
      
      allActions = allActions.slice(0, limit);
      
      res.status(200).json({
        success: true,
        data: allActions
      });
    } catch (error) {
      console.error('Error getting improvement actions summary:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to get improvement actions summary',
        error: error.message
      });
    }
  }
);

module.exports = router;
