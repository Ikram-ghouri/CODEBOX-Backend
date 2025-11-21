const SprintReview = require('../models/sprintReview');
const Sprint = require('../models/sprint');
const Project = require('../models/project');
const Task = require('../models/task');
const User = require('../models/user');

// SCRUM Sprint Review Controller
// Implements timeboxed Sprint Review meetings with stakeholder feedback and Product Backlog adaptation

// Get sprint reviews for a project
const getSprintReviews = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { sprintId, status, limit = 20, page = 1 } = req.query;
    
    const query = { project: projectId };
    if (sprintId) query.sprint = sprintId;
    if (status) query.status = status;
    
    const skip = (page - 1) * limit;
    
    const reviews = await SprintReview.find(query)
      .populate('sprint', 'sprintNumber duration startDate endDate sprintGoal')
      .populate('project', 'name')
      .populate('participants.productOwner', 'name email')
      .populate('participants.scrumMaster', 'name email')
      .populate('participants.developmentTeam', 'name email')
      .populate('participants.stakeholders.stakeholderId', 'name email')
      .populate('actionItems.assignedTo', 'name email')
      .sort({ 'meetingSchedule.scheduledDate': -1 })
      .limit(parseInt(limit))
      .skip(skip);
    
    const total = await SprintReview.countDocuments(query);
    
    res.status(200).json({
      success: true,
      data: {
        reviews,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(total / limit),
          totalItems: total,
          itemsPerPage: parseInt(limit)
        }
      }
    });
  } catch (error) {
    console.error('Error fetching sprint reviews:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch sprint reviews',
      error: error.message
    });
  }
};

// Get upcoming sprint reviews
const getUpcomingReviews = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { days = 14 } = req.query;
    
    const reviews = await SprintReview.getUpcomingReviews(projectId, parseInt(days));
    
    res.status(200).json({
      success: true,
      data: reviews
    });
  } catch (error) {
    console.error('Error fetching upcoming reviews:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch upcoming reviews',
      error: error.message
    });
  }
};

// Get sprint review by ID
const getSprintReviewById = async (req, res) => {
  try {
    const { reviewId } = req.params;
    
    const review = await SprintReview.findById(reviewId)
      .populate('sprint', 'sprintNumber duration startDate endDate sprintGoal')
      .populate('project', 'name description')
      .populate('participants.productOwner', 'name email')
      .populate('participants.scrumMaster', 'name email')
      .populate('participants.developmentTeam', 'name email role')
      .populate('participants.stakeholders.stakeholderId', 'name email')
      .populate('productIncrement.completedUserStories.userStoryId', 'title description priority')
      .populate('productIncrement.undoneWork.userStoryId', 'title description priority')
      .populate('stakeholderFeedback.stakeholderId', 'name email')
      .populate('actionItems.assignedTo', 'name email');
    
    if (!review) {
      return res.status(404).json({
        success: false,
        message: 'Sprint review not found'
      });
    }
    
    res.status(200).json({
      success: true,
      data: review
    });
  } catch (error) {
    console.error('Error fetching sprint review:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch sprint review',
      error: error.message
    });
  }
};

// Create new sprint review
const createSprintReview = async (req, res) => {
  try {
    const {
      sprintId,
      projectId,
      meetingSchedule,
      participants,
      timeboxing
    } = req.body;
    
    // Validate sprint exists
    const sprint = await Sprint.findById(sprintId);
    if (!sprint) {
      return res.status(404).json({
        success: false,
        message: 'Sprint not found'
      });
    }
    
    // Validate project exists
    const project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({
        success: false,
        message: 'Project not found'
      });
    }
    
    // Check if sprint review already exists for this sprint
    const existingReview = await SprintReview.findOne({ sprint: sprintId });
    if (existingReview) {
      return res.status(409).json({
        success: false,
        message: 'Sprint review already exists for this sprint'
      });
    }
    
    // Calculate target duration based on sprint duration (SCRUM guideline: 1 hour per week)
    const targetDuration = Math.min(sprint.duration * 60, 240); // Max 4 hours for 4-week sprint
    
    const reviewData = {
      sprint: sprintId,
      project: projectId,
      meetingSchedule: {
        ...meetingSchedule,
        duration: targetDuration
      },
      participants,
      timeboxing: {
        targetDuration,
        ...timeboxing
      },
      // Initialize meeting quality preparation
      meetingQuality: {
        preparation: {
          productIncrementReady: false,
          stakeholdersNotified: false,
          demoEnvironmentPrepared: false,
          feedbackMechanismReady: false
        }
      }
    };
    
    const review = new SprintReview(reviewData);
    await review.save();
    
    await review.populate([
      { path: 'sprint', select: 'sprintNumber duration startDate endDate sprintGoal' },
      { path: 'project', select: 'name' },
      { path: 'participants.productOwner', select: 'name email' },
      { path: 'participants.scrumMaster', select: 'name email' },
      { path: 'participants.developmentTeam', select: 'name email' }
    ]);
    
    res.status(201).json({
      success: true,
      message: 'Sprint review created successfully',
      data: review
    });
  } catch (error) {
    console.error('Error creating sprint review:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create sprint review',
      error: error.message
    });
  }
};

