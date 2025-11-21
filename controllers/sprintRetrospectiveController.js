const SprintRetrospective = require('../models/sprintRetrospective');
const Sprint = require('../models/sprint');
const Project = require('../models/project');
const User = require('../models/user');

// SCRUM Sprint Retrospective Controller
// Implements timeboxed Sprint Retrospective meetings with team reflection and continuous improvement

// Get sprint retrospectives for a project
const getSprintRetrospectives = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { sprintId, status, limit = 20, page = 1 } = req.query;
    
    const query = { project: projectId };
    if (sprintId) query.sprint = sprintId;
    if (status) query.status = status;
    
    const skip = (page - 1) * limit;
    
    const retrospectives = await SprintRetrospective.find(query)
      .populate('sprint', 'sprintNumber duration startDate endDate sprintGoal')
      .populate('project', 'name')
      .populate('participants.scrumMaster', 'name email')
      .populate('participants.developmentTeam', 'name email')
      .sort({ 'meetingSchedule.scheduledDate': -1 })
      .limit(parseInt(limit))
      .skip(skip);
    
    const total = await SprintRetrospective.countDocuments(query);
    
    res.status(200).json({
      success: true,
      data: {
        retrospectives,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(total / limit),
          totalItems: total,
          itemsPerPage: parseInt(limit)
        }
      }
    });
  } catch (error) {
    console.error('Error fetching sprint retrospectives:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch sprint retrospectives',
      error: error.message
    });
  }
};

// Get upcoming sprint retrospectives
const getUpcomingRetrospectives = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { days = 14 } = req.query;
    
    const retrospectives = await SprintRetrospective.getUpcomingRetrospectives(projectId, parseInt(days));
    
    res.status(200).json({
      success: true,
      data: retrospectives
    });
  } catch (error) {
    console.error('Error fetching upcoming retrospectives:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch upcoming retrospectives',
      error: error.message
    });
  }
};

// Get sprint retrospective by ID
const getSprintRetrospectiveById = async (req, res) => {
  try {
    const { retrospectiveId } = req.params;
    
    const retrospective = await SprintRetrospective.findById(retrospectiveId)
      .populate('sprint', 'sprintNumber duration startDate endDate sprintGoal')
      .populate('project', 'name description')
      .populate('participants.scrumMaster', 'name email')
      .populate('participants.developmentTeam', 'name email role')
      .populate('retrospectiveStructure.generateInsights.whatWentWell.submittedBy', 'name')
      .populate('retrospectiveStructure.generateInsights.whatDidntGoWell.submittedBy', 'name')
      .populate('retrospectiveStructure.decideWhatToDo.improvementActions.assignedTo', 'name email');
    
    if (!retrospective) {
      return res.status(404).json({
        success: false,
        message: 'Sprint retrospective not found'
      });
    }
    
    res.status(200).json({
      success: true,
      data: retrospective
    });
  } catch (error) {
    console.error('Error fetching sprint retrospective:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch sprint retrospective',
      error: error.message
    });
  }
};

// Create new sprint retrospective
const createSprintRetrospective = async (req, res) => {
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
    
    // Check if sprint retrospective already exists for this sprint
    const existingRetrospective = await SprintRetrospective.findOne({ sprint: sprintId });
    if (existingRetrospective) {
      return res.status(409).json({
        success: false,
        message: 'Sprint retrospective already exists for this sprint'
      });
    }
    
    // Calculate target duration based on sprint duration (SCRUM guideline: 45 minutes per week)
    const targetDuration = Math.min(sprint.duration * 45, 180); // Max 3 hours for 4-week sprint
    
    const retrospectiveData = {
      sprint: sprintId,
      project: projectId,
      meetingSchedule: {
        ...meetingSchedule,
        duration: targetDuration
      },
      participants,
      timeboxing: {
        targetDuration,
        ...timeboxing,
        segmentTimings: {
          setTheStage: { allocatedTime: Math.floor(targetDuration * 0.08) }, // 8%
          gatherData: { allocatedTime: Math.floor(targetDuration * 0.25) }, // 25%
          generateInsights: { allocatedTime: Math.floor(targetDuration * 0.33) }, // 33%
          decideWhatToDo: { allocatedTime: Math.floor(targetDuration * 0.25) }, // 25%
          closeRetrospective: { allocatedTime: Math.floor(targetDuration * 0.08) } // 8%
        }
      },
      // Initialize retrospective structure
      retrospectiveStructure: {
        setTheStage: {
          retrospectiveGoal: 'Inspect and adapt our process to increase effectiveness',
          groundRules: [
            'Everyone participates',
            'Stay focused on the process, not people',
            'Be honest and respectful',
            'Come with an open mind',
            'Focus on what we can control'
          ]
        },
        gatherData: {
          timeline: [],
          feelingCards: []
        },
        generateInsights: {
          whatWentWell: [],
          whatDidntGoWell: [],
          puzzles: [],
          patterns: []
        },
        decideWhatToDo: {
          improvementActions: [],
          experiments: [],
          commitments: []
        },
        closeRetrospective: {}
      }
    };
    
    const retrospective = new SprintRetrospective(retrospectiveData);
    await retrospective.save();
    
    await retrospective.populate([
      { path: 'sprint', select: 'sprintNumber duration startDate endDate sprintGoal' },
      { path: 'project', select: 'name' },
      { path: 'participants.scrumMaster', select: 'name email' },
      { path: 'participants.developmentTeam', select: 'name email' }
    ]);
    
    res.status(201).json({
      success: true,
      message: 'Sprint retrospective created successfully',
      data: retrospective
    });
  } catch (error) {
    console.error('Error creating sprint retrospective:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create sprint retrospective',
      error: error.message
    });
  }
};

