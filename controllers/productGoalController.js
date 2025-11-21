const ProductGoal = require('../models/productGoal');
const Project = require('../models/project');
const { validationResult } = require('express-validator');
const logger = require('../utils/logger');

/**
 * Product Goal Controller
 * Handles SCRUM Product Goal operations following Jira methodology
 */

/**
 * Create a new Product Goal
 * @route POST /api/product-goals
 * @access Private (Product Owner, Scrum Master)
 */
exports.createProductGoal = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation errors',
        errors: errors.array()
      });
    }

    const {
      title,
      description,
      vision,
      project,
      valueProposition,
      targetAudience,
      startDate,
      targetDate,
      businessObjectives,
      successCriteria,
      milestones,
      stakeholders
    } = req.body;

    // Validate project exists
    const projectDoc = await Project.findById(project);
    if (!projectDoc) {
      return res.status(404).json({
        success: false,
        message: 'Project not found'
      });
    }

    const productGoal = new ProductGoal({
      title,
      description,
      vision,
      project,
      valueProposition,
      targetAudience,
      startDate,
      targetDate,
      businessObjectives: businessObjectives || [],
      successCriteria: successCriteria || [],
      milestones: milestones || [],
      stakeholders: stakeholders || [],
      productOwner: req.user.id,
      createdBy: req.user.id
    });

    await productGoal.save();

    const populatedGoal = await ProductGoal.findById(productGoal._id)
      .populate('project', 'title description')
      .populate('productOwner', 'name email')
      .populate('stakeholders.user', 'name email role');

    logger.info(`Product Goal created: ${productGoal._id} by user: ${req.user.id}`);

    res.status(201).json({
      success: true,
      message: 'Product Goal created successfully',
      data: populatedGoal
    });

  } catch (error) {
    logger.error('Error creating Product Goal:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Get all Product Goals for a project
 * @route GET /api/product-goals/project/:projectId
 * @access Private
 */
exports.getProductGoalsByProject = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { status, page = 1, limit = 10 } = req.query;

    const goals = await ProductGoal.getActiveForProject(projectId);

    res.status(200).json({
      success: true,
      data: goals,
      message: `Found ${goals.length} product goals`
    });

  } catch (error) {
    logger.error('Error fetching Product Goals:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

/**
 * Get Product Goal by ID
 * @route GET /api/product-goals/:id
 * @access Private
 */
exports.getProductGoalById = async (req, res) => {
  try {
    const { id } = req.params;

    const productGoal = await ProductGoal.findById(id)
      .populate('project', 'title description')
      .populate('productOwner', 'name email')
      .populate('stakeholders.user', 'name email role')
      .populate('createdBy', 'name email')
      .populate('parentGoal', 'title')
      .populate('childGoals', 'title status progress');

    if (!productGoal) {
      return res.status(404).json({
        success: false,
        message: 'Product Goal not found'
      });
    }

    res.status(200).json({
      success: true,
      data: {
        ...productGoal.toObject(),
        healthScore: productGoal.healthScore,
        daysUntilTarget: productGoal.daysUntilTarget
      }
    });

  } catch (error) {
    logger.error('Error fetching Product Goal:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

/**
 * Update Product Goal
 * @route PUT /api/product-goals/:id
 * @access Private (Product Owner, Scrum Master)
 */
exports.updateProductGoal = async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;

    // Remove fields that shouldn't be updated directly
    delete updateData.createdBy;
    delete updateData.createdAt;

    const productGoal = await ProductGoal.findByIdAndUpdate(
      id,
      {
        ...updateData,
        lastUpdatedAt: new Date()
      },
      { new: true }
    ).populate('project', 'title')
     .populate('productOwner', 'name email')
     .populate('stakeholders.user', 'name email');

    if (!productGoal) {
      return res.status(404).json({
        success: false,
        message: 'Product Goal not found'
      });
    }

    logger.info(`Product Goal updated: ${id} by user: ${req.user.id}`);

    res.status(200).json({
      success: true,
      message: 'Product Goal updated successfully',
      data: productGoal
    });

  } catch (error) {
    logger.error('Error updating Product Goal:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

/**
 * Add stakeholder feedback to Product Goal
 * @route POST /api/product-goals/:id/feedback
 * @access Private (Stakeholders)
 */
exports.addStakeholderFeedback = async (req, res) => {
  try {
    const { id } = req.params;
    const { feedback, category, priority = 'medium' } = req.body;

    if (!feedback || !category) {
      return res.status(400).json({
        success: false,
        message: 'Feedback and category are required'
      });
    }

    const productGoal = await ProductGoal.findById(id);
    if (!productGoal) {
      return res.status(404).json({
        success: false,
        message: 'Product Goal not found'
      });
    }

    await productGoal.addStakeholderFeedback(req.user.id, feedback, category, priority);

    logger.info(`Stakeholder feedback added to Product Goal: ${id} by user: ${req.user.id}`);

    res.status(200).json({
      success: true,
      message: 'Stakeholder feedback added successfully',
      data: productGoal
    });

  } catch (error) {
    logger.error('Error adding stakeholder feedback:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Internal server error'
    });
  }
};

/**
 * Update metric value for Product Goal
 * @route PUT /api/product-goals/:id/metrics/:metricName
 * @access Private (Product Owner, Team Members)
 */
exports.updateMetricValue = async (req, res) => {
  try {
    const { id, metricName } = req.params;
    const { value, notes = '' } = req.body;

    if (value === undefined || value === null) {
      return res.status(400).json({
        success: false,
        message: 'Metric value is required'
      });
    }

    const productGoal = await ProductGoal.findById(id);
    if (!productGoal) {
      return res.status(404).json({
        success: false,
        message: 'Product Goal not found'
      });
    }

    await productGoal.updateMetricValue(metricName, value, notes);

    logger.info(`Metric ${metricName} updated for Product Goal: ${id} by user: ${req.user.id}`);

    res.status(200).json({
      success: true,
      message: 'Metric updated successfully',
      data: productGoal
    });

  } catch (error) {
    logger.error('Error updating metric:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Internal server error'
    });
  }
};

/**
 * Add milestone to Product Goal
 * @route POST /api/product-goals/:id/milestones
 * @access Private (Product Owner, Scrum Master)
 */
exports.addMilestone = async (req, res) => {
  try {
    const { id } = req.params;
    const { title, description, targetDate, criteria = [] } = req.body;

    if (!title || !targetDate) {
      return res.status(400).json({
        success: false,
        message: 'Title and target date are required'
      });
    }

    const productGoal = await ProductGoal.findById(id);
    if (!productGoal) {
      return res.status(404).json({
        success: false,
        message: 'Product Goal not found'
      });
    }

    await productGoal.addMilestone(title, description, targetDate, criteria);

    logger.info(`Milestone added to Product Goal: ${id} by user: ${req.user.id}`);

    res.status(200).json({
      success: true,
      message: 'Milestone added successfully',
      data: productGoal
    });

  } catch (error) {
    logger.error('Error adding milestone:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

/**
 * Complete milestone
 * @route PUT /api/product-goals/:id/milestones/:milestoneIndex/complete
 * @access Private (Product Owner, Team Members)
 */
exports.completeMilestone = async (req, res) => {
  try {
    const { id, milestoneIndex } = req.params;

    const productGoal = await ProductGoal.findById(id);
    if (!productGoal) {
      return res.status(404).json({
        success: false,
        message: 'Product Goal not found'
      });
    }

    await productGoal.completeMilestone(parseInt(milestoneIndex));

    logger.info(`Milestone ${milestoneIndex} completed for Product Goal: ${id} by user: ${req.user.id}`);

    res.status(200).json({
      success: true,
      message: 'Milestone completed successfully',
      data: productGoal
    });

  } catch (error) {
    logger.error('Error completing milestone:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Internal server error'
    });
  }
};

/**
 * Get overdue Product Goals
 * @route GET /api/product-goals/overdue
 * @access Private (Product Owner, Scrum Master)
 */
exports.getOverdueGoals = async (req, res) => {
  try {
    const { projectId } = req.query;

    const overdueGoals = await ProductGoal.getOverdue(projectId);

    res.status(200).json({
      success: true,
      data: overdueGoals,
      message: `Found ${overdueGoals.length} overdue product goals`
    });

  } catch (error) {
    logger.error('Error fetching overdue goals:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

/**
 * Get Product Goal dashboard metrics
 * @route GET /api/product-goals/:id/dashboard
 * @access Private
 */
exports.getGoalDashboard = async (req, res) => {
  try {
    const { id } = req.params;

    const productGoal = await ProductGoal.findById(id)
      .populate('successMetrics')
      .populate('stakeholders.user', 'name email');

    if (!productGoal) {
      return res.status(404).json({
        success: false,
        message: 'Product Goal not found'
      });
    }

    const dashboard = {
      overview: {
        title: productGoal.title,
        status: productGoal.status,
        progress: productGoal.progress,
        healthScore: productGoal.healthScore,
        daysUntilTarget: productGoal.daysUntilTarget
      },
      milestones: {
        total: productGoal.milestones.length,
        completed: productGoal.milestones.filter(m => m.status === 'completed').length,
        upcoming: productGoal.milestones.filter(m => 
          m.status === 'not-started' && new Date(m.targetDate) > new Date()
        ).length
      },
      successMetrics: productGoal.successMetrics.map(metric => ({
        name: metric.name,
        currentValue: metric.currentValue,
        targetValue: metric.targetValue,
        unit: metric.unit,
        achievement: Math.round((metric.currentValue / metric.targetValue) * 100)
      })),
      stakeholderFeedback: {
        total: productGoal.stakeholders.reduce((total, s) => total + s.feedback.length, 0),
        byCategory: {}
      },
      risks: {
        total: productGoal.risks.length,
        high: productGoal.risks.filter(r => r.impact === 'high' || r.probability === 'high').length,
        unresolved: productGoal.risks.filter(r => r.status !== 'resolved').length
      }
    };

    // Group feedback by category
    productGoal.stakeholders.forEach(stakeholder => {
      stakeholder.feedback.forEach(fb => {
        if (!dashboard.stakeholderFeedback.byCategory[fb.category]) {
          dashboard.stakeholderFeedback.byCategory[fb.category] = 0;
        }
        dashboard.stakeholderFeedback.byCategory[fb.category]++;
      });
    });

    res.status(200).json({
      success: true,
      data: dashboard
    });

  } catch (error) {
    logger.error('Error fetching goal dashboard:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

/**
 * Update Product Goal status
 * @route PUT /api/product-goals/:id/status
 * @access Private (Product Owner)
 */
exports.updateGoalStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const validStatuses = ['draft', 'approved', 'active', 'on-hold', 'completed', 'cancelled'];
    
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid status'
      });
    }

    const updateData = { 
      status,
      lastUpdatedAt: new Date()
    };

    if (status === 'completed') {
      updateData.actualCompletionDate = new Date();
      updateData.progress = 100;
    }

    const productGoal = await ProductGoal.findByIdAndUpdate(
      id,
      updateData,
      { new: true }
    ).populate('project', 'title')
     .populate('productOwner', 'name email');

    if (!productGoal) {
      return res.status(404).json({
        success: false,
        message: 'Product Goal not found'
      });
    }

    logger.info(`Product Goal status updated: ${id} to ${status} by user: ${req.user.id}`);

    res.status(200).json({
      success: true,
      message: 'Product Goal status updated successfully',
      data: productGoal
    });

  } catch (error) {
    logger.error('Error updating goal status:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

/**
 * Delete Product Goal
 * @route DELETE /api/product-goals/:id
 * @access Private (Product Owner)
 */
exports.deleteProductGoal = async (req, res) => {
  try {
    const { id } = req.params;

    const productGoal = await ProductGoal.findById(id);
    if (!productGoal) {
      return res.status(404).json({
        success: false,
        message: 'Product Goal not found'
      });
    }

    // Only allow deletion if not active or completed
    if (['active', 'completed'].includes(productGoal.status)) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete active or completed Product Goal'
      });
    }

    await ProductGoal.findByIdAndDelete(id);

    logger.info(`Product Goal deleted: ${id} by user: ${req.user.id}`);

    res.status(200).json({
      success: true,
      message: 'Product Goal deleted successfully'
    });

  } catch (error) {
    logger.error('Error deleting Product Goal:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};