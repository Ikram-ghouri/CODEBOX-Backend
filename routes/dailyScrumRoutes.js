const express = require('express');
const router = express.Router();
const {
  getDailyScrums,
  getTodaysMeetings,
  createDailyScrum,
  generateSprintDailyScrums,
  startMeeting,
  addYesterdayUpdate,
  addTodayPlan,
  addImpediment,
  recordTimerIntervention,
  endMeeting,
  getTeamEffectivenessMetrics,
  updateActionItemStatus,
  updateImpedimentStatus
} = require('../controllers/dailyScrumController');

const authMiddleware = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const { validateDailyScrumAccess } = require('../middleware/scrumRules');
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

// SCRUM Daily Scrum Routes
// Implements 15-minute timeboxed meetings for Development Team synchronization

// Get today's meetings for current user
router.get('/today',
  authMiddleware,
  query('date').optional().isISO8601().withMessage('Valid date required'),
  handleValidationErrors,
  getTodaysMeetings
);

// Get daily scrums for project/sprint
router.get('/project/:projectId',
  authMiddleware,
  [
    param('projectId').isMongoId().withMessage('Invalid project ID'),
    query('sprintId').optional().isMongoId().withMessage('Invalid sprint ID'),
    query('status').optional().isIn(['scheduled', 'in-progress', 'completed', 'cancelled', 'rescheduled']),
    query('date').optional().isISO8601().withMessage('Valid date required'),
    query('limit').optional().isInt({ min: 1, max: 50 }).withMessage('Limit must be between 1 and 50'),
    query('page').optional().isInt({ min: 1 }).withMessage('Page must be greater than 0')
  ],
  handleValidationErrors,
  getDailyScrums
);

// Get daily scrums for specific sprint
router.get('/sprint/:sprintId',
  authMiddleware,
  [
    param('sprintId').isMongoId().withMessage('Invalid sprint ID'),
    query('status').optional().isIn(['scheduled', 'in-progress', 'completed', 'cancelled', 'rescheduled']),
    query('limit').optional().isInt({ min: 1, max: 50 }).withMessage('Limit must be between 1 and 50'),
    query('page').optional().isInt({ min: 1 }).withMessage('Page must be greater than 0')
  ],
  handleValidationErrors,
  (req, res, next) => {
    req.params.projectId = null; // Handle sprint-specific route
    next();
  },
  getDailyScrums
);

// Create single daily scrum meeting (Scrum Master)
router.post('/',
  authMiddleware,
  requireRole(['scrum-master', 'lead-developer']),
  [
    body('sprintId').isMongoId().withMessage('Valid sprint ID is required'),
    body('projectId').isMongoId().withMessage('Valid project ID is required'),
    body('meetingSchedule.scheduledDate').isISO8601().withMessage('Valid scheduled date required'),
    body('meetingSchedule.scheduledTime').matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).withMessage('Valid time format required (HH:MM)'),
    body('meetingSchedule.duration').optional().isInt({ min: 10, max: 15 }).withMessage('Duration must be 10-15 minutes (SCRUM guideline)'),
    body('meetingSchedule.timeZone').isString().withMessage('Time zone required'),
    body('meetingSchedule.location').optional().isIn(['physical', 'virtual', 'hybrid']),
    body('meetingSchedule.meetingLink').optional().isURL().withMessage('Valid meeting link required'),
    body('developmentTeam.scrumMaster').isMongoId().withMessage('Valid Scrum Master ID required'),
    body('developmentTeam.teamMembers').isArray({ min: 1 }).withMessage('At least one team member required'),
    body('developmentTeam.teamMembers.*.userId').isMongoId().withMessage('Valid user ID required for team members'),
    body('developmentTeam.teamMembers.*.role').isIn(['developer', 'senior-developer', 'lead-developer', 'architect', 'qa-engineer', 'devops-engineer']),
    body('developmentTeam.observers').optional().isArray(),
    body('developmentTeam.observers.*.userId').optional().isMongoId().withMessage('Valid user ID required for observers'),
    body('developmentTeam.observers.*.role').optional().isIn(['product-owner', 'stakeholder', 'manager']),
    body('recurringPattern.isRecurring').optional().isBoolean(),
    body('recurringPattern.frequency').optional().isIn(['daily', 'weekdays-only', 'custom']),
    body('recurringPattern.daysOfWeek').optional().isArray()
  ],
  handleValidationErrors,
  createDailyScrum
);

