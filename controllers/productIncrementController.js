const ProductIncrement = require('../models/productIncrement');
const ProductGoal = require('../models/productGoal');
const DefinitionOfDone = require('../models/definitionOfDone');
const Sprint = require('../models/sprint');
const { validationResult } = require('express-validator');
const logger = require('../utils/logger');

/**
 * Product Increment Controller
 * Handles SCRUM Product Increment operations following Jira methodology
 */

/**
 * Create a new Product Increment
 * @route POST /api/product-increments
 * @access Private (Scrum Master, Product Owner, Team Lead)
 */
exports.createProductIncrement = async (req, res) => {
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
      sprint,
      project,
      productGoal,
      incrementItems,
      businessValue
    } = req.body;

    // Validate sprint exists and is active
    const sprintDoc = await Sprint.findById(sprint);
    if (!sprintDoc) {
      return res.status(404).json({
        success: false,
        message: 'Sprint not found'
      });
    }

    // Validate product goal exists
    const productGoalDoc = await ProductGoal.findById(productGoal);
    if (!productGoalDoc) {
      return res.status(404).json({
        success: false,
        message: 'Product Goal not found'
      });
    }

    // Get Definition of Done for this project
    const dod = await DefinitionOfDone.getActiveForProject(project);
    if (!dod) {
      return res.status(400).json({
        success: false,
        message: 'No active Definition of Done found for this project'
      });
    }

    // Create DoD criteria for increment items
    const enhancedIncrementItems = incrementItems.map(item => ({
      ...item,
      defintionOfDoneCriteria: dod.criteria.map(criteria => ({
        criteria: criteria.title,
        isMet: false,
        notes: ''
      }))
    }));

    const productIncrement = new ProductIncrement({
      title,
      description,
      sprint,
      project,
      productGoal,
      incrementItems: enhancedIncrementItems,
      businessValue: businessValue || 0,
      createdBy: req.user.id
    });

    await productIncrement.save();

    // Update sprint with product increment reference
    await Sprint.findByIdAndUpdate(sprint, {
      productIncrement: productIncrement._id
    });

    const populatedIncrement = await ProductIncrement.findById(productIncrement._id)
      .populate('sprint', 'name goal startDate endDate')
      .populate('productGoal', 'title vision')
      .populate('createdBy', 'name email');

    logger.info(`Product Increment created: ${productIncrement._id} by user: ${req.user.id}`);

    res.status(201).json({
      success: true,
      message: 'Product Increment created successfully',
      data: populatedIncrement
    });

  } catch (error) {
    logger.error('Error creating Product Increment:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Get all Product Increments for a project
 * @route GET /api/product-increments/project/:projectId
 * @access Private
 */
exports.getProductIncrementsByProject = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { status, sprint, page = 1, limit = 10 } = req.query;

    const query = { project: projectId };
    
    if (status) {
      query.status = status;
    }
    
    if (sprint) {
      query.sprint = sprint;
    }

    const skip = (page - 1) * limit;

    const increments = await ProductIncrement.find(query)
      .populate('sprint', 'name sprintNumber startDate endDate')
      .populate('productGoal', 'title vision')
      .populate('createdBy', 'name email')
      .populate('acceptedBy', 'name email')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip(skip);

    const total = await ProductIncrement.countDocuments(query);

    res.status(200).json({
      success: true,
      data: increments,
      pagination: {
        current: page,
        pages: Math.ceil(total / limit),
        total
      }
    });

  } catch (error) {
    logger.error('Error fetching Product Increments:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

/**
 * Get potentially shippable increments
 * @route GET /api/product-increments/shippable/:projectId
 * @access Private (Product Owner, Stakeholders)
 */
exports.getShippableIncrements = async (req, res) => {
  try {
    const { projectId } = req.params;

    const shippableIncrements = await ProductIncrement.getShippableIncrements(projectId);

    res.status(200).json({
      success: true,
      data: shippableIncrements,
      message: `Found ${shippableIncrements.length} potentially shippable increments`
    });

  } catch (error) {
    logger.error('Error fetching shippable increments:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

/**
 * Update DoD criteria for an increment
 * @route PUT /api/product-increments/:id/dod-criteria
 * @access Private (Team Members)
 */
exports.updateDoDCriteria = async (req, res) => {
  try {
    const { id } = req.params;
    const { criteriaId, isMet, evidence, notes } = req.body;

    const increment = await ProductIncrement.findById(id);
    if (!increment) {
      return res.status(404).json({
        success: false,
        message: 'Product Increment not found'
      });
    }

    await increment.updateDoDCriteria(criteriaId, isMet, req.user.id, evidence, notes);

    const updatedIncrement = await ProductIncrement.findById(id)
      .populate('sprint', 'name goal')
      .populate('productGoal', 'title');

    logger.info(`DoD criteria updated for increment: ${id} by user: ${req.user.id}`);

    res.status(200).json({
      success: true,
      message: 'Definition of Done criteria updated successfully',
      data: updatedIncrement
    });

  } catch (error) {
    logger.error('Error updating DoD criteria:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Internal server error'
    });
  }
};

/**
 * Mark increment as potentially shippable
 * @route PUT /api/product-increments/:id/mark-shippable
 * @access Private (Product Owner, Scrum Master)
 */
exports.markAsPotentiallyShippable = async (req, res) => {
  try {
    const { id } = req.params;

    const increment = await ProductIncrement.findById(id);
    if (!increment) {
      return res.status(404).json({
        success: false,
        message: 'Product Increment not found'
      });
    }

    await increment.markAsPotentiallyShippable();

    logger.info(`Increment marked as potentially shippable: ${id} by user: ${req.user.id}`);

    res.status(200).json({
      success: true,
      message: 'Product Increment marked as potentially shippable',
      data: increment
    });

  } catch (error) {
    logger.error('Error marking increment as shippable:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Internal server error'
    });
  }
};

/**
 * Add stakeholder feedback to increment
 * @route POST /api/product-increments/:id/feedback
 * @access Private (Stakeholders, Product Owner)
 */
exports.addStakeholderFeedback = async (req, res) => {
  try {
    const { id } = req.params;
    const { feedback, rating, category = 'functionality' } = req.body;

    if (!feedback || !rating) {
      return res.status(400).json({
        success: false,
        message: 'Feedback and rating are required'
      });
    }

    const increment = await ProductIncrement.findById(id);
    if (!increment) {
      return res.status(404).json({
        success: false,
        message: 'Product Increment not found'
      });
    }

    await increment.addStakeholderFeedback(req.user.id, feedback, rating, category);

    logger.info(`Stakeholder feedback added to increment: ${id} by user: ${req.user.id}`);

    res.status(200).json({
      success: true,
      message: 'Stakeholder feedback added successfully',
      data: increment
    });

  } catch (error) {
    logger.error('Error adding stakeholder feedback:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

/**
 * Update increment status
 * @route PUT /api/product-increments/:id/status
 * @access Private (Product Owner, Scrum Master)
 */
exports.updateIncrementStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, rejectionReason } = req.body;

    const validStatuses = ['in-progress', 'ready-for-review', 'reviewed', 'accepted', 'rejected', 'shipped'];
    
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

    if (status === 'accepted') {
      updateData.acceptedBy = req.user.id;
      updateData.acceptedAt = new Date();
    } else if (status === 'rejected' && rejectionReason) {
      updateData.rejectionReason = rejectionReason;
    }

    const increment = await ProductIncrement.findByIdAndUpdate(
      id,
      updateData,
      { new: true }
    ).populate('sprint', 'name goal')
     .populate('productGoal', 'title')
     .populate('acceptedBy', 'name email');

    if (!increment) {
      return res.status(404).json({
        success: false,
        message: 'Product Increment not found'
      });
    }

    logger.info(`Increment status updated: ${id} to ${status} by user: ${req.user.id}`);

    res.status(200).json({
      success: true,
      message: 'Product Increment status updated successfully',
      data: increment
    });

  } catch (error) {
    logger.error('Error updating increment status:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

/**
 * Get increment details with completion status
 * @route GET /api/product-increments/:id
 * @access Private
 */
exports.getProductIncrementById = async (req, res) => {
  try {
    const { id } = req.params;

    const increment = await ProductIncrement.findById(id)
      .populate('sprint', 'name sprintNumber goal startDate endDate')
      .populate('productGoal', 'title vision valueProposition')
      .populate('createdBy', 'name email')
      .populate('acceptedBy', 'name email')
      .populate('incrementItems.productBacklogItem', 'title userStory priority storyPoints')
      .populate('demoDetails.attendees.user', 'name email role')
      .populate('demoDetails.feedback.stakeholder', 'name email');

    if (!increment) {
      return res.status(404).json({
        success: false,
        message: 'Product Increment not found'
      });
    }

    // Calculate DoD completion status
    increment.calculateDoDCompletion();

    res.status(200).json({
      success: true,
      data: {
        ...increment.toObject(),
        completionStatus: increment.completionStatus
      }
    });

  } catch (error) {
    logger.error('Error fetching Product Increment:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

/**
 * Delete Product Increment
 * @route DELETE /api/product-increments/:id
 * @access Private (Scrum Master, Product Owner)
 */
exports.deleteProductIncrement = async (req, res) => {
  try {
    const { id } = req.params;

    const increment = await ProductIncrement.findById(id);
    if (!increment) {
      return res.status(404).json({
        success: false,
        message: 'Product Increment not found'
      });
    }

    // Only allow deletion if not shipped
    if (increment.status === 'shipped') {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete shipped Product Increment'
      });
    }

    await ProductIncrement.findByIdAndDelete(id);

    // Remove reference from sprint
    if (increment.sprint) {
      await Sprint.findByIdAndUpdate(increment.sprint, {
        $unset: { productIncrement: "" }
      });
    }

    logger.info(`Product Increment deleted: ${id} by user: ${req.user.id}`);

    res.status(200).json({
      success: true,
      message: 'Product Increment deleted successfully'
    });

  } catch (error) {
    logger.error('Error deleting Product Increment:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

/**
 * Get increment metrics and analytics
 * @route GET /api/product-increments/:id/metrics
 * @access Private
 */
exports.getIncrementMetrics = async (req, res) => {
  try {
    const { id } = req.params;

    const increment = await ProductIncrement.findById(id);
    if (!increment) {
      return res.status(404).json({
        success: false,
        message: 'Product Increment not found'
      });
    }

    const metrics = {
      completionStatus: increment.completionStatus,
      qualityMetrics: increment.qualityMetrics,
      valueRealization: increment.valueRealization,
      stakeholderSatisfaction: {
        averageRating: 0,
        totalFeedback: increment.demoDetails.feedback.length,
        feedbackByCategory: {}
      }
    };

    // Calculate stakeholder satisfaction
    if (increment.demoDetails.feedback.length > 0) {
      const totalRating = increment.demoDetails.feedback.reduce((sum, fb) => sum + fb.rating, 0);
      metrics.stakeholderSatisfaction.averageRating = 
        Math.round((totalRating / increment.demoDetails.feedback.length) * 100) / 100;

      // Group feedback by category
      increment.demoDetails.feedback.forEach(fb => {
        if (!metrics.stakeholderSatisfaction.feedbackByCategory[fb.category]) {
          metrics.stakeholderSatisfaction.feedbackByCategory[fb.category] = 0;
        }
        metrics.stakeholderSatisfaction.feedbackByCategory[fb.category]++;
      });
    }

    res.status(200).json({
      success: true,
      data: metrics
    });

  } catch (error) {
    logger.error('Error fetching increment metrics:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};