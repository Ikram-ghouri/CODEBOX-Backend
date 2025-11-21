const ProductOwnerAccountability = require('../models/productOwnerAccountability');
const User = require('../models/user');
const Project = require('../models/project');
const Sprint = require('../models/sprint');
const ProductBacklog = require('../models/productBacklog');

/**
 * SCRUM Product Owner Accountability Controller
 * Implements comprehensive Product Owner role-specific features for SCRUM compliance
 * 
 * Features:
 * - Product Backlog Ownership and Management
 * - Stakeholder Communication and Management
 * - Value Maximization and Business Outcome Tracking
 * - Development Team Support and Collaboration
 * - Product Vision and Strategy Alignment
 * - Performance Metrics and Analytics
 */

// Create Product Owner Accountability Profile
exports.createProductOwnerAccountability = async (req, res) => {
  try {
    const { productOwner, project, sprint } = req.body;
    
    // Validate Product Owner role
    const productOwnerUser = await User.findById(productOwner);
    if (!productOwnerUser || productOwnerUser.role !== 'product-owner') {
      return res.status(400).json({
        success: false,
        message: 'Invalid Product Owner. User must have product-owner role.'
      });
    }
    
    // Validate project exists
    const projectDoc = await Project.findById(project);
    if (!projectDoc) {
      return res.status(404).json({
        success: false,
        message: 'Project not found'
      });
    }
    
    // Check if accountability profile already exists
    const existingAccountability = await ProductOwnerAccountability.findOne({
      productOwner,
      project,
      sprint: sprint || undefined
    });
    
    if (existingAccountability) {
      return res.status(409).json({
        success: false,
        message: 'Product Owner accountability profile already exists for this context'
      });
    }
    
    // Create new accountability profile with SCRUM-compliant defaults
    const accountabilityData = {
      productOwner,
      project,
      sprint,
      backlogOwnership: {
        backlogItems: [],
        backlogMetrics: {
          totalItems: 0,
          readyItems: 0,
          highPriorityItems: 0,
          averageBusinessValue: 0,
          averageUserValue: 0,
          totalEstimatedEffort: 0,
          backlogHealthScore: 0,
          refinementFrequency: 7
        },
        prioritizationDecisions: []
      },
      stakeholderCommunication: {
        stakeholders: [],
        communicationActivities: [],
        communicationMetrics: {
          totalStakeholders: 0,
          activeStakeholders: 0,
          averageSatisfaction: 5,
          communicationFrequency: 0,
          feedbackResponseTime: 0,
          stakeholderEngagement: 0
        }
      },
      valueMaximization: {
        businessMetrics: [],
        featureValueTracking: [],
        valueMetrics: {
          totalDeliveredValue: 0,
          averageFeatureValue: 0,
          valueRealizationRate: 0,
          returnOnInvestment: 0,
          customerSatisfactionIndex: 0,
          marketResponseTime: 0
        }
      },
      developmentTeamSupport: {
        clarificationRequests: [],
        availabilityTracking: {
          scheduledAvailability: [],
          exceptions: [],
          responseTimeCommitment: {
            critical: 2,
            high: 4,
            medium: 24,
            low: 48
          }
        },
        decisionSupport: [],
        supportMetrics: {
          averageResponseTime: 0,
          clarificationRate: 0,
          teamSatisfaction: 5,
          availabilityScore: 100,
          decisionSpeed: 0
        }
      },
      visionAlignment: {
        productVision: {
          statement: '',
          stakeholderBuyIn: 0,
          clarityScore: 5
        },
        strategicAlignment: [],
        roadmapAlignment: {
          currentQuarterFocus: [],
          nextQuarterPlanning: [],
          longTermGoals: [],
          alignmentWithBacklog: 0,
          strategicDebtRatio: 0
        }
      },
      performanceMetrics: {
        backlogManagement: {
          backlogHealthScore: 0,
          prioritizationAccuracy: 0,
          refinementEffectiveness: 0
        },
        stakeholderManagement: {
          stakeholderSatisfaction: 5,
          communicationEffectiveness: 0,
          feedbackIntegrationRate: 0
        },
        valueDelivery: {
          valueRealizationRate: 0,
          businessOutcomeAchievement: 0,
          returnOnInvestment: 0
        },
        teamSupport: {
          teamSatisfactionScore: 5,
          averageResponseTime: 0,
          clarityProvided: 0
        }
      }
    };
    
    const accountability = new ProductOwnerAccountability(accountabilityData);
    await accountability.save();
    
    await accountability.populate([
      { path: 'productOwner', select: 'username email role' },
      { path: 'project', select: 'name description' },
      { path: 'sprint', select: 'sprintNumber startDate endDate goal' }
    ]);
    
    res.status(201).json({
      success: true,
      message: 'Product Owner accountability profile created successfully',
      data: accountability
    });
    
  } catch (error) {
    console.error('Create Product Owner accountability error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create Product Owner accountability profile',
      error: error.message
    });
  }
};