// Generate daily scrums for entire sprint (Scrum Master)
router.post('/generate-sprint/:sprintId',
  authMiddleware,
  requireRole(['scrum-master', 'lead-developer']),
  [
    param('sprintId').isMongoId().withMessage('Invalid sprint ID'),
    body('projectId').isMongoId().withMessage('Valid project ID required'),
    body('facilitatorId').optional().isMongoId().withMessage('Valid facilitator ID required'),
    body('meetingTime').optional().matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).withMessage('Valid time format required (HH:MM)'),
    body('skipWeekends').optional().isBoolean()
  ],
  handleValidationErrors,
  generateSprintDailyScrums
);

// Start daily scrum meeting (Scrum Master or Development Team)
// Start daily scrum meeting - Development Team Only (SCRUM RULE)
router.post('/:meetingId/start',
  authMiddleware,
  validateDailyScrumAccess,
  requireRole(['scrum-master', 'developer', 'senior-developer', 'lead-developer']),
  [
    param('meetingId').isMongoId().withMessage('Invalid meeting ID'),
    body('attendees').optional().isArray(),
    body('attendees.*.userId').optional().isMongoId().withMessage('Valid user ID required for attendees'),
    body('attendees.*.status').optional().isIn(['present', 'absent', 'late'])
  ],
  handleValidationErrors,
  startMeeting
);

// Add yesterday update (Development Team member) - Team Only (SCRUM RULE)
router.post('/:meetingId/yesterday-update',
  authMiddleware,
  validateDailyScrumAccess,
  requireRole(['developer', 'senior-developer', 'lead-developer', 'architect', 'qa-engineer', 'devops-engineer']),
  [
    param('meetingId').isMongoId().withMessage('Invalid meeting ID'),
    body('teamMemberId').isMongoId().withMessage('Valid team member ID required'),
    body('accomplishments').isArray().withMessage('Accomplishments array required'),
    body('accomplishments.*.taskId').optional().isMongoId().withMessage('Valid task ID required'),
    body('accomplishments.*.taskTitle').isLength({ min: 1, max: 100 }).withMessage('Task title required (1-100 characters)'),
    body('accomplishments.*.status').isIn(['completed', 'in-progress', 'blocked', 'testing']),
    body('accomplishments.*.timeSpent').optional().isFloat({ min: 0 }).withMessage('Time spent must be non-negative'),
    body('accomplishments.*.notes').optional().isLength({ max: 500 }).withMessage('Notes too long (max 500 characters)'),
    body('challenges').optional().isArray(),
    body('challenges.*').optional().isLength({ min: 1, max: 200 }).withMessage('Challenge description required (1-200 characters)'),
    body('learnings').optional().isArray(),
    body('learnings.*').optional().isLength({ min: 1, max: 200 }).withMessage('Learning description required (1-200 characters)'),
    body('speakingDuration').optional().isInt({ min: 0, max: 300 }).withMessage('Speaking duration must be 0-300 seconds (5 minutes max)')
  ],
  handleValidationErrors,
  addYesterdayUpdate
);

// Add today plan (Development Team member)
router.post('/:meetingId/today-plan',
  authMiddleware,
  requireRole(['developer', 'senior-developer', 'lead-developer', 'architect', 'qa-engineer', 'devops-engineer']),
  [
    param('meetingId').isMongoId().withMessage('Invalid meeting ID'),
    body('teamMemberId').isMongoId().withMessage('Valid team member ID required'),
    body('plannedTasks').isArray().withMessage('Planned tasks array required'),
    body('plannedTasks.*.taskId').optional().isMongoId().withMessage('Valid task ID required'),
    body('plannedTasks.*.taskTitle').isLength({ min: 1, max: 100 }).withMessage('Task title required (1-100 characters)'),
    body('plannedTasks.*.priority').optional().isIn(['high', 'medium', 'low']),
    body('plannedTasks.*.estimatedTime').optional().isFloat({ min: 0 }).withMessage('Estimated time must be non-negative'),
    body('plannedTasks.*.dependencies').optional().isArray(),
    body('plannedTasks.*.riskFactors').optional().isArray(),
    body('goals').optional().isArray(),
    body('goals.*').optional().isLength({ min: 1, max: 200 }).withMessage('Goal description required (1-200 characters)'),
    body('collaborationNeeds').optional().isArray(),
    body('collaborationNeeds.*.withMember').optional().isMongoId().withMessage('Valid member ID required'),
    body('collaborationNeeds.*.purpose').optional().isLength({ min: 1, max: 200 }).withMessage('Collaboration purpose required'),
    body('collaborationNeeds.*.urgency').optional().isIn(['urgent', 'today', 'this-week']),
    body('speakingDuration').optional().isInt({ min: 0, max: 300 }).withMessage('Speaking duration must be 0-300 seconds (5 minutes max)')
  ],
  handleValidationErrors,
  addTodayPlan
);

