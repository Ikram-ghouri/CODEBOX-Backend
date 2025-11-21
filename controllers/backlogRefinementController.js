const BacklogRefinementSession = require('../models/backlogRefinement');
const ProductBacklog = require('../models/productBacklog');
const Sprint = require('../models/sprint');
const Project = require('../models/project');
const { validationResult } = require('express-validator');

/**
 * Backlog Refinement Controller
 * Implements SCRUM Product Backlog Refinement as per SCRUM Primer
 * "five or ten percent of each Sprint must be dedicated by the Team to refining the Product Backlog"
 */

// Get all refinement sessions for a project
exports.getRefinementSessions = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { sprintId, status, limit = 20, page = 1 } = req.query;

    // Verify project access
    const project = await Project.findOne({
      _id: projectId,
      'members.userId': req.user._id
    });

    if (!project) {
      return res.status(404).json({ 
        success: false, 
        message: 'Project not found or access denied' 
      });
    }

    // Build query
    const query = { project: projectId };
    if (sprintId) query.sprint = sprintId;
    if (status) query.status = status;

    const sessions = await BacklogRefinementSession.find(query)
      .populate('sprint', 'name sprintNumber startDate endDate')
      .populate('facilitator', 'name email')
      .populate('attendees.user', 'name email role')
      .populate('refinedItems.backlogItem', 'title priority storyPoints')
      .sort({ scheduledStartTime: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));

    const total = await BacklogRefinementSession.countDocuments(query);

    res.json({
      success: true,
      sessions,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit))
      }
    });

  } catch (error) {
    console.error('[REFINEMENT] Get sessions error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to retrieve refinement sessions',
      error: error.message 
    });
  }
};

// Get specific refinement session
exports.getRefinementSession = async (req, res) => {
  try {
    const { sessionId } = req.params;

    const session = await BacklogRefinementSession.findById(sessionId)
      .populate('project', 'title')
      .populate('sprint', 'name sprintNumber startDate endDate durationDays')
      .populate('facilitator', 'name email role')
      .populate('attendees.user', 'name email role skills')
      .populate('refinedItems.backlogItem', 'title description priority storyPoints status userStory')
      .populate('actionItems.assignedTo', 'name email');

    if (!session) {
      return res.status(404).json({ 
        success: false, 
        message: 'Refinement session not found' 
      });
    }

    // Verify access
    const hasAccess = await Project.findOne({
      _id: session.project._id,
      'members.userId': req.user._id
    });

    if (!hasAccess) {
      return res.status(403).json({ 
        success: false, 
        message: 'Access denied to this refinement session' 
      });
    }

    res.json({
      success: true,
      session
    });

  } catch (error) {
    console.error('[REFINEMENT] Get session error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to retrieve refinement session',
      error: error.message 
    });
  }
};

// Create new refinement session
exports.createRefinementSession = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { projectId } = req.params;
    const {
      title,
      sprintId,
      scheduledStartTime,
      scheduledEndTime,
      sprintCapacityPercentage = 7.5,
      sessionType,
      focusArea,
      goals,
      attendees
    } = req.body;

    // Verify project access and role
    const project = await Project.findOne({
      _id: projectId,
      'members.userId': req.user._id
    });

    if (!project) {
      return res.status(404).json({ 
        success: false, 
        message: 'Project not found or access denied' 
      });
    }

    // Verify sprint exists and belongs to project
    const sprint = await Sprint.findOne({ _id: sprintId, project: projectId });
    if (!sprint) {
      return res.status(404).json({ 
        success: false, 
        message: 'Sprint not found or does not belong to project' 
      });
    }

    // Calculate allocated hours based on sprint capacity
    const sprintDurationHours = sprint.durationDays * 8; // Assuming 8-hour workdays
    const teamSize = sprint.team ? sprint.team.length : project.members.length;
    const totalSprintCapacity = sprintDurationHours * teamSize;
    const allocatedHours = (totalSprintCapacity * sprintCapacityPercentage) / 100;

    // Create refinement session
    const refinementSession = new BacklogRefinementSession({
      title,
      project: projectId,
      sprint: sprintId,
      scheduledStartTime: new Date(scheduledStartTime),
      scheduledEndTime: new Date(scheduledEndTime),
      sprintCapacityPercentage,
      allocatedHours,
      facilitator: req.user._id,
      sessionType: sessionType || 'regular-grooming',
      focusArea: focusArea || 'next-sprint',
      goals: goals || [
        { goal: 'Refine and estimate upcoming backlog items', achieved: false },
        { goal: 'Clarify acceptance criteria and dependencies', achieved: false }
      ],
      attendees: attendees || []
    });

    await refinementSession.save();

    // Populate for response
    await refinementSession.populate([
      { path: 'facilitator', select: 'name email role' },
      { path: 'attendees.user', select: 'name email role' },
      { path: 'sprint', select: 'name sprintNumber startDate endDate' }
    ]);

    res.status(201).json({
      success: true,
      message: 'Refinement session created successfully',
      session: refinementSession
    });

  } catch (error) {
    console.error('[REFINEMENT] Create session error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to create refinement session',
      error: error.message 
    });
  }
};