// Start sprint retrospective meeting
const startSprintRetrospective = async (req, res) => {
  try {
    const { retrospectiveId } = req.params;
    const { attendees } = req.body;
    
    const retrospective = await SprintRetrospective.findById(retrospectiveId);
    if (!retrospective) {
      return res.status(404).json({
        success: false,
        message: 'Sprint retrospective not found'
      });
    }
    
    if (retrospective.status !== 'scheduled') {
      return res.status(400).json({
        success: false,
        message: 'Sprint retrospective is not in scheduled status'
      });
    }
    
    // Update attendees
    if (attendees && attendees.length > 0) {
      retrospective.participants.attendees = attendees.map(attendee => ({
        ...attendee,
        joinTime: new Date()
      }));
    }
    
    // Start the retrospective
    await retrospective.startRetrospective();
    
    res.status(200).json({
      success: true,
      message: 'Sprint retrospective started successfully',
      data: retrospective
    });
  } catch (error) {
    console.error('Error starting sprint retrospective:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to start sprint retrospective',
      error: error.message
    });
  }
};

// Set the stage (Phase 1)
const setTheStage = async (req, res) => {
  try {
    const { retrospectiveId } = req.params;
    const {
      welcomeMessage,
      retrospectiveGoal,
      groundRules,
      safetyRatings,
      iceBreaker
    } = req.body;
    
    const retrospective = await SprintRetrospective.findById(retrospectiveId);
    if (!retrospective) {
      return res.status(404).json({
        success: false,
        message: 'Sprint retrospective not found'
      });
    }
    
    if (retrospective.status !== 'in-progress') {
      return res.status(400).json({
        success: false,
        message: 'Sprint retrospective is not in progress'
      });
    }
    
    // Update set the stage information
    retrospective.retrospectiveStructure.setTheStage = {
      welcomeMessage,
      retrospectiveGoal,
      groundRules,
      safetyCheck: {
        safetyRatings,
        averageSafetyRating: safetyRatings?.length ? 
          safetyRatings.reduce((sum, rating) => sum + rating.rating, 0) / safetyRatings.length : 3
      },
      iceBreaker
    };
    
    await retrospective.save();
    
    res.status(200).json({
      success: true,
      message: 'Stage set successfully',
      data: retrospective.retrospectiveStructure.setTheStage
    });
  } catch (error) {
    console.error('Error setting the stage:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to set the stage',
      error: error.message
    });
  }
};

// Gather data (Phase 2)
const gatherData = async (req, res) => {
  try {
    const { retrospectiveId } = req.params;
    const {
      sprintMetrics,
      timelineEvents,
      feelingCards
    } = req.body;
    
    const retrospective = await SprintRetrospective.findById(retrospectiveId);
    if (!retrospective) {
      return res.status(404).json({
        success: false,
        message: 'Sprint retrospective not found'
      });
    }
    
    if (retrospective.status !== 'in-progress') {
      return res.status(400).json({
        success: false,
        message: 'Sprint retrospective is not in progress'
      });
    }
    
    // Update gather data information
    if (sprintMetrics) {
      retrospective.retrospectiveStructure.gatherData.sprintMetrics = sprintMetrics;
    }
    
    if (timelineEvents) {
      retrospective.retrospectiveStructure.gatherData.timeline = timelineEvents;
    }
    
    if (feelingCards) {
      retrospective.retrospectiveStructure.gatherData.feelingCards = feelingCards;
    }
    
    await retrospective.save();
    
    res.status(200).json({
      success: true,
      message: 'Data gathered successfully',
      data: retrospective.retrospectiveStructure.gatherData
    });
  } catch (error) {
    console.error('Error gathering data:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to gather data',
      error: error.message
    });
  }
};

