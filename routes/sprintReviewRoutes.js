const express = require('express');
const router = express.Router();
const { body, param, query, validationResult } = require('express-validator');
const sprintReviewController = require('../controllers/sprintReviewController');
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

// SCRUM Sprint Review Routes
// Implements timeboxed Sprint Review meetings with stakeholder feedback collection

// Get sprint reviews for a project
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
  sprintReviewController.getSprintReviews
);

// Get upcoming sprint reviews
router.get('/upcoming/:projectId',
  authMiddleware,
  [
    param('projectId').isMongoId().withMessage('Invalid project ID'),
    query('days').optional().isInt({ min: 1, max: 90 }).withMessage('Days must be between 1 and 90')
  ],
  handleValidationErrors,
  sprintReviewController.getUpcomingReviews
);

// Get sprint review by ID
router.get('/:reviewId',
  authMiddleware,
  [
    param('reviewId').isMongoId().withMessage('Invalid review ID')
  ],
  handleValidationErrors,
  sprintReviewController.getSprintReviewById
);

// Create new sprint review
router.post('/',
  authMiddleware,
  requireRole(['product-owner', 'scrum-master', 'admin']),
  [
    body('sprintId').isMongoId().withMessage('Sprint ID is required and must be valid'),
    body('projectId').isMongoId().withMessage('Project ID is required and must be valid'),
    body('meetingSchedule.scheduledDate').isISO8601().toDate().withMessage('Valid scheduled date is required'),
    body('meetingSchedule.scheduledTime').matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).withMessage('Valid time format required (HH:MM)'),
    body('meetingSchedule.location').optional().isIn(['virtual', 'physical', 'hybrid']).withMessage('Invalid location type'),
    body('participants.productOwner').isMongoId().withMessage('Product Owner ID is required'),
    body('participants.scrumMaster').isMongoId().withMessage('Scrum Master ID is required'),
    body('participants.developmentTeam').isArray().withMessage('Development team must be an array'),
    body('participants.developmentTeam.*').isMongoId().withMessage('All development team members must have valid IDs'),
    body('participants.stakeholders').optional().isArray().withMessage('Stakeholders must be an array'),
    body('participants.stakeholders.*.stakeholderId').optional().isMongoId().withMessage('Stakeholder ID must be valid'),
    body('participants.stakeholders.*.stakeholderType').optional().isIn(['customer', 'user', 'sponsor', 'management', 'business-analyst', 'subject-matter-expert', 'end-user', 'external-partner']).withMessage('Invalid stakeholder type')
  ],
  handleValidationErrors,
  sprintReviewController.createSprintReview
);

// Start sprint review meeting
router.post('/:reviewId/start',
  authMiddleware,
  requireRole(['product-owner', 'scrum-master']),
  [
    param('reviewId').isMongoId().withMessage('Invalid review ID'),
    body('attendees').optional().isArray().withMessage('Attendees must be an array'),
    body('attendees.*.userId').optional().isMongoId().withMessage('Attendee user ID must be valid'),
    body('attendees.*.role').optional().isIn(['product-owner', 'scrum-master', 'developer', 'stakeholder', 'observer']).withMessage('Invalid attendee role')
  ],
  handleValidationErrors,
  sprintReviewController.startSprintReview
);

// Add product increment demonstration
router.post('/:reviewId/product-increment',
  authMiddleware,
  requireRole(['product-owner', 'scrum-master', 'developer']),
  [
    param('reviewId').isMongoId().withMessage('Invalid review ID'),
    body('sprintGoalAchievement').isIn(['fully-achieved', 'partially-achieved', 'not-achieved']).withMessage('Invalid sprint goal achievement status'),
    body('completedUserStories').optional().isArray().withMessage('Completed user stories must be an array'),
    body('completedUserStories.*.userStoryId').optional().isMongoId().withMessage('User story ID must be valid'),
    body('completedUserStories.*.demonstrationOrder').optional().isInt({ min: 1 }).withMessage('Demonstration order must be a positive integer'),
    body('completedUserStories.*.demonstrationTime').optional().isInt({ min: 1 }).withMessage('Demonstration time must be positive'),
    body('completedUserStories.*.stakeholderReaction').optional().isIn(['very-positive', 'positive', 'neutral', 'negative', 'very-negative']).withMessage('Invalid stakeholder reaction'),
    body('undoneWork').optional().isArray().withMessage('Undone work must be an array'),
    body('undoneWork.*.userStoryId').optional().isMongoId().withMessage('User story ID must be valid'),
    body('undoneWork.*.reasonNotCompleted').optional().isIn(['technical-complexity', 'external-dependency', 'requirement-change', 'resource-constraint', 'time-constraint', 'quality-issue']).withMessage('Invalid reason for incomplete work'),
    body('undoneWork.*.impactOnSprintGoal').optional().isIn(['critical', 'significant', 'minor', 'none']).withMessage('Invalid impact level'),
    body('undoneWork.*.proposedAction').optional().isIn(['carry-to-next-sprint', 'return-to-backlog', 'modify-requirements', 'remove-from-scope']).withMessage('Invalid proposed action')
  ],
  handleValidationErrors,
  sprintReviewController.addProductIncrementDemo
);