// Get Product Owner Accountability Profile
exports.getProductOwnerAccountability = async (req, res) => {
  try {
    const { id } = req.params;
    
    const accountability = await ProductOwnerAccountability.findById(id)
      .populate('productOwner', 'username email role')
      .populate('project', 'name description')
      .populate('sprint', 'sprintNumber startDate endDate goal')
      .populate('backlogOwnership.backlogItems.itemId')
      .populate('stakeholderCommunication.stakeholders.stakeholderId', 'username email role')
      .populate('developmentTeamSupport.clarificationRequests.fromTeamMember', 'username email role');
    
    if (!accountability) {
      return res.status(404).json({
        success: false,
        message: 'Product Owner accountability profile not found'
      });
    }
    
    res.json({
      success: true,
      data: accountability
    });
    
  } catch (error) {
    console.error('Get Product Owner accountability error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve Product Owner accountability profile',
      error: error.message
    });
  }
};

// Add Backlog Item
exports.addBacklogItem = async (req, res) => {
  try {
    const { accountabilityId } = req.params;
    const itemData = req.body;
    
    const accountability = await ProductOwnerAccountability.findById(accountabilityId);
    if (!accountability) {
      return res.status(404).json({
        success: false,
        message: 'Product Owner accountability profile not found'
      });
    }
    
    // Validate required fields
    const requiredFields = ['itemId', 'businessValue', 'userValue', 'effortEstimate'];
    const missingFields = requiredFields.filter(field => !itemData[field]);
    
    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Missing required fields: ${missingFields.join(', ')}`
      });
    }
    
    // Validate backlog item exists
    const backlogItem = await ProductBacklog.findById(itemData.itemId);
    if (!backlogItem) {
      return res.status(400).json({
        success: false,
        message: 'Backlog item not found'
      });
    }
    
    await accountability.addBacklogItem(itemData);
    
    await accountability.populate('backlogOwnership.backlogItems.itemId');
    
    res.status(201).json({
      success: true,
      message: 'Backlog item added successfully',
      data: accountability.backlogOwnership.backlogItems.slice(-1)[0]
    });
    
  } catch (error) {
    console.error('Add backlog item error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add backlog item',
      error: error.message
    });
  }
};

// Update Item Priority
exports.updateItemPriority = async (req, res) => {
  try {
    const { accountabilityId, itemId } = req.params;
    const { priority, rationale } = req.body;
    
    if (!priority || priority < 1) {
      return res.status(400).json({
        success: false,
        message: 'Valid priority (>= 1) is required'
      });
    }
    
    const accountability = await ProductOwnerAccountability.findById(accountabilityId);
    if (!accountability) {
      return res.status(404).json({
        success: false,
        message: 'Product Owner accountability profile not found'
      });
    }
    
    await accountability.updateItemPriority(itemId, priority);
    
    // Record prioritization decision if rationale provided
    if (rationale) {
      const decisionId = `priority_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      accountability.backlogOwnership.prioritizationDecisions.push({
        decisionId,
        itemsAffected: [itemId],
        decisionType: 'prioritization',
        rationale,
        businessJustification: rationale,
        impactAssessment: {
          businessImpact: 'medium',
          userImpact: 'medium',
          technicalImpact: 'low',
          riskLevel: 'low'
        }
      });
      await accountability.save();
    }
    
    const updatedItem = accountability.backlogOwnership.backlogItems
      .find(item => item.itemId.toString() === itemId);
    
    res.json({
      success: true,
      message: 'Item priority updated successfully',
      data: updatedItem
    });
    
  } catch (error) {
    console.error('Update item priority error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update item priority',
      error: error.message
    });
  }
};