// Add impediment (Development Team member)
router.post('/:meetingId/impediment',
  authMiddleware,
  requireRole(['developer', 'senior-developer', 'lead-developer', 'architect', 'qa-engineer', 'devops-engineer']),
  [
    param('meetingId').isMongoId().withMessage('Invalid meeting ID'),
    body('title').isLength({ min: 5, max: 100 }).withMessage('Impediment title required (5-100 characters)'),
    body('description').isLength({ min: 10, max: 500 }).withMessage('Impediment description required (10-500 characters)'),
    body('category').isIn(['technical', 'resource', 'external-dependency', 'process', 'knowledge', 'tool', 'environment', 'communication']),
    body('severity').isIn(['blocking', 'high', 'medium', 'low']),
    body('impact').isIn(['sprint-goal-risk', 'delay-risk', 'quality-risk', 'team-morale', 'minor']),
    body('affectedTasks').optional().isArray(),
    body('affectedTasks.*').optional().isMongoId().withMessage('Valid task ID required'),
    body('affectedTeamMembers').optional().isArray(),
    body('affectedTeamMembers.*').optional().isMongoId().withMessage('Valid team member ID required'),
    body('estimatedResolutionTime').optional().isLength({ max: 100 }).withMessage('Resolution time description too long'),
    body('actionRequired').isIn(['scrum-master', 'product-owner', 'external-team', 'management', 'team-internal']),
    body('assignedTo').optional().isMongoId().withMessage('Valid assignee ID required'),
    body('targetResolution').optional().isISO8601().withMessage('Valid target resolution date required')
  ],
  handleValidationErrors,
  addImpediment
);

// Record timer intervention (Scrum Master)
router.post('/:meetingId/timer-intervention',
  authMiddleware,
  requireRole(['scrum-master']),
  [
    param('meetingId').isMongoId().withMessage('Invalid meeting ID'),
    body('type').isIn(['5-minute-warning', '2-minute-warning', '1-minute-warning', 'time-up', 'overtime-alert']),
    body('memberWarned').optional().isMongoId().withMessage('Valid member ID required'),
    body('action').isIn(['warning-given', 'topic-deferred', 'meeting-extended', 'discussion-stopped']),
    body('facilitatorNotes').optional().isLength({ max: 500 }).withMessage('Facilitator notes too long (max 500 characters)')
  ],
  handleValidationErrors,
  recordTimerIntervention
);