// Add stakeholder feedback
router.post('/:reviewId/feedback',
  authMiddleware,
  [
    param('reviewId').isMongoId().withMessage('Invalid review ID'),
    body('stakeholderId').isMongoId().withMessage('Stakeholder ID is required and must be valid'),
    body('feedbackType').isIn(['product-feedback', 'feature-request', 'improvement-suggestion', 'concern', 'compliment', 'market-insight']).withMessage('Invalid feedback type'),
    body('feedbackCategory').isIn(['usability', 'functionality', 'performance', 'design', 'business-value', 'market-fit', 'user-experience']).withMessage('Invalid feedback category'),
    body('feedbackText').isLength({ min: 10, max: 1000 }).withMessage('Feedback text must be between 10 and 1000 characters'),
    body('priority').optional().isIn(['high', 'medium', 'low']).withMessage('Invalid priority'),
    body('businessValue').optional().isIn(['very-high', 'high', 'medium', 'low', 'very-low']).withMessage('Invalid business value'),
    body('actionRequired').optional().isIn(['immediate', 'next-sprint', 'future-release', 'product-backlog', 'no-action']).withMessage('Invalid action required'),
    body('estimatedEffort').optional().isInt({ min: 1 }).withMessage('Estimated effort must be a positive integer'),
    body('potentialROI').optional().isNumeric().withMessage('Potential ROI must be numeric')
  ],
  handleValidationErrors,
  sprintReviewController.addStakeholderFeedback
);

// Adapt product backlog based on review outcomes
router.post('/:reviewId/adapt-backlog',
  authMiddleware,
  requireRole(['product-owner']),
  [
    param('reviewId').isMongoId().withMessage('Invalid review ID'),
    body('backlogChanges').optional().isArray().withMessage('Backlog changes must be an array'),
    body('backlogChanges.*.changeType').optional().isIn(['new-item-added', 'item-modified', 'item-removed', 'priority-changed', 'estimate-updated']).withMessage('Invalid change type'),
    body('backlogChanges.*.itemId').optional().isMongoId().withMessage('Item ID must be valid'),
    body('backlogChanges.*.changeReason').optional().isIn(['stakeholder-feedback', 'market-change', 'technical-discovery', 'business-priority', 'user-need']).withMessage('Invalid change reason'),
    body('newUserStories').optional().isArray().withMessage('New user stories must be an array'),
    body('newUserStories.*.title').optional().isLength({ min: 10, max: 200 }).withMessage('User story title must be between 10 and 200 characters'),
    body('newUserStories.*.description').optional().isLength({ min: 20, max: 1000 }).withMessage('User story description must be between 20 and 1000 characters'),
    body('newUserStories.*.businessValue').optional().isIn(['very-high', 'high', 'medium', 'low', 'very-low']).withMessage('Invalid business value'),
    body('newUserStories.*.estimatedEffort').optional().isInt({ min: 1 }).withMessage('Estimated effort must be a positive integer'),
    body('priorityChanges').optional().isArray().withMessage('Priority changes must be an array'),
    body('priorityChanges.*.itemId').optional().isMongoId().withMessage('Item ID must be valid'),
    body('priorityChanges.*.previousPriority').optional().isInt({ min: 1 }).withMessage('Previous priority must be a positive integer'),
    body('priorityChanges.*.newPriority').optional().isInt({ min: 1 }).withMessage('New priority must be a positive integer')
  ],
  handleValidationErrors,
  sprintReviewController.adaptProductBacklog
);