// Start sprint review meeting
const startSprintReview = async (req, res) => {
  try {
    const { reviewId } = req.params;
    const { attendees } = req.body;
    
    const review = await SprintReview.findById(reviewId);
    if (!review) {
      return res.status(404).json({
        success: false,
        message: 'Sprint review not found'
      });
    }
    
    if (review.status !== 'scheduled') {
      return res.status(400).json({
        success: false,
        message: 'Sprint review is not in scheduled status'
      });
    }
    
    // Update attendees
    if (attendees && attendees.length > 0) {
      review.participants.attendees = attendees.map(attendee => ({
        ...attendee,
        joinTime: new Date()
      }));
    }
    
    // Start the review
    await review.startReview();
    
    // Mark preparation as completed
    review.meetingQuality.preparation.productIncrementReady = true;
    review.meetingQuality.preparation.demoEnvironmentPrepared = true;
    
    await review.save();
    
    res.status(200).json({
      success: true,
      message: 'Sprint review started successfully',
      data: review
    });
  } catch (error) {
    console.error('Error starting sprint review:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to start sprint review',
      error: error.message
    });
  }
};

// Add product increment demonstration
const addProductIncrementDemo = async (req, res) => {
  try {
    const { reviewId } = req.params;
    const {
      sprintGoalAchievement,
      completedUserStories,
      undoneWork,
      technicalDebt
    } = req.body;
    
    const review = await SprintReview.findById(reviewId);
    if (!review) {
      return res.status(404).json({
        success: false,
        message: 'Sprint review not found'
      });
    }
    
    if (review.status !== 'in-progress') {
      return res.status(400).json({
        success: false,
        message: 'Sprint review is not in progress'
      });
    }
    
    // Update product increment information
    review.productIncrement = {
      sprintGoalAchievement,
      completedUserStories: completedUserStories || [],
      undoneWork: undoneWork || [],
      technicalDebt: technicalDebt || { newDebtIdentified: [], debtReduced: [] }
    };
    
    // Mark product increment as demonstrated
    review.scrumCompliance.productIncrementDemonstrated = true;
    
    await review.save();
    
    res.status(200).json({
      success: true,
      message: 'Product increment demonstration added successfully',
      data: review.productIncrement
    });
  } catch (error) {
    console.error('Error adding product increment demo:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add product increment demonstration',
      error: error.message
    });
  }
};

// Add stakeholder feedback
const addStakeholderFeedback = async (req, res) => {
  try {
    const { reviewId } = req.params;
    const feedbackData = req.body;
    
    const review = await SprintReview.findById(reviewId);
    if (!review) {
      return res.status(404).json({
        success: false,
        message: 'Sprint review not found'
      });
    }
    
    if (review.status !== 'in-progress') {
      return res.status(400).json({
        success: false,
        message: 'Sprint review is not in progress'
      });
    }
    
    await review.addStakeholderFeedback(feedbackData.stakeholderId, feedbackData);
    
    // Mark stakeholder feedback as collected
    review.scrumCompliance.stakeholderFeedbackCollected = true;
    await review.save();
    
    res.status(200).json({
      success: true,
      message: 'Stakeholder feedback added successfully',
      data: review.stakeholderFeedback
    });
  } catch (error) {
    console.error('Error adding stakeholder feedback:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add stakeholder feedback',
      error: error.message
    });
  }
};