// Add insight (Phase 3)
const addInsight = async (req, res) => {
  try {
    const { retrospectiveId } = req.params;
    const { phase, insight } = req.body;
    
    const retrospective = await SprintRetrospective.findById(retrospectiveId);
    if (!retrospective) {
      return res.status(404).json({
        success: false,
        message: 'Sprint retrospective not found'
      });
    }
    
    if (retrospective.status !== 'in-progress') {
      return res.status(400).json({
        success: false,
        message: 'Sprint retrospective is not in progress'
      });
    }
    
    // Generate unique insight ID
    const insightId = `insight_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const insightData = {
      insightId,
      ...insight,
      submittedBy: req.user.id,
      votes: []
    };
    
    await retrospective.addInsight(phase, insightData);
    
    res.status(200).json({
      success: true,
      message: 'Insight added successfully',
      data: insightData
    });
  } catch (error) {
    console.error('Error adding insight:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add insight',
      error: error.message
    });
  }
};

// Vote on insight
const voteOnInsight = async (req, res) => {
  try {
    const { retrospectiveId, insightId } = req.params;
    const { phase, voteType = 'dot-vote' } = req.body;
    
    const retrospective = await SprintRetrospective.findById(retrospectiveId);
    if (!retrospective) {
      return res.status(404).json({
        success: false,
        message: 'Sprint retrospective not found'
      });
    }
    
    // Find the insight in the specified phase
    const insights = retrospective.retrospectiveStructure.generateInsights[phase];
    const insight = insights?.find(i => i.insightId === insightId);
    
    if (!insight) {
      return res.status(404).json({
        success: false,
        message: 'Insight not found'
      });
    }
    
    // Check if user already voted
    const existingVote = insight.votes.find(v => v.teamMemberId.toString() === req.user.id);
    if (existingVote) {
      return res.status(400).json({
        success: false,
        message: 'User has already voted on this insight'
      });
    }
    
    // Add vote
    insight.votes.push({
      teamMemberId: req.user.id,
      voteType
    });
    
    await retrospective.save();
    
    res.status(200).json({
      success: true,
      message: 'Vote added successfully',
      data: insight.votes
    });
  } catch (error) {
    console.error('Error voting on insight:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to vote on insight',
      error: error.message
    });
  }
};

// Add improvement action (Phase 4)
const addImprovementAction = async (req, res) => {
  try {
    const { retrospectiveId } = req.params;
    const actionData = req.body;
    
    const retrospective = await SprintRetrospective.findById(retrospectiveId);
    if (!retrospective) {
      return res.status(404).json({
        success: false,
        message: 'Sprint retrospective not found'
      });
    }
    
    if (retrospective.status !== 'in-progress') {
      return res.status(400).json({
        success: false,
        message: 'Sprint retrospective is not in progress'
      });
    }
    
    // Generate unique action ID
    const actionId = `action_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const improvementAction = {
      actionId,
      ...actionData,
      votes: []
    };
    
    await retrospective.addImprovementAction(improvementAction);
    
    res.status(200).json({
      success: true,
      message: 'Improvement action added successfully',
      data: improvementAction
    });
  } catch (error) {
    console.error('Error adding improvement action:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add improvement action',
      error: error.message
    });
  }
};

// Vote on improvement action
const voteOnImprovementAction = async (req, res) => {
  try {
    const { retrospectiveId, actionId } = req.params;
    const { voteCount = 1 } = req.body;
    
    const retrospective = await SprintRetrospective.findById(retrospectiveId);
    if (!retrospective) {
      return res.status(404).json({
        success: false,
        message: 'Sprint retrospective not found'
      });
    }
    
    // Find the improvement action
    const action = retrospective.retrospectiveStructure.decideWhatToDo.improvementActions
      .find(a => a.actionId === actionId);
    
    if (!action) {
      return res.status(404).json({
        success: false,
        message: 'Improvement action not found'
      });
    }
    
    // Check if user already voted
    const existingVote = action.votes.find(v => v.teamMemberId.toString() === req.user.id);
    if (existingVote) {
      existingVote.voteCount = voteCount;
    } else {
      action.votes.push({
        teamMemberId: req.user.id,
        voteCount
      });
    }
    
    await retrospective.save();
    
    res.status(200).json({
      success: true,
      message: 'Vote updated successfully',
      data: action.votes
    });
  } catch (error) {
    console.error('Error voting on improvement action:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to vote on improvement action',
      error: error.message
    });
  }
};