// End daily scrum meeting (Scrum Master or Development Team)
router.post('/:meetingId/end',
  authMiddleware,
  requireRole(['scrum-master', 'developer', 'senior-developer', 'lead-developer']),
  [
    param('meetingId').isMongoId().withMessage('Invalid meeting ID'),
    body('meetingEffectiveness.synchronizationScore').optional().isInt({ min: 1, max: 10 }).withMessage('Synchronization score must be 1-10'),
    body('meetingEffectiveness.effectivenessIndicators.allMembersParticipated').optional().isBoolean(),
    body('meetingEffectiveness.effectivenessIndicators.impedimentsIdentified').optional().isBoolean(),
    body('meetingEffectiveness.effectivenessIndicators.coordinationAchieved').optional().isBoolean(),
    body('meetingEffectiveness.effectivenessIndicators.sprintGoalAlignment').optional().isBoolean(),
    body('meetingEffectiveness.effectivenessIndicators.timeboxRespected').optional().isBoolean(),
    body('meetingEffectiveness.effectivenessIndicators.actionItemsCreated').optional().isBoolean(),
    body('meetingEffectiveness.teamFeedback').optional().isArray(),
    body('meetingEffectiveness.teamFeedback.*.memberId').optional().isMongoId().withMessage('Valid member ID required'),
    body('meetingEffectiveness.teamFeedback.*.rating').optional().isInt({ min: 1, max: 5 }).withMessage('Rating must be 1-5'),
    body('meetingEffectiveness.teamFeedback.*.feedback').optional().isLength({ max: 500 }).withMessage('Feedback too long'),
    body('meetingEffectiveness.scrumMasterAssessment.facilitationQuality').optional().isIn(['excellent', 'good', 'fair', 'needs-improvement']),
    body('meetingEffectiveness.scrumMasterAssessment.timeManagement').optional().isIn(['excellent', 'good', 'fair', 'needs-improvement']),
    body('meetingEffectiveness.scrumMasterAssessment.impedimentHandling').optional().isIn(['excellent', 'good', 'fair', 'needs-improvement']),
    body('meetingEffectiveness.scrumMasterAssessment.teamEngagement').optional().isIn(['excellent', 'good', 'fair', 'needs-improvement']),
    body('artifacts.meetingNotes').optional().isLength({ max: 2000 }).withMessage('Meeting notes too long'),
    body('artifacts.keyDecisions').optional().isArray(),
    body('artifacts.deferredTopics').optional().isArray(),
    body('artifacts.deferredTopics.*.topic').optional().isLength({ min: 1, max: 200 }).withMessage('Deferred topic description required'),
    body('artifacts.deferredTopics.*.reason').optional().isLength({ min: 1, max: 200 }).withMessage('Deferral reason required'),
    body('artifacts.deferredTopics.*.scheduledFor').optional().isISO8601().withMessage('Valid scheduled date required'),
    body('artifacts.deferredTopics.*.assignedTo').optional().isMongoId().withMessage('Valid assignee ID required'),
    body('actionItems').optional().isArray(),
    body('actionItems.*.description').optional().isLength({ min: 5, max: 200 }).withMessage('Action item description required (5-200 characters)'),
    body('actionItems.*.assignee').optional().isMongoId().withMessage('Valid assignee ID required'),
    body('actionItems.*.category').optional().isIn(['impediment-removal', 'coordination', 'clarification', 'escalation', 'follow-up']),
    body('actionItems.*.priority').optional().isIn(['urgent', 'high', 'medium', 'low']),
    body('actionItems.*.dueDate').optional().isISO8601().withMessage('Valid due date required'),
    body('overtimeReason').optional().isLength({ max: 500 }).withMessage('Overtime reason too long')
  ],
  handleValidationErrors,
  endMeeting
);

// Get team effectiveness metrics
router.get('/metrics/effectiveness/:projectId',
  authMiddleware,
  [
    param('projectId').isMongoId().withMessage('Invalid project ID'),
    query('timeframe').optional().isInt({ min: 7, max: 365 }).withMessage('Timeframe must be 7-365 days')
  ],
  handleValidationErrors,
  getTeamEffectivenessMetrics
);

// Update action item status
router.put('/:meetingId/action-item/:actionId',
  authMiddleware,
  requireRole(['scrum-master', 'developer', 'senior-developer', 'lead-developer']),
  [
    param('meetingId').isMongoId().withMessage('Invalid meeting ID'),
    param('actionId').isLength({ min: 1 }).withMessage('Valid action ID required'),
    body('status').isIn(['open', 'in-progress', 'completed', 'deferred', 'cancelled']),
    body('resolutionNotes').optional().isLength({ max: 500 }).withMessage('Resolution notes too long')
  ],
  handleValidationErrors,
  updateActionItemStatus
);

// Update impediment status
router.put('/:meetingId/impediment/:impedimentId',
  authMiddleware,
  requireRole(['scrum-master', 'developer', 'senior-developer', 'lead-developer']),
  [
    param('meetingId').isMongoId().withMessage('Invalid meeting ID'),
    param('impedimentId').isLength({ min: 1 }).withMessage('Valid impediment ID required'),
    body('status').isIn(['new', 'in-progress', 'escalated', 'resolved', 'closed']),
    body('resolutionNotes').optional().isLength({ max: 500 }).withMessage('Resolution notes too long'),
    body('assignedTo').optional().isMongoId().withMessage('Valid assignee ID required')
  ],
  handleValidationErrors,
  updateImpedimentStatus
);