// Start refinement session
exports.startRefinementSession = async (req, res) => {
  try {
    const { sessionId } = req.params;

    const session = await BacklogRefinementSession.findById(sessionId);
    if (!session) {
      return res.status(404).json({ 
        success: false, 
        message: 'Refinement session not found' 
      });
    }

    // Verify user can start session (facilitator or scrum master)
    const userRoles = ['scrum_master', 'team_lead', 'product_owner'];
    if (session.facilitator.toString() !== req.user._id.toString() && 
        !userRoles.includes(req.user.role)) {
      return res.status(403).json({ 
        success: false, 
        message: 'Only the facilitator or Scrum Master can start the session' 
      });
    }

    await session.startSession();

    res.json({
      success: true,
      message: 'Refinement session started',
      session
    });

  } catch (error) {
    console.error('[REFINEMENT] Start session error:', error);
    res.status(500).json({ 
      success: false, 
      message: error.message 
    });
  }
};

// Add refined item to session
exports.addRefinedItem = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { sessionId } = req.params;
    const {
      backlogItemId,
      activityType,
      timeSpent,
      participants,
      outcomes,
      notes
    } = req.body;

    const session = await BacklogRefinementSession.findById(sessionId);
    if (!session) {
      return res.status(404).json({ 
        success: false, 
        message: 'Refinement session not found' 
      });
    }

    if (session.status !== 'in-progress') {
      return res.status(400).json({ 
        success: false, 
        message: 'Can only add items to active sessions' 
      });
    }

    // Verify backlog item exists
    const backlogItem = await ProductBacklog.findById(backlogItemId);
    if (!backlogItem) {
      return res.status(404).json({ 
        success: false, 
        message: 'Product backlog item not found' 
      });
    }

    // Add refined item to session
    const refinedItemData = {
      backlogItem: backlogItemId,
      activityType,
      timeSpent,
      participants: participants || [{ user: req.user._id, role: req.user.role }],
      outcomes: outcomes || {},
      notes
    };

    await session.addRefinedItem(refinedItemData);

    // Update the actual backlog item if outcomes specify changes
    if (outcomes) {
      if (outcomes.newStoryPoints && outcomes.estimationChanged) {
        backlogItem.storyPoints = outcomes.newStoryPoints;
      }
      if (outcomes.acceptanceCriteriaUpdated && outcomes.newAcceptanceCriteria) {
        backlogItem.acceptanceCriteria = outcomes.newAcceptanceCriteria;
      }
      
      await backlogItem.save();
    }

    await session.populate('refinedItems.backlogItem', 'title priority storyPoints');

    res.json({
      success: true,
      message: 'Refined item added to session',
      session,
      updatedItem: backlogItem
    });

  } catch (error) {
    console.error('[REFINEMENT] Add refined item error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to add refined item',
      error: error.message 
    });
  }
};

// Complete refinement session
exports.completeRefinementSession = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { sessionId } = req.params;
    const {
      sessionSummary,
      sessionEffectiveness,
      actionItems,
      nextSessionRecommendations
    } = req.body;

    const session = await BacklogRefinementSession.findById(sessionId);
    if (!session) {
      return res.status(404).json({ 
        success: false, 
        message: 'Refinement session not found' 
      });
    }

    // Verify user can complete session
    const userRoles = ['scrum_master', 'team_lead', 'product_owner'];
    if (session.facilitator.toString() !== req.user._id.toString() && 
        !userRoles.includes(req.user.role)) {
      return res.status(403).json({ 
        success: false, 
        message: 'Only the facilitator or Scrum Master can complete the session' 
      });
    }

    await session.completeSession(sessionSummary, sessionEffectiveness, actionItems);

    if (nextSessionRecommendations) {
      session.nextSessionRecommendations = nextSessionRecommendations;
      await session.save();
    }

    await session.populate([
      { path: 'actionItems.assignedTo', select: 'name email' },
      { path: 'refinedItems.backlogItem', select: 'title priority storyPoints' }
    ]);

    res.json({
      success: true,
      message: 'Refinement session completed successfully',
      session
    });

  } catch (error) {
    console.error('[REFINEMENT] Complete session error:', error);
    res.status(500).json({ 
      success: false, 
      message: error.message 
    });
  }
};