// Add Stakeholder
exports.addStakeholder = async (req, res) => {
  try {
    const { accountabilityId } = req.params;
    const stakeholderData = req.body;
    
    const accountability = await ProductOwnerAccountability.findById(accountabilityId);
    if (!accountability) {
      return res.status(404).json({
        success: false,
        message: 'Product Owner accountability profile not found'
      });
    }
    
    // Validate required fields
    const requiredFields = ['stakeholderId', 'role'];
    const missingFields = requiredFields.filter(field => !stakeholderData[field]);
    
    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Missing required fields: ${missingFields.join(', ')}`
      });
    }
    
    // Validate stakeholder user exists
    const stakeholder = await User.findById(stakeholderData.stakeholderId);
    if (!stakeholder) {
      return res.status(400).json({
        success: false,
        message: 'Stakeholder user not found'
      });
    }
    
    await accountability.addStakeholder(stakeholderData);
    
    await accountability.populate('stakeholderCommunication.stakeholders.stakeholderId', 'username email role');
    
    res.status(201).json({
      success: true,
      message: 'Stakeholder added successfully',
      data: accountability.stakeholderCommunication.stakeholders.slice(-1)[0]
    });
    
  } catch (error) {
    console.error('Add stakeholder error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add stakeholder',
      error: error.message
    });
  }
};

// Record Communication Activity
exports.recordCommunicationActivity = async (req, res) => {
  try {
    const { accountabilityId } = req.params;
    const activityData = req.body;
    
    const accountability = await ProductOwnerAccountability.findById(accountabilityId);
    if (!accountability) {
      return res.status(404).json({
        success: false,
        message: 'Product Owner accountability profile not found'
      });
    }
    
    // Validate required fields
    const requiredFields = ['type', 'duration'];
    const missingFields = requiredFields.filter(field => !activityData[field]);
    
    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Missing required fields: ${missingFields.join(', ')}`
      });
    }
    
    // Validate participants exist
    if (activityData.participants && activityData.participants.length > 0) {
      const participants = await User.find({ _id: { $in: activityData.participants } });
      if (participants.length !== activityData.participants.length) {
        return res.status(400).json({
          success: false,
          message: 'One or more participants not found'
        });
      }
    }
    
    await accountability.recordCommunicationActivity(activityData);
    
    res.status(201).json({
      success: true,
      message: 'Communication activity recorded successfully',
      data: accountability.stakeholderCommunication.communicationActivities.slice(-1)[0]
    });
    
  } catch (error) {
    console.error('Record communication activity error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to record communication activity',
      error: error.message
    });
  }
};