// Close retrospective (Phase 5)
const closeRetrospective = async (req, res) => {
  try {
    const { retrospectiveId } = req.params;
    const {
      summaryOfActions,
      teamSentimentRatings,
      retrospectiveRatings,
      appreciations,
      nextSteps
    } = req.body;
    
    const retrospective = await SprintRetrospective.findById(retrospectiveId);
    if (!retrospective) {
      return res.status(404).json({
        success: false,
        message: 'Sprint retrospective not found'
      });
    }
    
    if (retrospective.status !== 'in-progress') {
      return res.status(400).json({
        success: false,
        message: 'Sprint retrospective is not in progress'
      });
    }
    
    // Update close retrospective information
    retrospective.retrospectiveStructure.closeRetrospective = {
      summaryOfActions,
      teamSentiment: {
        sentimentRatings: teamSentimentRatings,
        averageRating: teamSentimentRatings?.length ?
          teamSentimentRatings.reduce((sum, rating) => sum + rating.rating, 0) / teamSentimentRatings.length : 5
      },
      retrospectiveRating: {
        ratings: retrospectiveRatings,
        averageRating: retrospectiveRatings?.length ?
          retrospectiveRatings.reduce((sum, rating) => sum + rating.rating, 0) / retrospectiveRatings.length : 3
      },
      appreciations,
      nextSteps
    };
    
    // Mark continuous improvement focus as achieved
    retrospective.scrumCompliance.continuousImprovementFocus = true;
    
    await retrospective.save();
    
    res.status(200).json({
      success: true,
      message: 'Retrospective closing phase completed',
      data: retrospective.retrospectiveStructure.closeRetrospective
    });
  } catch (error) {
    console.error('Error closing retrospective:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to close retrospective',
      error: error.message
    });
  }
};

// End sprint retrospective meeting
const endSprintRetrospective = async (req, res) => {
  try {
    const { retrospectiveId } = req.params;
    const {
      facilitation,
      effectiveness,
      overtimeReason
    } = req.body;
    
    const retrospective = await SprintRetrospective.findById(retrospectiveId);
    if (!retrospective) {
      return res.status(404).json({
        success: false,
        message: 'Sprint retrospective not found'
      });
    }
    
    if (retrospective.status !== 'in-progress') {
      return res.status(400).json({
        success: false,
        message: 'Sprint retrospective is not in progress'
      });
    }
    
    // Update facilitation quality
    if (facilitation) {
      retrospective.facilitation = {
        ...retrospective.facilitation,
        ...facilitation
      };
    }
    
    // Update effectiveness metrics
    if (effectiveness) {
      retrospective.effectiveness = {
        ...retrospective.effectiveness,
        ...effectiveness
      };
    }
    
    // Record overtime reason if applicable
    if (overtimeReason) {
      retrospective.timeboxing.overtimeReason = overtimeReason;
    }
    
    // End the retrospective
    await retrospective.endRetrospective();
    
    res.status(200).json({
      success: true,
      message: 'Sprint retrospective completed successfully',
      data: retrospective
    });
  } catch (error) {
    console.error('Error ending sprint retrospective:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to end sprint retrospective',
      error: error.message
    });
  }
};