// Get sprint refinement allocation and compliance
exports.getSprintRefinementMetrics = async (req, res) => {
  try {
    const { projectId, sprintId } = req.params;

    // Verify access
    const project = await Project.findOne({
      _id: projectId,
      'members.userId': req.user._id
    });

    if (!project) {
      return res.status(404).json({ 
        success: false, 
        message: 'Project not found or access denied' 
      });
    }

    const metrics = await BacklogRefinementSession.getSprintRefinementAllocation(sprintId);
    
    // Get sprint details for context
    const sprint = await Sprint.findById(sprintId).select('name sprintNumber startDate endDate durationDays');
    
    // Calculate additional metrics
    const sessions = await BacklogRefinementSession.find({ sprint: sprintId })
      .populate('refinedItems.backlogItem', 'title storyPoints')
      .select('sessionEffectiveness refinedItems complianceMetrics');

    const averageEffectiveness = sessions.length > 0 ? 
      sessions.reduce((sum, s) => sum + (s.sessionEffectiveness?.overallEffectiveness || 0), 0) / sessions.length : 0;

    const totalItemsRefined = sessions.reduce((sum, s) => sum + (s.refinedItems?.length || 0), 0);
    
    const complianceScore = sessions.length > 0 ? 
      sessions.filter(s => s.complianceMetrics?.scrumGuidelinesMet).length / sessions.length * 100 : 0;

    res.json({
      success: true,
      sprint,
      metrics: {
        ...metrics,
        averageEffectiveness: Math.round(averageEffectiveness * 10) / 10,
        totalItemsRefined,
        complianceScore: Math.round(complianceScore),
        scrumCompliant: metrics.averageCapacityPercentage >= 5 && metrics.averageCapacityPercentage <= 10,
        recommendations: generateRefinementRecommendations(metrics, averageEffectiveness, complianceScore)
      }
    });

  } catch (error) {
    console.error('[REFINEMENT] Get metrics error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to retrieve refinement metrics',
      error: error.message 
    });
  }
};

// Auto-schedule refinement sessions for sprint
exports.scheduleSprintRefinement = async (req, res) => {
  try {
    const { projectId, sprintId } = req.params;
    const { sprintCapacityHours = 320 } = req.body; // Default 2-week sprint, 4 people, 8h/day

    // Verify access and role
    const project = await Project.findOne({
      _id: projectId,
      'members.userId': req.user._id
    });

    if (!project) {
      return res.status(404).json({ 
        success: false, 
        message: 'Project not found or access denied' 
      });
    }

    // Check if user can schedule (Scrum Master, Team Lead, Product Owner)
    const allowedRoles = ['scrum_master', 'team_lead', 'product_owner'];
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ 
        success: false, 
        message: 'Only Scrum Master, Team Lead, or Product Owner can schedule refinement sessions' 
      });
    }

    const sessions = await BacklogRefinementSession.scheduleSprintRefinementSessions(sprintId, sprintCapacityHours);

    // Set facilitator to current user for all sessions
    await BacklogRefinementSession.updateMany(
      { _id: { $in: sessions.map(s => s._id) } },
      { facilitator: req.user._id }
    );

    await BacklogRefinementSession.populate(sessions, [
      { path: 'sprint', select: 'name sprintNumber startDate endDate' },
      { path: 'facilitator', select: 'name email role' }
    ]);

    res.status(201).json({
      success: true,
      message: `Scheduled ${sessions.length} refinement sessions for the sprint`,
      sessions
    });

  } catch (error) {
    console.error('[REFINEMENT] Schedule sprint refinement error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to schedule refinement sessions',
      error: error.message 
    });
  }
};

// Helper function to generate recommendations
function generateRefinementRecommendations(metrics, effectiveness, compliance) {
  const recommendations = [];

  if (metrics.averageCapacityPercentage < 5) {
    recommendations.push({
      type: 'capacity-increase',
      priority: 'high',
      message: 'Increase refinement time allocation to meet SCRUM 5-10% guideline',
      action: 'Schedule additional refinement sessions'
    });
  }

  if (metrics.averageCapacityPercentage > 10) {
    recommendations.push({
      type: 'capacity-optimize',
      priority: 'medium',
      message: 'Refinement allocation exceeds SCRUM 10% guideline',
      action: 'Consider shorter sessions or fewer refinement activities'
    });
  }

  if (effectiveness < 3.5) {
    recommendations.push({
      type: 'effectiveness-improve',
      priority: 'high',
      message: 'Session effectiveness is below optimal level',
      action: 'Improve preparation, focus, and facilitation techniques'
    });
  }

  if (compliance < 70) {
    recommendations.push({
      type: 'compliance-improve',
      priority: 'high',
      message: 'SCRUM compliance rate is below acceptable threshold',
      action: 'Ensure Product Owner participation and proper team engagement'
    });
  }

  if (metrics.totalActualHours > metrics.totalAllocatedHours * 1.2) {
    recommendations.push({
      type: 'time-management',
      priority: 'medium',
      message: 'Sessions consistently running over allocated time',
      action: 'Improve time management and session focus'
    });
  }

  return recommendations;
}

module.exports = {
  getRefinementSessions: exports.getRefinementSessions,
  getRefinementSession: exports.getRefinementSession,
  createRefinementSession: exports.createRefinementSession,
  startRefinementSession: exports.startRefinementSession,
  addRefinedItem: exports.addRefinedItem,
  completeRefinementSession: exports.completeRefinementSession,
  getSprintRefinementMetrics: exports.getSprintRefinementMetrics,
  scheduleSprintRefinement: exports.scheduleSprintRefinement
};