// Add Clarification Request
exports.addClarificationRequest = async (req, res) => {
  try {
    const { accountabilityId } = req.params;
    const requestData = req.body;
    
    const accountability = await ProductOwnerAccountability.findById(accountabilityId);
    if (!accountability) {
      return res.status(404).json({
        success: false,
        message: 'Product Owner accountability profile not found'
      });
    }
    
    // Validate required fields
    const requiredFields = ['fromTeamMember', 'question'];
    const missingFields = requiredFields.filter(field => !requestData[field]);
    
    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Missing required fields: ${missingFields.join(', ')}`
      });
    }
    
    // Validate team member exists
    const teamMember = await User.findById(requestData.fromTeamMember);
    if (!teamMember) {
      return res.status(400).json({
        success: false,
        message: 'Team member not found'
      });
    }
    
    await accountability.addClarificationRequest(requestData);
    
    await accountability.populate('developmentTeamSupport.clarificationRequests.fromTeamMember', 'username email role');
    
    res.status(201).json({
      success: true,
      message: 'Clarification request added successfully',
      data: accountability.developmentTeamSupport.clarificationRequests.slice(-1)[0]
    });
    
  } catch (error) {
    console.error('Add clarification request error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add clarification request',
      error: error.message
    });
  }
};

// Respond to Clarification Request
exports.respondToClarification = async (req, res) => {
  try {
    const { accountabilityId, requestId } = req.params;
    const responseData = req.body;
    
    if (!responseData.response) {
      return res.status(400).json({
        success: false,
        message: 'Response text is required'
      });
    }
    
    const accountability = await ProductOwnerAccountability.findById(accountabilityId);
    if (!accountability) {
      return res.status(404).json({
        success: false,
        message: 'Product Owner accountability profile not found'
      });
    }
    
    await accountability.respondToClarification(requestId, responseData);
    
    const updatedRequest = accountability.developmentTeamSupport.clarificationRequests
      .find(req => req.requestId === requestId);
    
    res.json({
      success: true,
      message: 'Clarification response provided successfully',
      data: updatedRequest
    });
    
  } catch (error) {
    console.error('Respond to clarification error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to respond to clarification request',
      error: error.message
    });
  }
};

// Add Business Metric
exports.addBusinessMetric = async (req, res) => {
  try {
    const { accountabilityId } = req.params;
    const metricData = req.body;
    
    const accountability = await ProductOwnerAccountability.findById(accountabilityId);
    if (!accountability) {
      return res.status(404).json({
        success: false,
        message: 'Product Owner accountability profile not found'
      });
    }
    
    // Validate required fields
    const requiredFields = ['name', 'category', 'baseline', 'target'];
    const missingFields = requiredFields.filter(field => !metricData[field]);
    
    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Missing required fields: ${missingFields.join(', ')}`
      });
    }
    
    const metricId = `metric_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    accountability.valueMaximization.businessMetrics.push({
      metricId,
      ...metricData,
      current: metricData.baseline || 0,
      historicalData: [{
        date: new Date(),
        value: metricData.baseline || 0,
        context: 'Initial baseline'
      }]
    });
    
    await accountability.save();
    
    res.status(201).json({
      success: true,
      message: 'Business metric added successfully',
      data: accountability.valueMaximization.businessMetrics.slice(-1)[0]
    });
    
  } catch (error) {
    console.error('Add business metric error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add business metric',
      error: error.message
    });
  }
};

// Update Product Vision
exports.updateProductVision = async (req, res) => {
  try {
    const { accountabilityId } = req.params;
    const { statement, stakeholderBuyIn, clarityScore } = req.body;
    
    if (!statement || statement.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Vision statement is required'
      });
    }
    
    const accountability = await ProductOwnerAccountability.findById(accountabilityId);
    if (!accountability) {
      return res.status(404).json({
        success: false,
        message: 'Product Owner accountability profile not found'
      });
    }
    
    accountability.visionAlignment.productVision.statement = statement;
    accountability.visionAlignment.productVision.lastUpdated = new Date();
    
    if (stakeholderBuyIn !== undefined) {
      accountability.visionAlignment.productVision.stakeholderBuyIn = stakeholderBuyIn;
    }
    
    if (clarityScore !== undefined) {
      accountability.visionAlignment.productVision.clarityScore = clarityScore;
    }
    
    await accountability.save();
    
    res.json({
      success: true,
      message: 'Product vision updated successfully',
      data: accountability.visionAlignment.productVision
    });
    
  } catch (error) {
    console.error('Update product vision error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update product vision',
      error: error.message
    });
  }
};

// Update Performance Metrics
exports.updatePerformanceMetrics = async (req, res) => {
  try {
    const { accountabilityId } = req.params;
    const { backlogManagement, stakeholderManagement, valueDelivery, teamSupport } = req.body;
    
    const accountability = await ProductOwnerAccountability.findById(accountabilityId);
    if (!accountability) {
      return res.status(404).json({
        success: false,
        message: 'Product Owner accountability profile not found'
      });
    }
    
    if (backlogManagement) {
      accountability.performanceMetrics.backlogManagement = {
        ...accountability.performanceMetrics.backlogManagement,
        ...backlogManagement
      };
    }
    
    if (stakeholderManagement) {
      accountability.performanceMetrics.stakeholderManagement = {
        ...accountability.performanceMetrics.stakeholderManagement,
        ...stakeholderManagement
      };
    }
    
    if (valueDelivery) {
      accountability.performanceMetrics.valueDelivery = {
        ...accountability.performanceMetrics.valueDelivery,
        ...valueDelivery
      };
    }
    
    if (teamSupport) {
      accountability.performanceMetrics.teamSupport = {
        ...accountability.performanceMetrics.teamSupport,
        ...teamSupport
      };
    }
    
    await accountability.save();
    
    res.json({
      success: true,
      message: 'Performance metrics updated successfully',
      data: accountability.performanceMetrics
    });
    
  } catch (error) {
    console.error('Update performance metrics error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update performance metrics',
      error: error.message
    });
  }
};

// Get Product Owner Performance Metrics
exports.getProductOwnerMetrics = async (req, res) => {
  try {
    const { productOwnerId, projectId } = req.params;
    
    // Validate Product Owner exists
    const productOwner = await User.findById(productOwnerId);
    if (!productOwner || productOwner.role !== 'product-owner') {
      return res.status(400).json({
        success: false,
        message: 'Invalid Product Owner'
      });
    }
    
    const metrics = await ProductOwnerAccountability.getProductOwnerMetrics(productOwnerId, projectId);
    
    res.json({
      success: true,
      data: metrics[0] || {
        avgBacklogHealth: 0,
        avgStakeholderSatisfaction: 0,
        avgResponseTime: 0,
        avgValueRealization: 0,
        totalClarifications: 0,
        totalStakeholders: 0
      }
    });
    
  } catch (error) {
    console.error('Get Product Owner metrics error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve Product Owner metrics',
      error: error.message
    });
  }
};

// Get Value Trends
exports.getValueTrends = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { days = 30 } = req.query;
    
    const trends = await ProductOwnerAccountability.getValueTrends(projectId, parseInt(days));
    
    res.json({
      success: true,
      data: trends
    });
    
  } catch (error) {
    console.error('Get value trends error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve value trends',
      error: error.message
    });
  }
};

// Get Backlog Health Summary
exports.getBacklogHealthSummary = async (req, res) => {
  try {
    const { accountabilityId } = req.params;
    
    const accountability = await ProductOwnerAccountability.findById(accountabilityId)
      .populate('backlogOwnership.backlogItems.itemId');
    
    if (!accountability) {
      return res.status(404).json({
        success: false,
        message: 'Product Owner accountability profile not found'
      });
    }
    
    const summary = {
      backlogReadinessPercentage: accountability.backlogReadinessPercentage,
      backlogMetrics: accountability.backlogOwnership.backlogMetrics,
      topPriorityItems: accountability.backlogOwnership.backlogItems
        .sort((a, b) => a.priority - b.priority)
        .slice(0, 10),
      itemsNeedingAttention: accountability.backlogOwnership.backlogItems
        .filter(item => !item.definitionOfReady?.isReady || item.acceptanceCriteria?.length === 0)
        .length
    };
    
    res.json({
      success: true,
      data: summary
    });
    
  } catch (error) {
    console.error('Get backlog health summary error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve backlog health summary',
      error: error.message
    });
  }
};

// Get Stakeholder Engagement Summary
exports.getStakeholderEngagementSummary = async (req, res) => {
  try {
    const { accountabilityId } = req.params;
    
    const accountability = await ProductOwnerAccountability.findById(accountabilityId)
      .populate('stakeholderCommunication.stakeholders.stakeholderId', 'username email role');
    
    if (!accountability) {
      return res.status(404).json({
        success: false,
        message: 'Product Owner accountability profile not found'
      });
    }
    
    const summary = {
      stakeholderEngagementSummary: accountability.stakeholderEngagementSummary,
      communicationMetrics: accountability.stakeholderCommunication.communicationMetrics,
      recentActivities: accountability.stakeholderCommunication.communicationActivities
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .slice(0, 10),
      stakeholdersByInfluence: {
        high: accountability.stakeholderCommunication.stakeholders.filter(s => s.influence === 'high'),
        medium: accountability.stakeholderCommunication.stakeholders.filter(s => s.influence === 'medium'),
        low: accountability.stakeholderCommunication.stakeholders.filter(s => s.influence === 'low')
      }
    };
    
    res.json({
      success: true,
      data: summary
    });
    
  } catch (error) {
    console.error('Get stakeholder engagement summary error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve stakeholder engagement summary',
      error: error.message
    });
  }
};

// List All Product Owner Accountabilities
exports.getAllProductOwnerAccountabilities = async (req, res) => {
  try {
    const { 
      productOwner, 
      project, 
      sprint,
      page = 1, 
      limit = 10,
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;
    
    const query = {};
    if (productOwner) query.productOwner = productOwner;
    if (project) query.project = project;
    if (sprint) query.sprint = sprint;
    
    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;
    
    const accountabilities = await ProductOwnerAccountability.find(query)
      .populate('productOwner', 'username email role')
      .populate('project', 'name description')
      .populate('sprint', 'sprintNumber startDate endDate goal')
      .sort(sortOptions)
      .limit(limit * 1)
      .skip((page - 1) * limit);
    
    const total = await ProductOwnerAccountability.countDocuments(query);
    
    res.json({
      success: true,
      data: accountabilities,
      pagination: {
        page: parseInt(page),
        pages: Math.ceil(total / limit),
        total,
        limit: parseInt(limit)
      }
    });
    
  } catch (error) {
    console.error('Get all Product Owner accountabilities error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve Product Owner accountabilities',
      error: error.message
    });
  }
};

/**
 * Get accountability summary for a Product Owner
 * @route GET /api/product-owner-accountability/:accountabilityId/accountability-summary
 */
exports.getAccountabilitySummary = async (req, res) => {
  try {
    const { accountabilityId } = req.params;

    const accountability = await ProductOwnerAccountability.findById(accountabilityId);
    if (!accountability) {
      return res.status(404).json({
        success: false,
        message: 'Product Owner accountability not found'
      });
    }

    // Calculate summary metrics
    const summary = {
      accountabilityId: accountability._id,
      overallAccountability: accountability.performanceMetrics?.overallAccountability || 'Not Available',
      backlogHealth: {
        totalItems: accountability.backlogItems?.length || 0,
        highPriority: accountability.backlogItems?.filter(item => item.priority === 'high').length || 0,
        readyItems: accountability.backlogItems?.filter(item => item.status === 'ready').length || 0
      },
      stakeholderEngagement: {
        totalStakeholders: accountability.stakeholderManagement?.length || 0,
        activeCommunications: accountability.communicationActivities?.length || 0,
        pendingClarifications: accountability.clarificationRequests?.filter(req => req.status === 'pending').length || 0
      },
      businessValue: {
        totalMetrics: accountability.businessMetrics?.length || 0,
        visionClarity: accountability.productVision?.clarityScore || 'Not Available'
      },
      lastUpdated: accountability.updatedAt
    };

    res.json({
      success: true,
      data: summary
    });
  } catch (error) {
    console.error('Error getting accountability summary:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get accountability summary',
      error: error.message
    });
  }
};

/**
 * Get decision log for a Product Owner
 * @route GET /api/product-owner-accountability/:accountabilityId/decision-log
 */
exports.getDecisionLog = async (req, res) => {
  try {
    const { accountabilityId } = req.params;

    const accountability = await ProductOwnerAccountability.findById(accountabilityId);
    if (!accountability) {
      return res.status(404).json({
        success: false,
        message: 'Product Owner accountability not found'
      });
    }

    // Extract decision history from backlog items and priority changes
    const decisionLog = [];
    
    // Add backlog item decisions
    if (accountability.backlogItems) {
      accountability.backlogItems.forEach(item => {
        decisionLog.push({
          type: 'backlog_item',
          decision: `Added backlog item: ${item.title}`,
          rationale: item.description || 'No rationale provided',
          impact: `Priority: ${item.priority}, Status: ${item.status}`,
          timestamp: item.createdAt || accountability.createdAt,
          itemId: item._id
        });
      });
    }

    // Add business metric decisions
    if (accountability.businessMetrics) {
      accountability.businessMetrics.forEach(metric => {
        decisionLog.push({
          type: 'business_metric',
          decision: `Updated business metric: ${metric.metricName}`,
          rationale: `Target value: ${metric.targetValue}`,
          impact: `Current value: ${metric.currentValue}`,
          timestamp: metric.recordedAt || accountability.updatedAt,
          metricId: metric._id
        });
      });
    }

    // Sort by timestamp (newest first)
    decisionLog.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    res.json({
      success: true,
      data: {
        accountabilityId: accountability._id,
        decisions: decisionLog,
        totalDecisions: decisionLog.length
      }
    });
  } catch (error) {
    console.error('Error getting decision log:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get decision log',
      error: error.message
    });
  }
};

/**
 * Get team support dashboard for a Product Owner
 * @route GET /api/product-owner-accountability/:accountabilityId/team-support-dashboard
 */
exports.getTeamSupportDashboard = async (req, res) => {
  try {
    const { accountabilityId } = req.params;

    const accountability = await ProductOwnerAccountability.findById(accountabilityId);
    if (!accountability) {
      return res.status(404).json({
        success: false,
        message: 'Product Owner accountability not found'
      });
    }

    // Calculate team support metrics
    const dashboard = {
      accountabilityId: accountability._id,
      clarificationSupport: {
        totalRequests: accountability.clarificationRequests?.length || 0,
        pendingRequests: accountability.clarificationRequests?.filter(req => req.status === 'pending').length || 0,
        resolvedRequests: accountability.clarificationRequests?.filter(req => req.status === 'resolved').length || 0,
        averageResponseTime: this.calculateAverageResponseTime(accountability.clarificationRequests) || 'N/A'
      },
      stakeholderCommunication: {
        totalStakeholders: accountability.stakeholderManagement?.length || 0,
        recentCommunications: accountability.communicationActivities?.length || 0,
        engagementLevel: this.calculateEngagementLevel(accountability.stakeholderManagement) || 'Not Available'
      },
      backlogSupport: {
        totalItems: accountability.backlogItems?.length || 0,
        readyItems: accountability.backlogItems?.filter(item => item.status === 'ready').length || 0,
        blockedItems: accountability.backlogItems?.filter(item => item.status === 'blocked').length || 0
      },
      productVisionSupport: {
        visionClarity: accountability.productVision?.clarityScore || 'Not Available',
        stakeholderBuyIn: accountability.productVision?.stakeholderBuyIn || 'Not Available'
      },
      lastUpdated: accountability.updatedAt
    };

    res.json({
      success: true,
      data: dashboard
    });
  } catch (error) {
    console.error('Error getting team support dashboard:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get team support dashboard',
      error: error.message
    });
  }
};

module.exports = exports;