// Adapt product backlog
const adaptProductBacklog = async (req, res) => {
  try {
    const { reviewId } = req.params;
    const {
      backlogChanges,
      newUserStories,
      priorityChanges
    } = req.body;
    
    const review = await SprintReview.findById(reviewId);
    if (!review) {
      return res.status(404).json({
        success: false,
        message: 'Sprint review not found'
      });
    }
    
    if (review.status !== 'in-progress') {
      return res.status(400).json({
        success: false,
        message: 'Sprint review is not in progress'
      });
    }
    
    // Update product backlog adaptation
    if (backlogChanges && backlogChanges.length > 0) {
      await review.adaptProductBacklog(backlogChanges);
    }
    
    if (newUserStories && newUserStories.length > 0) {
      review.productBacklogAdaptation.newUserStories.push(...newUserStories);
    }
    
    if (priorityChanges && priorityChanges.length > 0) {
      review.productBacklogAdaptation.priorityChanges.push(...priorityChanges);
    }
    
    await review.save();
    
    res.status(200).json({
      success: true,
      message: 'Product backlog adapted successfully',
      data: review.productBacklogAdaptation
    });
  } catch (error) {
    console.error('Error adapting product backlog:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to adapt product backlog',
      error: error.message
    });
  }
};

// Record timer intervention
const recordTimerIntervention = async (req, res) => {
  try {
    const { reviewId } = req.params;
    const { type, action, facilitatorNotes } = req.body;
    
    const review = await SprintReview.findById(reviewId);
    if (!review) {
      return res.status(404).json({
        success: false,
        message: 'Sprint review not found'
      });
    }
    
    await review.addTimerIntervention(type, action, facilitatorNotes);
    
    res.status(200).json({
      success: true,
      message: 'Timer intervention recorded successfully',
      data: review.timeboxing.timerInterventions
    });
  } catch (error) {
    console.error('Error recording timer intervention:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to record timer intervention',
      error: error.message
    });
  }
};

// End sprint review meeting
const endSprintReview = async (req, res) => {
  try {
    const { reviewId } = req.params;
    const {
      meetingQuality,
      reviewMetrics,
      actionItems,
      overtimeReason
    } = req.body;
    
    const review = await SprintReview.findById(reviewId);
    if (!review) {
      return res.status(404).json({
        success: false,
        message: 'Sprint review not found'
      });
    }
    
    if (review.status !== 'in-progress') {
      return res.status(400).json({
        success: false,
        message: 'Sprint review is not in progress'
      });
    }
    
    // Update meeting quality and outcomes
    if (meetingQuality) {
      review.meetingQuality = {
        ...review.meetingQuality,
        ...meetingQuality
      };
    }
    
    // Update review metrics
    if (reviewMetrics) {
      review.reviewMetrics = {
        ...review.reviewMetrics,
        ...reviewMetrics
      };
    }
    
    // Add action items
    if (actionItems && actionItems.length > 0) {
      review.actionItems.push(...actionItems);
    }
    
    // Record overtime reason if applicable
    if (overtimeReason) {
      review.timeboxing.overtimeReason = overtimeReason;
    }
    
    // End the review
    await review.endReview();
    
    res.status(200).json({
      success: true,
      message: 'Sprint review completed successfully',
      data: review
    });
  } catch (error) {
    console.error('Error ending sprint review:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to end sprint review',
      error: error.message
    });
  }
};

// Get sprint review metrics
const getSprintReviewMetrics = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { sprintId } = req.query;
    
    const metrics = await SprintReview.getReviewMetrics(projectId, sprintId);
    
    // Get additional metrics
    const totalReviews = await SprintReview.countDocuments({ project: projectId });
    const completedReviews = await SprintReview.countDocuments({ 
      project: projectId, 
      status: 'completed' 
    });
    
    // Get feedback trends
    const feedbackTrends = await SprintReview.aggregate([
      { $match: { project: projectId } },
      { $unwind: '$stakeholderFeedback' },
      {
        $group: {
          _id: '$stakeholderFeedback.feedbackType',
          count: { $sum: 1 },
          avgPriority: { $avg: { $cond: [
            { $eq: ['$stakeholderFeedback.priority', 'high'] }, 3,
            { $cond: [{ $eq: ['$stakeholderFeedback.priority', 'medium'] }, 2, 1] }
          ]}}
        }
      }
    ]);
    
    // Get stakeholder satisfaction trends
    const satisfactionTrends = await SprintReview.find(
      { project: projectId, status: 'completed' },
      { 
        'meetingSchedule.scheduledDate': 1,
        'meetingQuality.outcomes.stakeholderSatisfaction': 1,
        'reviewMetrics.stakeholderMetrics.attendanceRate': 1
      }
    ).sort({ 'meetingSchedule.scheduledDate': -1 }).limit(10);
    
    res.status(200).json({
      success: true,
      data: {
        overallMetrics: metrics[0] || {
          avgCompletionRate: 0,
          avgStakeholderSatisfaction: 0,
          avgAttendanceRate: 0,
          timeboxComplianceRate: 0,
          totalReviews: 0,
          avgComplianceScore: 0
        },
        reviewStats: {
          totalReviews,
          completedReviews,
          completionRate: totalReviews > 0 ? ((completedReviews / totalReviews) * 100).toFixed(1) : 0
        },
        feedbackTrends,
        satisfactionTrends
      }
    });
  } catch (error) {
    console.error('Error fetching sprint review metrics:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch sprint review metrics',
      error: error.message
    });
  }
};