// Record timer intervention
router.post('/:reviewId/timer-intervention',
  authMiddleware,
  requireRole(['scrum-master']),
  [
    param('reviewId').isMongoId().withMessage('Invalid review ID'),
    body('type').isIn(['30-minute-warning', '15-minute-warning', '5-minute-warning', 'time-up', 'overtime-alert']).withMessage('Invalid intervention type'),
    body('action').isIn(['warning-given', 'time-extension-requested', 'meeting-continued', 'meeting-concluded']).withMessage('Invalid action'),
    body('facilitatorNotes').optional().isLength({ max: 500 }).withMessage('Facilitator notes must not exceed 500 characters')
  ],
  handleValidationErrors,
  sprintReviewController.recordTimerIntervention
);

// End sprint review meeting
router.post('/:reviewId/end',
  authMiddleware,
  requireRole(['product-owner', 'scrum-master']),
  [
    param('reviewId').isMongoId().withMessage('Invalid review ID'),
    body('meetingQuality.outcomes.valueDelivered').optional().isIn(['exceeded-expectations', 'met-expectations', 'below-expectations', 'failed-to-deliver']).withMessage('Invalid value delivered assessment'),
    body('meetingQuality.outcomes.stakeholderSatisfaction').optional().isInt({ min: 1, max: 10 }).withMessage('Stakeholder satisfaction must be between 1 and 10'),
    body('meetingQuality.outcomes.feedbackQuality').optional().isIn(['highly-actionable', 'actionable', 'somewhat-actionable', 'not-actionable']).withMessage('Invalid feedback quality assessment'),
    body('reviewMetrics.velocityAchieved').optional().isInt({ min: 0 }).withMessage('Velocity achieved must be non-negative'),
    body('reviewMetrics.valueMetrics.businessValueDelivered').optional().isInt({ min: 1, max: 10 }).withMessage('Business value delivered must be between 1 and 10'),
    body('reviewMetrics.valueMetrics.userSatisfactionScore').optional().isInt({ min: 1, max: 10 }).withMessage('User satisfaction score must be between 1 and 10'),
    body('actionItems').optional().isArray().withMessage('Action items must be an array'),
    body('actionItems.*.actionId').optional().isAlphanumeric().withMessage('Action ID must be alphanumeric'),
    body('actionItems.*.description').optional().isLength({ min: 10, max: 500 }).withMessage('Action description must be between 10 and 500 characters'),
    body('actionItems.*.category').optional().isIn(['product-backlog-update', 'stakeholder-follow-up', 'technical-improvement', 'process-improvement', 'market-research']).withMessage('Invalid action category'),
    body('actionItems.*.assignedTo').optional().isMongoId().withMessage('Assigned to must be valid user ID'),
    body('actionItems.*.priority').optional().isIn(['urgent', 'high', 'medium', 'low']).withMessage('Invalid priority'),
    body('overtimeReason').optional().isLength({ max: 200 }).withMessage('Overtime reason must not exceed 200 characters')
  ],
  handleValidationErrors,
  sprintReviewController.endSprintReview
);

// Get sprint review metrics
router.get('/metrics/:projectId',
  authMiddleware,
  [
    param('projectId').isMongoId().withMessage('Invalid project ID'),
    query('sprintId').optional().isMongoId().withMessage('Invalid sprint ID')
  ],
  handleValidationErrors,
  sprintReviewController.getSprintReviewMetrics
);

// Get timer status for active review
router.get('/:reviewId/timer-status',
  authMiddleware,
  [
    param('reviewId').isMongoId().withMessage('Invalid review ID')
  ],
  handleValidationErrors,
  sprintReviewController.getTimerStatus
);

// Get stakeholder feedback summary
router.get('/feedback/summary/:projectId',
  authMiddleware,
  [
    param('projectId').isMongoId().withMessage('Invalid project ID'),
    query('status').optional().isIn(['new', 'acknowledged', 'analyzed', 'incorporated', 'rejected', 'deferred']).withMessage('Invalid feedback status'),
    query('limit').optional().isInt({ min: 1, max: 200 }).withMessage('Limit must be between 1 and 200')
  ],
  handleValidationErrors,
  sprintReviewController.getStakeholderFeedbackSummary
);

// Update action item status
router.patch('/:reviewId/action-items/:actionId',
  authMiddleware,
  [
    param('reviewId').isMongoId().withMessage('Invalid review ID'),
    param('actionId').isAlphanumeric().withMessage('Action ID must be alphanumeric'),
    body('status').isIn(['open', 'in-progress', 'completed', 'cancelled']).withMessage('Invalid status'),
    body('completionNotes').optional().isLength({ max: 500 }).withMessage('Completion notes must not exceed 500 characters')
  ],
  handleValidationErrors,
  sprintReviewController.updateActionItemStatus
);