// Utility Routes

// Get daily scrum by ID
router.get('/:meetingId',
  authMiddleware,
  param('meetingId').isMongoId().withMessage('Invalid meeting ID'),
  handleValidationErrors,
  async (req, res) => {
    try {
      const meeting = await DailyScrum.findById(req.params.meetingId)
        .populate('sprint', 'sprintNumber startDate endDate status')
        .populate('project', 'name description')
        .populate('developmentTeam.teamMembers.userId', 'name email role avatar')
        .populate('developmentTeam.scrumMaster', 'name email role avatar')
        .populate('developmentTeam.observers.userId', 'name email role')
        .populate('facilitatedBy', 'name email role')
        .populate('actionItems.assignee', 'name email role')
        .populate('meetingStructure.impediments.raisedBy', 'name email role')
        .populate('meetingStructure.impediments.assignedTo', 'name email role');

      if (!meeting) {
        return res.status(404).json({
          success: false,
          message: 'Daily Scrum meeting not found'
        });
      }

      res.json({
        success: true,
        data: meeting
      });
    } catch (error) {
      console.error('Error fetching daily scrum:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch daily scrum',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }
);

// Get meeting timer status
router.get('/:meetingId/timer-status',
  authMiddleware,
  param('meetingId').isMongoId().withMessage('Invalid meeting ID'),
  handleValidationErrors,
  async (req, res) => {
    try {
      const meeting = await DailyScrum.findById(req.params.meetingId).select('timeboxing meetingSchedule status');
      
      if (!meeting) {
        return res.status(404).json({
          success: false,
          message: 'Daily Scrum meeting not found'
        });
      }

      let timeRemaining = 0;
      let isOvertime = false;
      let currentDuration = 0;

      if (meeting.status === 'in-progress' && meeting.timeboxing?.actualStartTime) {
        const now = new Date();
        const startTime = new Date(meeting.timeboxing.actualStartTime);
        currentDuration = Math.floor((now - startTime) / (1000 * 60)); // minutes
        
        const targetDuration = meeting.meetingSchedule.duration || 15;
        timeRemaining = Math.max(0, targetDuration - currentDuration);
        isOvertime = currentDuration > targetDuration;
      }

      res.json({
        success: true,
        data: {
          status: meeting.status,
          targetDuration: meeting.meetingSchedule.duration || 15,
          currentDuration,
          timeRemaining,
          isOvertime,
          timeboxCompliance: meeting.timeboxing?.timeboxCompliance,
          interventions: meeting.timeboxing?.timerInterventions?.length || 0
        }
      });
    } catch (error) {
      console.error('Error getting timer status:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to get timer status',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }
);

// Get active impediments across project
router.get('/impediments/active/:projectId',
  authMiddleware,
  param('projectId').isMongoId().withMessage('Invalid project ID'),
  handleValidationErrors,
  async (req, res) => {
    try {
      const meetings = await DailyScrum.find({
        project: req.params.projectId,
        'meetingStructure.impediments.status': { $in: ['new', 'in-progress', 'escalated'] }
      })
      .populate('meetingStructure.impediments.raisedBy', 'name email role')
      .populate('meetingStructure.impediments.assignedTo', 'name email role')
      .sort({ 'meetingSchedule.scheduledDate': -1 });

      const activeImpediments = [];
      meetings.forEach(meeting => {
        const impediments = meeting.meetingStructure?.impediments || [];
        impediments.forEach(impediment => {
          if (['new', 'in-progress', 'escalated'].includes(impediment.status)) {
            activeImpediments.push({
              ...impediment.toObject(),
              meetingId: meeting._id,
              meetingDate: meeting.meetingSchedule.scheduledDate,
              sprintId: meeting.sprint
            });
          }
        });
      });

      // Sort by severity and date
      activeImpediments.sort((a, b) => {
        const severityOrder = { 'blocking': 4, 'high': 3, 'medium': 2, 'low': 1 };
        const severityDiff = severityOrder[b.severity] - severityOrder[a.severity];
        if (severityDiff !== 0) return severityDiff;
        return new Date(a.meetingDate) - new Date(b.meetingDate);
      });

      res.json({
        success: true,
        data: activeImpediments
      });
    } catch (error) {
      console.error('Error fetching active impediments:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch active impediments',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }
);

module.exports = router;