// Get timer status for active review
const getTimerStatus = async (req, res) => {
  try {
    const { reviewId } = req.params;
    
    const review = await SprintReview.findById(reviewId);
    if (!review) {
      return res.status(404).json({
        success: false,
        message: 'Sprint review not found'
      });
    }
    
    if (review.status !== 'in-progress') {
      return res.status(400).json({
        success: false,
        message: 'Sprint review is not in progress'
      });
    }
    
    const now = new Date();
    const startTime = review.timeboxing.actualStartTime;
    const currentDuration = startTime ? Math.floor((now - startTime) / (1000 * 60)) : 0; // minutes
    const targetDuration = review.timeboxing.targetDuration;
    const timeRemaining = Math.max(0, targetDuration - currentDuration);
    const isOvertime = currentDuration > targetDuration;
    
    res.status(200).json({
      success: true,
      data: {
        currentDuration,
        targetDuration,
        timeRemaining,
        isOvertime,
        startTime,
        timerInterventions: review.timeboxing.timerInterventions
      }
    });
  } catch (error) {
    console.error('Error getting timer status:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get timer status',
      error: error.message
    });
  }
};

// Get stakeholder feedback summary
const getStakeholderFeedbackSummary = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { status = 'new', limit = 50 } = req.query;
    
    const reviews = await SprintReview.find(
      { project: projectId },
      { stakeholderFeedback: 1, 'meetingSchedule.scheduledDate': 1 }
    ).sort({ 'meetingSchedule.scheduledDate': -1 });
    
    let allFeedback = [];
    reviews.forEach(review => {
      review.stakeholderFeedback.forEach(feedback => {
        if (!status || feedback.feedbackStatus === status) {
          allFeedback.push({
            ...feedback.toObject(),
            reviewDate: review.meetingSchedule.scheduledDate,
            reviewId: review._id
          });
        }
      });
    });
    
    // Sort by priority and business value
    allFeedback.sort((a, b) => {
      const priorityOrder = { high: 3, medium: 2, low: 1 };
      const businessValueOrder = { 'very-high': 5, high: 4, medium: 3, low: 2, 'very-low': 1 };
      
      if (priorityOrder[a.priority] !== priorityOrder[b.priority]) {
        return priorityOrder[b.priority] - priorityOrder[a.priority];
      }
      return businessValueOrder[b.businessValue] - businessValueOrder[a.businessValue];
    });
    
    allFeedback = allFeedback.slice(0, limit);
    
    // Populate stakeholder information
    const populatedFeedback = await User.populate(allFeedback, {
      path: 'stakeholderId',
      select: 'name email'
    });
    
    res.status(200).json({
      success: true,
      data: populatedFeedback
    });
  } catch (error) {
    console.error('Error getting stakeholder feedback summary:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get stakeholder feedback summary',
      error: error.message
    });
  }
};

// Update action item status
const updateActionItemStatus = async (req, res) => {
  try {
    const { reviewId, actionId } = req.params;
    const { status, completionNotes } = req.body;
    
    const review = await SprintReview.findById(reviewId);
    if (!review) {
      return res.status(404).json({
        success: false,
        message: 'Sprint review not found'
      });
    }
    
    const actionItem = review.actionItems.find(item => item.actionId === actionId);
    if (!actionItem) {
      return res.status(404).json({
        success: false,
        message: 'Action item not found'
      });
    }
    
    actionItem.status = status;
    if (status === 'completed') {
      actionItem.completionDate = new Date();
      actionItem.completionNotes = completionNotes;
    }
    
    await review.save();
    
    res.status(200).json({
      success: true,
      message: 'Action item updated successfully',
      data: actionItem
    });
  } catch (error) {
    console.error('Error updating action item:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update action item',
      error: error.message
    });
  }
};

module.exports = {
  getSprintReviews,
  getUpcomingReviews,
  getSprintReviewById,
  createSprintReview,
  startSprintReview,
  addProductIncrementDemo,
  addStakeholderFeedback,
  adaptProductBacklog,
  recordTimerIntervention,
  endSprintReview,
  getSprintReviewMetrics,
  getTimerStatus,
  getStakeholderFeedbackSummary,
  updateActionItemStatus
};