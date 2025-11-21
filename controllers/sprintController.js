const Sprint = require('../models/sprint');
const ProductIncrement = require('../models/productIncrement');
const { validationResult } = require('express-validator');
const logger = require('../utils/logger');

/**
 * Sprint Ceremonies Controller
 * Handles Sprint Review and Sprint Retrospective operations following SCRUM methodology
 */

/**
 * Start Sprint Review ceremony
 * @route POST /api/sprints/:sprintId/ceremonies/review/start
 * @access Private (Scrum Master, Product Owner)
 */
exports.startSprintReview = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation errors',
        errors: errors.array()
      });
    }

    const { sprintId } = req.params;
    const {
      productIncrementId,
      duration,
      attendees,
      featuresDemo
    } = req.body;

    const sprint = await Sprint.findById(sprintId);
    if (!sprint) {
      return res.status(404).json({
        success: false,
        message: 'Sprint not found'
      });
    }

    // Validate sprint is completed
    if (sprint.status !== 'completed') {
      return res.status(400).json({
        success: false,
        message: 'Sprint must be completed before conducting Sprint Review'
      });
    }

    // Validate product increment exists
    const productIncrement = await ProductIncrement.findById(productIncrementId);
    if (!productIncrement) {
      return res.status(404).json({
        success: false,
        message: 'Product Increment not found'
      });
    }

    // Create Sprint Review
    const sprintReviewData = {
      conductedBy: req.user.id,
      conductedAt: new Date(),
      duration: duration || 240, // Default 4 hours
      demoDetails: {
        productIncrement: productIncrementId,
        featuresDemo: featuresDemo || [],
        liveDemo: true,
        workingSoftwareShown: false
      },
      attendees: attendees || [],
      stakeholderFeedback: [],
      sprintGoalAssessment: {
        achieved: false,
        achievements: [],
        challenges: []
      },
      productBacklogRefinement: {
        itemsDiscussed: [],
        priorityChanges: [],
        newRequirements: []
      },
      status: 'in-progress'
    };

    sprint.sprintReview = sprintReviewData;
    await sprint.save();

    logger.info(`Sprint Review started for sprint ${sprintId} by user ${req.user.id}`);

    res.status(201).json({
      success: true,
      message: 'Sprint Review started successfully',
      data: {
        sprintId: sprint._id,
        sprintReview: sprint.sprintReview
      }
    });

  } catch (error) {
    logger.error('Error starting Sprint Review:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Update Sprint Review demo details
 * @route PUT /api/sprints/:sprintId/ceremonies/review/demo
 * @access Private (Scrum Master, Product Owner, Team Member)
 */
exports.updateSprintReviewDemo = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation errors',
        errors: errors.array()
      });
    }

    const { sprintId } = req.params;
    const {
      featureIndex,
      demoCompleted,
      stakeholderQuestions,
      workingSoftwareShown,
      screenshots,
      recordingUrl
    } = req.body;

    const sprint = await Sprint.findById(sprintId);
    if (!sprint || !sprint.sprintReview) {
      return res.status(404).json({
        success: false,
        message: 'Sprint Review not found'
      });
    }

    // Update demo details
    if (featureIndex !== undefined && sprint.sprintReview.demoDetails.featuresDemo[featureIndex]) {
      if (stakeholderQuestions) {
        sprint.sprintReview.demoDetails.featuresDemo[featureIndex].stakeholderQuestions = 
          stakeholderQuestions;
      }
    }

    if (workingSoftwareShown !== undefined) {
      sprint.sprintReview.demoDetails.workingSoftwareShown = workingSoftwareShown;
    }

    if (screenshots) {
      sprint.sprintReview.demoDetails.screenshots = screenshots;
    }

    if (recordingUrl) {
      sprint.sprintReview.demoDetails.recordingUrl = recordingUrl;
    }

    await sprint.save();

    res.json({
      success: true,
      message: 'Sprint Review demo updated successfully',
      data: sprint.sprintReview.demoDetails
    });

  } catch (error) {
    logger.error('Error updating Sprint Review demo:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Add stakeholder feedback to Sprint Review
 * @route POST /api/sprints/:sprintId/ceremonies/review/feedback
 * @access Private (Product Owner, Stakeholder)
 */
exports.addStakeholderFeedback = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation errors',
        errors: errors.array()
      });
    }

    const { sprintId } = req.params;
    const {
      feedback,
      rating,
      category,
      priority,
      actionItems
    } = req.body;

    const sprint = await Sprint.findById(sprintId);
    if (!sprint || !sprint.sprintReview) {
      return res.status(404).json({
        success: false,
        message: 'Sprint Review not found'
      });
    }

    const feedbackData = {
      providedBy: req.user.id,
      providedAt: new Date(),
      feedback,
      rating: rating || 5,
      category: category || 'general',
      priority: priority || 'medium',
      actionItems: actionItems || [],
      addressed: false
    };

    sprint.sprintReview.stakeholderFeedback.push(feedbackData);
    await sprint.save();

    res.status(201).json({
      success: true,
      message: 'Stakeholder feedback added successfully',
      data: feedbackData
    });

  } catch (error) {
    logger.error('Error adding stakeholder feedback:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Complete Sprint Review ceremony
 * @route PUT /api/sprints/:sprintId/ceremonies/review/complete
 * @access Private (Scrum Master, Product Owner)
 */
exports.completeSprintReview = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation errors',
        errors: errors.array()
      });
    }

    const { sprintId } = req.params;
    const {
      sprintGoalAchieved,
      achievements,
      challenges,
      productBacklogUpdates,
      nextSprintPreparation
    } = req.body;

    const sprint = await Sprint.findById(sprintId);
    if (!sprint || !sprint.sprintReview) {
      return res.status(404).json({
        success: false,
        message: 'Sprint Review not found'
      });
    }

    // Update Sprint Review completion
    sprint.sprintReview.sprintGoalAssessment = {
      achieved: sprintGoalAchieved || false,
      achievements: achievements || [],
      challenges: challenges || []
    };

    if (productBacklogUpdates) {
      sprint.sprintReview.productBacklogRefinement = {
        ...sprint.sprintReview.productBacklogRefinement,
        ...productBacklogUpdates
      };
    }

    sprint.sprintReview.status = 'completed';
    sprint.sprintReview.completedAt = new Date();
    sprint.sprintReview.nextSprintPreparation = nextSprintPreparation || {};

    await sprint.save();

    logger.info(`Sprint Review completed for sprint ${sprintId}`);

    res.json({
      success: true,
      message: 'Sprint Review completed successfully',
      data: sprint.sprintReview
    });

  } catch (error) {
    logger.error('Error completing Sprint Review:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Start Sprint Retrospective ceremony
 * @route POST /api/sprints/:sprintId/ceremonies/retrospective/start
 * @access Private (Scrum Master, Team Member)
 */
exports.startSprintRetrospective = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation errors',
        errors: errors.array()
      });
    }

    const { sprintId } = req.params;
    const {
      duration,
      participants,
      format,
      facilitator
    } = req.body;

    const sprint = await Sprint.findById(sprintId);
    if (!sprint) {
      return res.status(404).json({
        success: false,
        message: 'Sprint not found'
      });
    }

    // Validate sprint is completed and review is done
    if (sprint.status !== 'completed') {
      return res.status(400).json({
        success: false,
        message: 'Sprint must be completed before conducting Sprint Retrospective'
      });
    }

    // Create Sprint Retrospective
    const retrospectiveData = {
      conductedBy: facilitator || req.user.id,
      conductedAt: new Date(),
      duration: duration || 180, // Default 3 hours
      format: format || 'what-went-well-what-could-improve-action-items',
      participants: participants || [],
      insights: {
        whatWentWell: [],
        whatCouldImprove: [],
        actionItems: [],
        impediments: [],
        teamMoodRating: 0
      },
      teamDynamics: {
        collaborationRating: 0,
        communicationRating: 0,
        workflowEfficiency: 0,
        technicalPractices: 0
      },
      processImprovements: [],
      status: 'in-progress'
    };

    sprint.sprintRetrospective = retrospectiveData;
    await sprint.save();

    logger.info(`Sprint Retrospective started for sprint ${sprintId} by user ${req.user.id}`);

    res.status(201).json({
      success: true,
      message: 'Sprint Retrospective started successfully',
      data: {
        sprintId: sprint._id,
        sprintRetrospective: sprint.sprintRetrospective
      }
    });

  } catch (error) {
    logger.error('Error starting Sprint Retrospective:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Add retrospective insights
 * @route POST /api/sprints/:sprintId/ceremonies/retrospective/insights
 * @access Private (Team Member)
 */
exports.addRetrospectiveInsights = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation errors',
        errors: errors.array()
      });
    }

    const { sprintId } = req.params;
    const {
      type, // 'whatWentWell', 'whatCouldImprove', 'actionItems', 'impediments'
      insight,
      priority,
      votes
    } = req.body;

    const sprint = await Sprint.findById(sprintId);
    if (!sprint || !sprint.sprintRetrospective) {
      return res.status(404).json({
        success: false,
        message: 'Sprint Retrospective not found'
      });
    }

    const insightData = {
      addedBy: req.user.id,
      addedAt: new Date(),
      content: insight,
      priority: priority || 'medium',
      votes: votes || 0,
      addressed: false
    };

    // Add insight to appropriate category
    if (sprint.sprintRetrospective.insights[type]) {
      sprint.sprintRetrospective.insights[type].push(insightData);
    } else {
      return res.status(400).json({
        success: false,
        message: 'Invalid insight type'
      });
    }

    await sprint.save();

    res.status(201).json({
      success: true,
      message: 'Retrospective insight added successfully',
      data: insightData
    });

  } catch (error) {
    logger.error('Error adding retrospective insight:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Complete Sprint Retrospective ceremony
 * @route PUT /api/sprints/:sprintId/ceremonies/retrospective/complete
 * @access Private (Scrum Master)
 */
exports.completeSprintRetrospective = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation errors',
        errors: errors.array()
      });
    }

    const { sprintId } = req.params;
    const {
      teamMoodRating,
      teamDynamics,
      processImprovements,
      actionItemsForNextSprint
    } = req.body;

    const sprint = await Sprint.findById(sprintId);
    if (!sprint || !sprint.sprintRetrospective) {
      return res.status(404).json({
        success: false,
        message: 'Sprint Retrospective not found'
      });
    }

    // Update retrospective completion
    if (teamMoodRating !== undefined) {
      sprint.sprintRetrospective.insights.teamMoodRating = teamMoodRating;
    }

    if (teamDynamics) {
      sprint.sprintRetrospective.teamDynamics = {
        ...sprint.sprintRetrospective.teamDynamics,
        ...teamDynamics
      };
    }

    if (processImprovements) {
      sprint.sprintRetrospective.processImprovements = processImprovements;
    }

    sprint.sprintRetrospective.status = 'completed';
    sprint.sprintRetrospective.completedAt = new Date();
    sprint.sprintRetrospective.actionItemsForNextSprint = actionItemsForNextSprint || [];

    await sprint.save();

    logger.info(`Sprint Retrospective completed for sprint ${sprintId}`);

    res.json({
      success: true,
      message: 'Sprint Retrospective completed successfully',
      data: sprint.sprintRetrospective
    });

  } catch (error) {
    logger.error('Error completing Sprint Retrospective:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Start a sprint (set status to 'active')
 * @route POST /api/sprints/:sprintId/start
 * @access Private (Scrum Master / MANAGE_SPRINT permission)
 */
exports.startSprint = async (req, res) => {
  try {
    const { sprintId } = req.params;
    const sprint = await Sprint.findById(sprintId);
    if (!sprint) {
      return res.status(404).json({ success: false, message: 'Sprint not found' });
    }

    if (sprint.status !== 'planned') {
      return res.status(400).json({ success: false, message: 'Only planned sprints can be started' });
    }

    await sprint.startSprint();

    logger.info(`Sprint ${sprintId} started by user ${req.user.id}`);

    res.json({ success: true, message: 'Sprint started', data: { sprintId: sprint._id, status: 'active' } });
  } catch (error) {
    logger.error('Error starting sprint:', error);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

/**
 * Complete a sprint (set status to 'completed')
 * @route POST /api/sprints/:sprintId/complete
 * @access Private (Scrum Master / MANAGE_SPRINT permission)
 */
exports.completeSprint = async (req, res) => {
  try {
    const { sprintId } = req.params;
    const sprint = await Sprint.findById(sprintId);
    if (!sprint) {
      return res.status(404).json({ success: false, message: 'Sprint not found' });
    }

    if (sprint.status !== 'active') {
      return res.status(400).json({ success: false, message: 'Only active sprints can be completed' });
    }

    // Optionally run metrics update before closing
    try {
      await sprint.updateMetrics();
    } catch (e) {
      logger.warn('Failed to update sprint metrics before completion', e.message || e);
    }

    await sprint.completeSprint();

    logger.info(`Sprint ${sprintId} completed by user ${req.user.id}`);

    res.json({ success: true, message: 'Sprint completed', data: { sprintId: sprint._id, status: 'completed' } });
  } catch (error) {
    logger.error('Error completing sprint:', error);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

/**
 * Get Sprint ceremonies status
 * @route GET /api/sprints/:sprintId/ceremonies
 * @access Private
 */
exports.getSprintCeremonies = async (req, res) => {
  try {
    const { sprintId } = req.params;

    const sprint = await Sprint.findById(sprintId)
      .populate('sprintReview.demoDetails.productIncrement')
      .populate('sprintReview.attendees.user', 'name email')
      .populate('sprintReview.stakeholderFeedback.providedBy', 'name email')
      .populate('sprintRetrospective.participants.user', 'name email')
      .populate('sprintRetrospective.insights.whatWentWell.addedBy', 'name email')
      .populate('sprintRetrospective.insights.whatCouldImprove.addedBy', 'name email')
      .populate('sprintRetrospective.insights.actionItems.addedBy', 'name email');

    if (!sprint) {
      return res.status(404).json({
        success: false,
        message: 'Sprint not found'
      });
    }

    const ceremonies = {
      sprintReview: sprint.sprintReview || null,
      sprintRetrospective: sprint.sprintRetrospective || null,
      status: {
        reviewCompleted: sprint.sprintReview?.status === 'completed',
        retrospectiveCompleted: sprint.sprintRetrospective?.status === 'completed'
      }
    };

    res.json({
      success: true,
      data: ceremonies
    });

  } catch (error) {
    logger.error('Error getting Sprint ceremonies:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};
