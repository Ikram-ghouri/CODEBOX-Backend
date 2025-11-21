const Epic = require('../models/epic');
const Project = require('../models/project');
const ProductBacklog = require('../models/productBacklog');
const { validationResult } = require('express-validator');
const logger = require('../utils/logger');

/**
 * Epic Controller
 * Handles Epic management operations following Jira methodology
 */

/**
 * Create a new Epic
 * @route POST /api/projects/:projectId/epics
 * @access Private (Product Owner, Project Manager)
 */
exports.createEpic = async (req, res) => {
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
      theme,
      businessValue,
      targetQuarter,
      acceptanceCriteria,
      stakeholders,
      priority,
      labels
    } = req.body;

    // Validate project exists
    const project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({
        success: false,
        message: 'Project not found'
      });
    }

    // Create Epic
    const epic = new Epic({
      title,
      description,
      theme: theme || 'general',
      project: projectId,
      createdBy: req.user.id,
      businessValue: businessValue || 0,
      targetQuarter,
      acceptanceCriteria: acceptanceCriteria || [],
      stakeholders: stakeholders || [],
      priority: priority || 'medium',
      labels: labels || [],
      status: 'planning',
      progressTracking: {
        totalStoryPoints: 0,
        completedStoryPoints: 0,
        totalUserStories: 0,
        completedUserStories: 0,
        progressPercentage: 0
      },
      deliveryTracking: {
        estimatedDeliveryDate: null,
        actualDeliveryDate: null,
        milestones: [],
        dependencies: []
      }
    });

    await epic.save();

    // Populate references
    await epic.populate([
      { path: 'project', select: 'name description' },
      { path: 'createdBy', select: 'name email' },
      { path: 'stakeholders.user', select: 'name email' }
    ]);

    logger.info(`Epic created: ${epic.title} in project ${projectId} by user ${req.user.id}`);

    res.status(201).json({
      success: true,
      message: 'Epic created successfully',
      data: epic
    });

  } catch (error) {
    logger.error('Error creating Epic:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Get all Epics for a project
 * @route GET /api/projects/:projectId/epics
 * @access Private
 */
exports.getEpics = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { 
      status, 
      theme, 
      priority, 
      quarter,
      sortBy = 'priority',
      sortOrder = 'desc',
      page = 1, 
      limit = 20 
    } = req.query;

    // Build filter
    const filter = { project: projectId };
    if (status) filter.status = status;
    if (theme) filter.theme = theme;
    if (priority) filter.priority = priority;
    if (quarter) filter.targetQuarter = quarter;

    // Build sort
    const sort = {};
    sort[sortBy] = sortOrder === 'desc' ? -1 : 1;

    const epics = await Epic.find(filter)
      .populate('project', 'name description')
      .populate('createdBy', 'name email')
      .populate('stakeholders.user', 'name email')
      .populate('userStories', 'title status storyPoints')
      .sort(sort)
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Epic.countDocuments(filter);

    // Calculate aggregated metrics
    const metrics = await Epic.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          totalEpics: { $sum: 1 },
          totalBusinessValue: { $sum: '$businessValue' },
          avgProgressPercentage: { $avg: '$progressTracking.progressPercentage' },
          statusBreakdown: {
            $push: '$status'
          },
          themeBreakdown: {
            $push: '$theme'
          }
        }
      }
    ]);

    res.json({
      success: true,
      data: {
        epics,
        pagination: {
          current: page,
          pages: Math.ceil(total / limit),
          total
        },
        metrics: metrics[0] || {
          totalEpics: 0,
          totalBusinessValue: 0,
          avgProgressPercentage: 0,
          statusBreakdown: [],
          themeBreakdown: []
        }
      }
    });

  } catch (error) {
    logger.error('Error fetching Epics:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Get Epic by ID
 * @route GET /api/projects/:projectId/epics/:epicId
 * @access Private
 */
exports.getEpicById = async (req, res) => {
  try {
    const { projectId, epicId } = req.params;

    const epic = await Epic.findOne({ _id: epicId, project: projectId })
      .populate('project', 'name description')
      .populate('createdBy', 'name email')
      .populate('stakeholders.user', 'name email')
      .populate({
        path: 'userStories',
        select: 'title description status storyPoints priority assignee',
        populate: {
          path: 'assignee',
          select: 'name email'
        }
      });

    if (!epic) {
      return res.status(404).json({
        success: false,
        message: 'Epic not found'
      });
    }

    res.json({
      success: true,
      data: epic
    });

  } catch (error) {
    logger.error('Error fetching Epic by ID:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Update Epic
 * @route PUT /api/projects/:projectId/epics/:epicId
 * @access Private (Product Owner, Project Manager, Epic Creator)
 */
exports.updateEpic = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation errors',
        errors: errors.array()
      });
    }

    const { projectId, epicId } = req.params;
    const updateData = req.body;

    const epic = await Epic.findOne({ _id: epicId, project: projectId });
    if (!epic) {
      return res.status(404).json({
        success: false,
        message: 'Epic not found'
      });
    }

    // Check permissions (Product Owner, Project Manager, or Epic Creator)
    const hasPermission = req.user.role === 'product_owner' || 
                         req.user.role === 'project_manager' ||
                         epic.createdBy.toString() === req.user.id;

    if (!hasPermission) {
      return res.status(403).json({
        success: false,
        message: 'Insufficient permissions to update this Epic'
      });
    }

    // Update Epic
    Object.assign(epic, updateData);
    epic.lastModified = new Date();
    epic.lastModifiedBy = req.user.id;

    await epic.save();

    // Populate references
    await epic.populate([
      { path: 'project', select: 'name description' },
      { path: 'createdBy', select: 'name email' },
      { path: 'lastModifiedBy', select: 'name email' },
      { path: 'stakeholders.user', select: 'name email' }
    ]);

    logger.info(`Epic updated: ${epic.title} by user ${req.user.id}`);

    res.json({
      success: true,
      message: 'Epic updated successfully',
      data: epic
    });

  } catch (error) {
    logger.error('Error updating Epic:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Delete Epic
 * @route DELETE /api/projects/:projectId/epics/:epicId
 * @access Private (Product Owner, Project Manager, Epic Creator)
 */
exports.deleteEpic = async (req, res) => {
  try {
    const { projectId, epicId } = req.params;

    const epic = await Epic.findOne({ _id: epicId, project: projectId });
    if (!epic) {
      return res.status(404).json({
        success: false,
        message: 'Epic not found'
      });
    }

    // Check permissions
    const hasPermission = req.user.role === 'product_owner' || 
                         req.user.role === 'project_manager' ||
                         epic.createdBy.toString() === req.user.id;

    if (!hasPermission) {
      return res.status(403).json({
        success: false,
        message: 'Insufficient permissions to delete this Epic'
      });
    }

    // Check if Epic has associated User Stories
    if (epic.userStories && epic.userStories.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete Epic with associated User Stories. Please remove or reassign User Stories first.'
      });
    }

    await Epic.findByIdAndDelete(epicId);

    logger.info(`Epic deleted: ${epic.title} by user ${req.user.id}`);

    res.json({
      success: true,
      message: 'Epic deleted successfully'
    });

  } catch (error) {
    logger.error('Error deleting Epic:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Add User Story to Epic
 * @route POST /api/projects/:projectId/epics/:epicId/user-stories
 * @access Private (Product Owner, Scrum Master)
 */
exports.addUserStoryToEpic = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation errors',
        errors: errors.array()
      });
    }

    const { projectId, epicId } = req.params;
    const { userStoryId } = req.body;

    const epic = await Epic.findOne({ _id: epicId, project: projectId });
    if (!epic) {
      return res.status(404).json({
        success: false,
        message: 'Epic not found'
      });
    }

    // Validate User Story exists and belongs to same project
    const userStory = await ProductBacklog.findOne({ 
      _id: userStoryId, 
      projectId: projectId 
    });

    if (!userStory) {
      return res.status(404).json({
        success: false,
        message: 'User Story not found in this project'
      });
    }

    // Check if User Story is already in Epic
    if (epic.userStories.includes(userStoryId)) {
      return res.status(400).json({
        success: false,
        message: 'User Story already assigned to this Epic'
      });
    }

    // Add User Story to Epic
    epic.userStories.push(userStoryId);
    
    // Update User Story to reference Epic
    userStory.epic = epicId;
    
    // Update Epic progress tracking
    await epic.updateProgressTracking();
    
    await Promise.all([epic.save(), userStory.save()]);

    logger.info(`User Story ${userStoryId} added to Epic ${epicId}`);

    res.json({
      success: true,
      message: 'User Story added to Epic successfully',
      data: epic
    });

  } catch (error) {
    logger.error('Error adding User Story to Epic:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Remove User Story from Epic
 * @route DELETE /api/projects/:projectId/epics/:epicId/user-stories/:userStoryId
 * @access Private (Product Owner, Scrum Master)
 */
exports.removeUserStoryFromEpic = async (req, res) => {
  try {
    const { projectId, epicId, userStoryId } = req.params;

    const epic = await Epic.findOne({ _id: epicId, project: projectId });
    if (!epic) {
      return res.status(404).json({
        success: false,
        message: 'Epic not found'
      });
    }

    // Remove User Story from Epic
    epic.userStories = epic.userStories.filter(
      storyId => storyId.toString() !== userStoryId
    );

    // Update User Story to remove Epic reference
    const userStory = await ProductBacklog.findById(userStoryId);
    if (userStory) {
      userStory.epic = null;
      await userStory.save();
    }

    // Update Epic progress tracking
    await epic.updateProgressTracking();
    await epic.save();

    logger.info(`User Story ${userStoryId} removed from Epic ${epicId}`);

    res.json({
      success: true,
      message: 'User Story removed from Epic successfully',
      data: epic
    });

  } catch (error) {
    logger.error('Error removing User Story from Epic:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Update Epic status
 * @route PUT /api/projects/:projectId/epics/:epicId/status
 * @access Private (Product Owner, Project Manager)
 */
exports.updateEpicStatus = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation errors',
        errors: errors.array()
      });
    }

    const { projectId, epicId } = req.params;
    const { status, reason } = req.body;

    const epic = await Epic.findOne({ _id: epicId, project: projectId });
    if (!epic) {
      return res.status(404).json({
        success: false,
        message: 'Epic not found'
      });
    }

    const oldStatus = epic.status;
    epic.status = status;

    // Add status change to history
    epic.statusHistory.push({
      status,
      changedBy: req.user.id,
      changedAt: new Date(),
      reason: reason || `Status changed from ${oldStatus} to ${status}`
    });

    // Update delivery tracking if completed
    if (status === 'completed' && !epic.deliveryTracking.actualDeliveryDate) {
      epic.deliveryTracking.actualDeliveryDate = new Date();
    }

    await epic.save();

    logger.info(`Epic status updated: ${epic.title} from ${oldStatus} to ${status}`);

    res.json({
      success: true,
      message: 'Epic status updated successfully',
      data: epic
    });

  } catch (error) {
    logger.error('Error updating Epic status:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Get Epic metrics and analytics
 * @route GET /api/projects/:projectId/epics/:epicId/metrics
 * @access Private
 */
exports.getEpicMetrics = async (req, res) => {
  try {
    const { projectId, epicId } = req.params;

    const epic = await Epic.findOne({ _id: epicId, project: projectId })
      .populate({
        path: 'userStories',
        select: 'title status storyPoints priority createdAt completedAt'
      });

    if (!epic) {
      return res.status(404).json({
        success: false,
        message: 'Epic not found'
      });
    }

    // Calculate detailed metrics
    const userStories = epic.userStories || [];
    const completedStories = userStories.filter(story => story.status === 'done');
    
    const metrics = {
      overview: {
        title: epic.title,
        status: epic.status,
        businessValue: epic.businessValue,
        theme: epic.theme,
        priority: epic.priority
      },
      progress: {
        totalUserStories: userStories.length,
        completedUserStories: completedStories.length,
        progressPercentage: userStories.length > 0 ? 
          Math.round((completedStories.length / userStories.length) * 100) : 0,
        totalStoryPoints: userStories.reduce((sum, story) => sum + (story.storyPoints || 0), 0),
        completedStoryPoints: completedStories.reduce((sum, story) => sum + (story.storyPoints || 0), 0)
      },
      velocity: {
        avgStoryPointsPerStory: userStories.length > 0 ? 
          userStories.reduce((sum, story) => sum + (story.storyPoints || 0), 0) / userStories.length : 0,
        completionRate: userStories.length > 0 ? completedStories.length / userStories.length : 0
      },
      timeline: {
        createdAt: epic.createdAt,
        targetQuarter: epic.targetQuarter,
        estimatedDeliveryDate: epic.deliveryTracking.estimatedDeliveryDate,
        actualDeliveryDate: epic.deliveryTracking.actualDeliveryDate
      },
      stakeholders: {
        count: epic.stakeholders.length,
        engagement: epic.stakeholders.map(sh => ({
          user: sh.user,
          role: sh.role,
          engagementLevel: sh.engagementLevel
        }))
      }
    };

    res.json({
      success: true,
      data: metrics
    });

  } catch (error) {
    logger.error('Error fetching Epic metrics:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};