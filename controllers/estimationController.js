const EstimationSession = require('../models/estimationSession');
const ProductBacklog = require('../models/productBacklog');
const Project = require('../models/project');
const { validationResult } = require('express-validator');
const logger = require('../utils/logger');

/**
 * Estimation Controller
 * Handles Planning Poker, Story Points, and T-shirt sizing estimation techniques
 */

/**
 * Create a new estimation session
 * @route POST /api/projects/:projectId/estimation-sessions
 * @access Private (Scrum Master, Product Owner)
 */
exports.createEstimationSession = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation errors',
        errors: errors.array()
      });
    }

    const { projectId } = req.params;
    const {
      title,
      description,
      userStories,
      estimationTechnique,
      timeboxMinutes,
      participants
    } = req.body;

    // Validate project exists
    const project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({
        success: false,
        message: 'Project not found'
      });
    }

    // Validate user stories exist
    const stories = await ProductBacklog.find({
      _id: { $in: userStories },
      projectId: projectId
    });

    if (stories.length !== userStories.length) {
      return res.status(400).json({
        success: false,
        message: 'One or more user stories not found in this project'
      });
    }

    // Create estimation session
    const estimationSession = new EstimationSession({
      title,
      description,
      project: projectId,
      facilitator: req.user.id,
      userStories,
      estimationTechnique: estimationTechnique || 'planning-poker',
      timeboxMinutes: timeboxMinutes || 60,
      participants: participants || [req.user.id],
      status: 'planned',
      sessionSettings: {
        allowDiscussion: true,
        showEstimatesOnReveal: true,
        requireConsensus: true,
        autoRevealTimer: 300 // 5 minutes
      }
    });

    await estimationSession.save();

    // Populate references
    await estimationSession.populate([
      { path: 'project', select: 'name description' },
      { path: 'facilitator', select: 'name email' },
      { path: 'participants', select: 'name email' },
      { path: 'userStories', select: 'title description priority' }
    ]);

    logger.info(`Estimation session created: ${estimationSession.title} by user ${req.user.id}`);

    res.status(201).json({
      success: true,
      message: 'Estimation session created successfully',
      data: estimationSession
    });

  } catch (error) {
    logger.error('Error creating estimation session:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Get all estimation sessions for a project
 * @route GET /api/projects/:projectId/estimation-sessions
 * @access Private
 */
exports.getEstimationSessions = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { 
      status, 
      technique, 
      facilitator,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      page = 1, 
      limit = 20 
    } = req.query;

    // Build filter
    const filter = { project: projectId };
    if (status) filter.status = status;
    if (technique) filter.estimationTechnique = technique;
    if (facilitator) filter.facilitator = facilitator;

    // Build sort
    const sort = {};
    sort[sortBy] = sortOrder === 'desc' ? -1 : 1;

    const estimationSessions = await EstimationSession.find(filter)
      .populate('project', 'name description')
      .populate('facilitator', 'name email')
      .populate('participants', 'name email')
      .populate('userStories', 'title description priority storyPoints')
      .sort(sort)
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await EstimationSession.countDocuments(filter);

    res.json({
      success: true,
      data: {
        sessions: estimationSessions,
        pagination: {
          current: page,
          pages: Math.ceil(total / limit),
          total
        }
      }
    });

  } catch (error) {
    logger.error('Error fetching estimation sessions:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Get estimation session by ID
 * @route GET /api/projects/:projectId/estimation-sessions/:sessionId
 * @access Private
 */
exports.getEstimationSessionById = async (req, res) => {
  try {
    const { projectId, sessionId } = req.params;

    const estimationSession = await EstimationSession.findOne({ 
      _id: sessionId, 
      project: projectId 
    })
      .populate('project', 'name description')
      .populate('facilitator', 'name email')
      .populate('participants', 'name email')
      .populate('userStories', 'title description priority storyPoints epic')
      .populate('currentUserStory', 'title description priority')
      .populate('estimates.estimator', 'name email')
      .populate('discussion.participant', 'name email');

    if (!estimationSession) {
      return res.status(404).json({
        success: false,
        message: 'Estimation session not found'
      });
    }

    res.json({
      success: true,
      data: estimationSession
    });

  } catch (error) {
    logger.error('Error fetching estimation session by ID:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Start estimation session
 * @route PUT /api/projects/:projectId/estimation-sessions/:sessionId/start
 * @access Private (Facilitator)
 */
exports.startEstimationSession = async (req, res) => {
  try {
    const { projectId, sessionId } = req.params;

    const estimationSession = await EstimationSession.findOne({ 
      _id: sessionId, 
      project: projectId 
    });

    if (!estimationSession) {
      return res.status(404).json({
        success: false,
        message: 'Estimation session not found'
      });
    }

    // Check if user is facilitator
    if (estimationSession.facilitator.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Only the facilitator can start the session'
      });
    }

    // Check if session can be started
    if (estimationSession.status !== 'planned') {
      return res.status(400).json({
        success: false,
        message: 'Session can only be started from planned status'
      });
    }

    // Start session
    estimationSession.status = 'active';
    estimationSession.startedAt = new Date();
    
    // Set first user story as current if available
    if (estimationSession.userStories.length > 0) {
      estimationSession.currentUserStory = estimationSession.userStories[0];
      estimationSession.currentUserStoryIndex = 0;
    }

    await estimationSession.save();

    await estimationSession.populate([
      { path: 'facilitator', select: 'name email' },
      { path: 'currentUserStory', select: 'title description priority' }
    ]);

    logger.info(`Estimation session started: ${sessionId} by user ${req.user.id}`);

    res.json({
      success: true,
      message: 'Estimation session started successfully',
      data: estimationSession
    });

  } catch (error) {
    logger.error('Error starting estimation session:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Submit estimate for current user story
 * @route POST /api/projects/:projectId/estimation-sessions/:sessionId/estimate
 * @access Private (Session Participant)
 */
exports.submitEstimate = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation errors',
        errors: errors.array()
      });
    }

    const { projectId, sessionId } = req.params;
    const { value, confidence, reasoning } = req.body;

    const estimationSession = await EstimationSession.findOne({ 
      _id: sessionId, 
      project: projectId 
    });

    if (!estimationSession) {
      return res.status(404).json({
        success: false,
        message: 'Estimation session not found'
      });
    }

    // Check if session is active
    if (estimationSession.status !== 'active') {
      return res.status(400).json({
        success: false,
        message: 'Session is not active'
      });
    }

    // Check if user is participant
    if (!estimationSession.participants.includes(req.user.id)) {
      return res.status(403).json({
        success: false,
        message: 'You are not a participant in this session'
      });
    }

    // Check if estimates are already revealed
    if (estimationSession.estimatesRevealed) {
      return res.status(400).json({
        success: false,
        message: 'Estimates have already been revealed for this user story'
      });
    }

    // Remove existing estimate from this user for current user story
    estimationSession.estimates = estimationSession.estimates.filter(
      estimate => !(estimate.estimator.toString() === req.user.id && 
                   estimate.userStory?.toString() === estimationSession.currentUserStory?.toString())
    );

    // Add new estimate
    const newEstimate = {
      estimator: req.user.id,
      userStory: estimationSession.currentUserStory,
      value: value,
      confidence: confidence || 'medium',
      reasoning: reasoning || '',
      submittedAt: new Date(),
      isRevealed: false
    };

    estimationSession.estimates.push(newEstimate);
    await estimationSession.save();

    logger.info(`Estimate submitted for session ${sessionId} by user ${req.user.id}: ${value}`);

    res.json({
      success: true,
      message: 'Estimate submitted successfully',
      data: {
        estimate: newEstimate,
        totalEstimates: estimationSession.estimates.filter(
          e => e.userStory?.toString() === estimationSession.currentUserStory?.toString()
        ).length,
        totalParticipants: estimationSession.participants.length
      }
    });

  } catch (error) {
    logger.error('Error submitting estimate:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Reveal estimates for current user story
 * @route PUT /api/projects/:projectId/estimation-sessions/:sessionId/reveal
 * @access Private (Facilitator)
 */
exports.revealEstimates = async (req, res) => {
  try {
    const { projectId, sessionId } = req.params;

    const estimationSession = await EstimationSession.findOne({ 
      _id: sessionId, 
      project: projectId 
    })
      .populate('estimates.estimator', 'name email');

    if (!estimationSession) {
      return res.status(404).json({
        success: false,
        message: 'Estimation session not found'
      });
    }

    // Check if user is facilitator
    if (estimationSession.facilitator.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Only the facilitator can reveal estimates'
      });
    }

    // Mark estimates as revealed for current user story
    estimationSession.estimates.forEach(estimate => {
      if (estimate.userStory?.toString() === estimationSession.currentUserStory?.toString()) {
        estimate.isRevealed = true;
      }
    });

    estimationSession.estimatesRevealed = true;
    estimationSession.estimatesRevealedAt = new Date();

    // Calculate statistics
    const currentEstimates = estimationSession.estimates.filter(
      e => e.userStory?.toString() === estimationSession.currentUserStory?.toString()
    );

    const values = currentEstimates.map(e => e.value);
    const statistics = {
      min: Math.min(...values),
      max: Math.max(...values),
      average: values.reduce((sum, val) => sum + val, 0) / values.length,
      consensus: values.every(val => val === values[0]),
      standardDeviation: Math.sqrt(
        values.reduce((sum, val) => sum + Math.pow(val - (values.reduce((s, v) => s + v, 0) / values.length), 2), 0) / values.length
      )
    };

    estimationSession.estimationStatistics = statistics;
    await estimationSession.save();

    logger.info(`Estimates revealed for session ${sessionId} by user ${req.user.id}`);

    res.json({
      success: true,
      message: 'Estimates revealed successfully',
      data: {
        estimates: currentEstimates,
        statistics: statistics,
        consensus: statistics.consensus
      }
    });

  } catch (error) {
    logger.error('Error revealing estimates:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Finalize estimate for current user story and move to next
 * @route PUT /api/projects/:projectId/estimation-sessions/:sessionId/finalize
 * @access Private (Facilitator)
 */
exports.finalizeEstimate = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation errors',
        errors: errors.array()
      });
    }

    const { projectId, sessionId } = req.params;
    const { finalEstimate, reasoning } = req.body;

    const estimationSession = await EstimationSession.findOne({ 
      _id: sessionId, 
      project: projectId 
    });

    if (!estimationSession) {
      return res.status(404).json({
        success: false,
        message: 'Estimation session not found'
      });
    }

    // Check if user is facilitator
    if (estimationSession.facilitator.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Only the facilitator can finalize estimates'
      });
    }

    // Update user story with final estimate
    const userStory = await ProductBacklog.findById(estimationSession.currentUserStory);
    if (userStory) {
      userStory.storyPoints = finalEstimate;
      userStory.estimatedAt = new Date();
      userStory.estimatedBy = req.user.id;
      await userStory.save();
    }

    // Record final estimate
    estimationSession.finalEstimates.push({
      userStory: estimationSession.currentUserStory,
      finalValue: finalEstimate,
      reasoning: reasoning || '',
      finalizedBy: req.user.id,
      finalizedAt: new Date()
    });

    // Move to next user story or complete session
    const currentIndex = estimationSession.currentUserStoryIndex;
    if (currentIndex + 1 < estimationSession.userStories.length) {
      // Move to next user story
      estimationSession.currentUserStoryIndex = currentIndex + 1;
      estimationSession.currentUserStory = estimationSession.userStories[currentIndex + 1];
      estimationSession.estimatesRevealed = false;
      estimationSession.estimatesRevealedAt = null;
      estimationSession.estimationStatistics = null;
      
      // Clear estimates for the new user story (keep historical estimates)
      // Note: We keep all estimates for historical purposes
    } else {
      // Complete session
      estimationSession.status = 'completed';
      estimationSession.completedAt = new Date();
      estimationSession.currentUserStory = null;
      estimationSession.currentUserStoryIndex = -1;
    }

    await estimationSession.save();

    logger.info(`Estimate finalized for session ${sessionId}: ${finalEstimate} points`);

    res.json({
      success: true,
      message: estimationSession.status === 'completed' 
        ? 'Estimation session completed successfully' 
        : 'Estimate finalized, moved to next user story',
      data: {
        finalEstimate,
        userStoryCompleted: userStory?.title,
        sessionStatus: estimationSession.status,
        nextUserStory: estimationSession.currentUserStory,
        progress: {
          completed: estimationSession.finalEstimates.length,
          total: estimationSession.userStories.length
        }
      }
    });

  } catch (error) {
    logger.error('Error finalizing estimate:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Add discussion message
 * @route POST /api/projects/:projectId/estimation-sessions/:sessionId/discussion
 * @access Private (Session Participant)
 */
exports.addDiscussionMessage = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation errors',
        errors: errors.array()
      });
    }

    const { projectId, sessionId } = req.params;
    const { message } = req.body;

    const estimationSession = await EstimationSession.findOne({ 
      _id: sessionId, 
      project: projectId 
    });

    if (!estimationSession) {
      return res.status(404).json({
        success: false,
        message: 'Estimation session not found'
      });
    }

    // Check if user is participant
    if (!estimationSession.participants.includes(req.user.id)) {
      return res.status(403).json({
        success: false,
        message: 'You are not a participant in this session'
      });
    }

    // Add discussion message
    const discussionMessage = {
      participant: req.user.id,
      message: message,
      timestamp: new Date()
    };

    estimationSession.discussion.push(discussionMessage);
    await estimationSession.save();

    await estimationSession.populate('discussion.participant', 'name email');

    res.json({
      success: true,
      message: 'Discussion message added successfully',
      data: discussionMessage
    });

  } catch (error) {
    logger.error('Error adding discussion message:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Get estimation techniques and scales
 * @route GET /api/estimation-techniques
 * @access Private
 */
exports.getEstimationTechniques = async (req, res) => {
  try {
    const techniques = {
      'planning-poker': {
        name: 'Planning Poker',
        description: 'Team-based estimation using Fibonacci sequence',
        scales: {
          'fibonacci': [0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89],
          'modified-fibonacci': [0, 0.5, 1, 2, 3, 5, 8, 13, 20, 40, 100],
          'powers-of-2': [0, 1, 2, 4, 8, 16, 32, 64],
          'linear': [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
        },
        defaultScale: 'fibonacci'
      },
      't-shirt-sizing': {
        name: 'T-Shirt Sizing',
        description: 'Relative sizing using clothing sizes',
        scales: {
          'basic': ['XS', 'S', 'M', 'L', 'XL'],
          'extended': ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL'],
          'numeric-mapping': [
            { size: 'XS', points: 1 },
            { size: 'S', points: 2 },
            { size: 'M', points: 5 },
            { size: 'L', points: 8 },
            { size: 'XL', points: 13 }
          ]
        },
        defaultScale: 'basic'
      },
      'dot-voting': {
        name: 'Dot Voting',
        description: 'Quick consensus building through voting',
        scales: {
          'effort': [1, 2, 3, 4, 5],
          'complexity': ['Low', 'Medium', 'High'],
          'priority': ['Must Have', 'Should Have', 'Could Have', 'Won\'t Have']
        },
        defaultScale: 'effort'
      }
    };

    res.json({
      success: true,
      data: techniques
    });

  } catch (error) {
    logger.error('Error fetching estimation techniques:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};