// Utility routes for Sprint Review management

// Get all stakeholders for a project (for invitation purposes)
router.get('/stakeholders/:projectId',
  authMiddleware,
  [
    param('projectId').isMongoId().withMessage('Invalid project ID')
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const { projectId } = req.params;
      
      // This would typically get stakeholders from a stakeholder management system
      // For now, return project team members and any identified stakeholders
      const Project = require('../models/project');
      const project = await Project.findById(projectId)
        .populate('teamMembers', 'name email role');
      
      if (!project) {
        return res.status(404).json({
          success: false,
          message: 'Project not found'
        });
      }
      
      // Include project team members as potential stakeholders
      const stakeholders = project.teamMembers.map(member => ({
        _id: member._id,
        name: member.name,
        email: member.email,
        stakeholderType: member.role === 'product-owner' ? 'sponsor' : 'user',
        influence: member.role === 'product-owner' ? 'high' : 'medium'
      }));
      
      res.status(200).json({
        success: true,
        data: stakeholders
      });
    } catch (error) {
      console.error('Error fetching stakeholders:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch stakeholders',
        error: error.message
      });
    }
  }
);

// Get sprint review templates based on sprint duration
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
      
      // SCRUM guideline: 1 hour per week of Sprint duration, max 4 hours
      const targetDuration = Math.min(duration * 60, 240); // minutes
      
      const template = {
        duration: targetDuration,
        segments: {
          productIncrementDemo: {
            allocatedTime: Math.floor(targetDuration * 0.5), // 50% for demo
            description: 'Demonstrate working product increment to stakeholders'
          },
          stakeholderFeedback: {
            allocatedTime: Math.floor(targetDuration * 0.25), // 25% for feedback
            description: 'Collect feedback from stakeholders on demonstrated increment'
          },
          productBacklogAdaptation: {
            allocatedTime: Math.floor(targetDuration * 0.25), // 25% for adaptation
            description: 'Adapt Product Backlog based on feedback and learnings'
          }
        },
        scrumGuidelines: {
          purpose: 'Inspect the outcome of the Sprint and determine future adaptations',
          participants: ['Product Owner', 'Scrum Master', 'Development Team', 'Key Stakeholders'],
          outcomes: [
            'Product Increment demonstrated',
            'Stakeholder feedback collected',
            'Product Backlog adapted',
            'Progress toward Product Goal reviewed'
          ]
        }
      };
      
      res.status(200).json({
        success: true,
        data: template
      });
    } catch (error) {
      console.error('Error generating sprint review template:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to generate sprint review template',
        error: error.message
      });
    }
  }
);

// Get active sprint reviews requiring attention
router.get('/active/attention-required',
  authMiddleware,
  async (req, res) => {
    try {
      const currentTime = new Date();
      
      // Find reviews that need attention
      const reviewsNeedingAttention = await SprintReview.find({
        $or: [
          // Reviews scheduled for today but not started
          {
            status: 'scheduled',
            'meetingSchedule.scheduledDate': {
              $gte: new Date(currentTime.getFullYear(), currentTime.getMonth(), currentTime.getDate()),
              $lt: new Date(currentTime.getFullYear(), currentTime.getMonth(), currentTime.getDate() + 1)
            }
          },
          // Reviews that are overtime
          {
            status: 'in-progress',
            'timeboxing.timeboxCompliance': 'overtime'
          },
          // Reviews with pending action items
          {
            status: 'completed',
            'actionItems.status': { $in: ['open', 'in-progress'] },
            'actionItems.dueDate': { $lte: new Date(currentTime.getTime() + 7 * 24 * 60 * 60 * 1000) } // Due within 7 days
          }
        ]
      })
      .populate('sprint', 'sprintNumber')
      .populate('project', 'name')
      .populate('participants.productOwner', 'name email')
      .populate('participants.scrumMaster', 'name email')
      .sort({ 'meetingSchedule.scheduledDate': 1 });
      
      res.status(200).json({
        success: true,
        data: reviewsNeedingAttention
      });
    } catch (error) {
      console.error('Error fetching reviews needing attention:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch reviews needing attention',
        error: error.message
      });
    }
  }
);

module.exports = router;