// Record timer intervention
const recordTimerIntervention = async (req, res) => {
  try {
    const { retrospectiveId } = req.params;
    const { type, action, facilitatorNotes } = req.body;
    
    const retrospective = await SprintRetrospective.findById(retrospectiveId);
    if (!retrospective) {
      return res.status(404).json({
        success: false,
        message: 'Sprint retrospective not found'
      });
    }
    
    await retrospective.addTimerIntervention(type, action, facilitatorNotes);
    
    res.status(200).json({
      success: true,
      message: 'Timer intervention recorded successfully',
      data: retrospective.timeboxing.timerInterventions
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

// Get sprint retrospective metrics
const getSprintRetrospectiveMetrics = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { sprintId } = req.query;
    
    const metrics = await SprintRetrospective.getRetrospectiveMetrics(projectId, sprintId);
    
    // Get additional metrics
    const totalRetrospectives = await SprintRetrospective.countDocuments({ project: projectId });
    const completedRetrospectives = await SprintRetrospective.countDocuments({ 
      project: projectId, 
      status: 'completed' 
    });
    
    // Get improvement trends
    const improvementTrends = await SprintRetrospective.aggregate([
      { $match: { project: projectId, status: 'completed' } },
      { $unwind: '$retrospectiveStructure.decideWhatToDo.improvementActions' },
      {
        $group: {
          _id: '$retrospectiveStructure.decideWhatToDo.improvementActions.category',
          count: { $sum: 1 },
          avgPriority: { $avg: { $cond: [
            { $eq: ['$retrospectiveStructure.decideWhatToDo.improvementActions.priority', 'urgent'] }, 4,
            { $cond: [
              { $eq: ['$retrospectiveStructure.decideWhatToDo.improvementActions.priority', 'high'] }, 3,
              { $cond: [{ $eq: ['$retrospectiveStructure.decideWhatToDo.improvementActions.priority', 'medium'] }, 2, 1] }
            ]}
          ]}}
        }
      }
    ]);
    
    // Get team sentiment trends
    const sentimentTrends = await SprintRetrospective.find(
      { project: projectId, status: 'completed' },
      { 
        'meetingSchedule.scheduledDate': 1,
        'retrospectiveStructure.closeRetrospective.teamSentiment.averageRating': 1,
        'retrospectiveStructure.closeRetrospective.retrospectiveRating.averageRating': 1
      }
    ).sort({ 'meetingSchedule.scheduledDate': -1 }).limit(10);
    
    res.status(200).json({
      success: true,
      data: {
        overallMetrics: metrics[0] || {
          avgActionItems: 0,
          avgTeamSentiment: 0,
          avgRetrospectiveRating: 0,
          timeboxComplianceRate: 0,
          totalRetrospectives: 0,
          avgComplianceScore: 0
        },
        retrospectiveStats: {
          totalRetrospectives,
          completedRetrospectives,
          completionRate: totalRetrospectives > 0 ? ((completedRetrospectives / totalRetrospectives) * 100).toFixed(1) : 0
        },
        improvementTrends,
        sentimentTrends
      }
    });
  } catch (error) {
    console.error('Error fetching sprint retrospective metrics:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch sprint retrospective metrics',
      error: error.message
    });
  }
};

// Get timer status for active retrospective
const getTimerStatus = async (req, res) => {
  try {
    const { retrospectiveId } = req.params;
    
    const retrospective = await SprintRetrospective.findById(retrospectiveId);
    if (!retrospective) {
      return res.status(404).json({
        success: false,
        message: 'Sprint retrospective not found'
      });
    }
    
    if (retrospective.status !== 'in-progress') {
      return res.status(400).json({
        success: false,
        message: 'Sprint retrospective is not in progress'
      });
    }
    
    const now = new Date();
    const startTime = retrospective.timeboxing.actualStartTime;
    const currentDuration = startTime ? Math.floor((now - startTime) / (1000 * 60)) : 0; // minutes
    const targetDuration = retrospective.timeboxing.targetDuration;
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
        segmentTimings: retrospective.timeboxing.segmentTimings,
        timerInterventions: retrospective.timeboxing.timerInterventions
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

// Update improvement action status
const updateImprovementActionStatus = async (req, res) => {
  try {
    const { retrospectiveId, actionId } = req.params;
    const { status, completionPercentage, blockers, outcomes } = req.body;
    
    const retrospective = await SprintRetrospective.findById(retrospectiveId);
    if (!retrospective) {
      return res.status(404).json({
        success: false,
        message: 'Sprint retrospective not found'
      });
    }
    
    const action = retrospective.retrospectiveStructure.decideWhatToDo.improvementActions
      .find(a => a.actionId === actionId);
    
    if (!action) {
      return res.status(404).json({
        success: false,
        message: 'Improvement action not found'
      });
    }
    
    action.status = status;
    if (completionPercentage !== undefined) action.completionPercentage = completionPercentage;
    if (blockers) action.blockers = blockers;
    if (outcomes) action.outcomes = outcomes;
    
    await retrospective.save();
    
    res.status(200).json({
      success: true,
      message: 'Improvement action updated successfully',
      data: action
    });
  } catch (error) {
    console.error('Error updating improvement action:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update improvement action',
      error: error.message
    });
  }
};

module.exports = {
  getSprintRetrospectives,
  getUpcomingRetrospectives,
  getSprintRetrospectiveById,
  createSprintRetrospective,
  startSprintRetrospective,
  setTheStage,
  gatherData,
  addInsight,
  voteOnInsight,
  addImprovementAction,
  voteOnImprovementAction,
  closeRetrospective,
  endSprintRetrospective,
  recordTimerIntervention,
  getSprintRetrospectiveMetrics,
  getTimerStatus,
  updateImprovementActionStatus
};