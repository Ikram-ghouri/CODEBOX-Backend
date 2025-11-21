const SprintCommitment = require('../models/sprintCommitment');
const Sprint = require('../models/sprint');
const ProductBacklog = require('../models/productBacklog');
const User = require('../models/user');
const Project = require('../models/project');

// SCRUM Sprint Commitment Validation Controller
// Implements team-based commitment process where Development Team decides work commitment

// Get sprint commitments for a project
const getSprintCommitmentsForProject = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { status, sprintId, limit = 10, page = 1 } = req.query;

    let query = { project: projectId };
    if (status) query.status = status;
    if (sprintId) query.sprint = sprintId;

    const commitments = await SprintCommitment.find(query)
      .populate('sprint', 'sprintNumber startDate endDate status')
      .populate('project', 'name')
      .populate('createdBy', 'name email role')
      .populate('facilitator', 'name email role')
      .populate('productOwner', 'name email role')
      .populate('developmentTeam.members.userId', 'name email role specializations')
      .populate('candidateItems.backlogItemId', 'title priority estimatedStoryPoints')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await SprintCommitment.countDocuments(query);

    res.json({
      success: true,
      data: {
        commitments,
        pagination: {
          current: page,
          total: Math.ceil(total / limit),
          count: commitments.length,
          totalRecords: total
        }
      }
    });
  } catch (error) {
    console.error('Error fetching sprint commitments:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch sprint commitments',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// Create new sprint commitment
const createSprintCommitment = async (req, res) => {
  try {
    const {
      sprintId,
      projectId,
      developmentTeam,
      candidateItems,
      sprintGoal
    } = req.body;

    // Validate sprint exists and is in planning phase
    const sprint = await Sprint.findById(sprintId);
    if (!sprint) {
      return res.status(404).json({
        success: false,
        message: 'Sprint not found'
      });
    }

    if (sprint.status !== 'planning') {
      return res.status(400).json({
        success: false,
        message: 'Sprint commitment can only be created during planning phase'
      });
    }

    // Check if commitment already exists for this sprint
    const existingCommitment = await SprintCommitment.findOne({
      sprint: sprintId,
      project: projectId
    });

    if (existingCommitment) {
      return res.status(400).json({
        success: false,
        message: 'Sprint commitment already exists for this sprint'
      });
    }

    // Calculate team capacity
    const sprintDurationWeeks = Math.ceil(
      (new Date(sprint.endDate) - new Date(sprint.startDate)) / (1000 * 60 * 60 * 24 * 7)
    );
    
    const totalCapacity = SprintCommitment.calculateTeamCapacity(
      developmentTeam.members,
      sprintDurationWeeks
    );

    // Get team velocity history
    const velocityHistory = await SprintCommitment.getTeamVelocityHistory(
      developmentTeam.members,
      projectId,
      6
    );

    // Generate velocity forecast
    const historicalVelocities = velocityHistory.map(h => h.actualVelocity).filter(v => v > 0);
    const forecastedVelocity = SprintCommitment.generateVelocityForecast(historicalVelocities);

    // Determine velocity trend
    let velocityTrend = 'insufficient-data';
    if (historicalVelocities.length >= 3) {
      const recent = historicalVelocities.slice(0, 3);
      const older = historicalVelocities.slice(3, 6);
      if (older.length > 0) {
        const recentAvg = recent.reduce((sum, v) => sum + v, 0) / recent.length;
        const olderAvg = older.reduce((sum, v) => sum + v, 0) / older.length;
        if (recentAvg > olderAvg * 1.1) velocityTrend = 'increasing';
        else if (recentAvg < olderAvg * 0.9) velocityTrend = 'decreasing';
        else velocityTrend = 'stable';
      }
    }

    const commitmentData = {
      sprint: sprintId,
      project: projectId,
      developmentTeam: {
        members: developmentTeam.members,
        totalCapacity: {
          ...totalCapacity,
          commitmentPercentage: developmentTeam.commitmentPercentage || 80
        }
      },
      velocityAnalysis: {
        historicalVelocity: {
          lastThreeSprints: historicalVelocities.slice(0, 3),
          averageVelocity: historicalVelocities.length > 0 
            ? Math.round(historicalVelocities.reduce((sum, v) => sum + v, 0) / historicalVelocities.length)
            : 0,
          velocityTrend,
          confidenceLevel: historicalVelocities.length >= 3 ? 'high' : 
                          historicalVelocities.length >= 1 ? 'medium' : 'low'
        },
        forecastedVelocity,
        velocityFactors: []
      },
      candidateItems: candidateItems || [],
      commitmentProcess: {
        planningMeetings: [],
        teamVoting: {
          votingRounds: [],
          finalVote: {
            totalVotes: 0,
            commitVotes: 0,
            concernVotes: 0,
            consensusAchieved: false
          }
        },
        riskAssessment: {
          identifiedRisks: [],
          overallRiskLevel: 'medium',
          riskMitigationActions: []
        }
      },
      finalCommitment: {
        committedItems: [],
        totalCommittedStoryPoints: 0,
        totalEstimatedHours: 0,
        capacityUtilization: {
          plannedUtilization: 0,
          buffer: 10,
          contingencyTime: totalCapacity.availableHours * 0.1
        },
        sprintGoal: sprintGoal || {
          primary: '',
          success_criteria: [],
          businessValue: '',
          stakeholderValue: ''
        },
        assumptions: [],
        constraints: [],
        dependencies: []
      },
      commitmentTracking: {
        dailyProgress: [],
        midSprintReview: {
          conducted: false,
          onTrackToMeetCommitment: false,
          teamConfidence: 'somewhat-confident',
          escalationNeeded: false
        },
        commitmentAdjustments: []
      },
      validation: {
        capacityValidation: {
          validated: false,
          capacityChecks: [],
          warnings: [],
          recommendations: []
        },
        dependencyValidation: {
          validated: false,
          externalDependencies: [],
          internalDependencies: []
        },
        skillsValidation: {
          validated: false,
          requiredSkills: [],
          trainingNeeds: []
        }
      },
      createdBy: req.user.id,
      facilitator: req.user.id, // Usually Scrum Master
      productOwner: developmentTeam.productOwner || req.user.id,
      timestamps: {
        planningStarted: new Date()
      },
      status: 'planning'
    };

    const commitment = new SprintCommitment(commitmentData);
    await commitment.save();

    const populatedCommitment = await SprintCommitment.findById(commitment._id)
      .populate('sprint', 'sprintNumber startDate endDate')
      .populate('project', 'name')
      .populate('developmentTeam.members.userId', 'name email role');

    res.status(201).json({
      success: true,
      message: 'Sprint commitment created successfully',
      data: populatedCommitment
    });
  } catch (error) {
    console.error('Error creating sprint commitment:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create sprint commitment',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// Add candidate items to commitment
const addCandidateItems = async (req, res) => {
  try {
    const { commitmentId } = req.params;
    const { candidateItems } = req.body;

    const commitment = await SprintCommitment.findById(commitmentId);
    if (!commitment) {
      return res.status(404).json({
        success: false,
        message: 'Sprint commitment not found'
      });
    }

    if (commitment.status !== 'planning' && commitment.status !== 'draft') {
      return res.status(400).json({
        success: false,
        message: 'Cannot add candidate items after planning phase'
      });
    }

    // Validate candidate items exist in backlog
    const backlogItems = await ProductBacklog.find({
      _id: { $in: candidateItems.map(item => item.backlogItemId) },
      project: commitment.project
    });

    if (backlogItems.length !== candidateItems.length) {
      return res.status(400).json({
        success: false,
        message: 'Some candidate items not found in project backlog'
      });
    }

    // Add candidate items with team assessment
    const enrichedCandidateItems = candidateItems.map(item => ({
      ...item,
      teamAssessment: {
        understandingLevel: item.teamAssessment?.understandingLevel || 'partially-understood',
        readinessForDevelopment: item.teamAssessment?.readinessForDevelopment || 'needs-clarification',
        riskFactors: item.teamAssessment?.riskFactors || [],
        requiredExpertise: item.teamAssessment?.requiredExpertise || []
      }
    }));

    commitment.candidateItems = enrichedCandidateItems;
    await commitment.save();

    const updatedCommitment = await SprintCommitment.findById(commitmentId)
      .populate('candidateItems.backlogItemId', 'title description priority estimatedStoryPoints');

    res.json({
      success: true,
      message: 'Candidate items added successfully',
      data: updatedCommitment
    });
  } catch (error) {
    console.error('Error adding candidate items:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add candidate items',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// Record team voting on commitment
const recordTeamVoting = async (req, res) => {
  try {
    const { commitmentId } = req.params;
    const { proposedCommitment, votes, roundNumber } = req.body;

    const commitment = await SprintCommitment.findById(commitmentId);
    if (!commitment) {
      return res.status(404).json({
        success: false,
        message: 'Sprint commitment not found'
      });
    }

    if (commitment.status !== 'planning' && commitment.status !== 'under-review') {
      return res.status(400).json({
        success: false,
        message: 'Voting can only occur during planning or review phase'
      });
    }

    // Validate all team members have voted
    const teamMemberIds = commitment.developmentTeam.members.map(m => m.userId.toString());
    const voterIds = votes.map(v => v.memberId.toString());
    
    const missingVoters = teamMemberIds.filter(id => !voterIds.includes(id));
    if (missingVoters.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'All team members must vote',
        data: { missingVoters }
      });
    }

    // Calculate voting outcome
    const commitVotes = votes.filter(v => v.vote === 'commit').length;
    const stretchVotes = votes.filter(v => v.vote === 'stretch-goal').length;
    const ambitiousVotes = votes.filter(v => v.vote === 'too-ambitious').length;
    const discussionVotes = votes.filter(v => v.vote === 'needs-discussion').length;

    let outcome = 'needs-revision';
    if (commitVotes >= teamMemberIds.length * 0.8) {
      outcome = 'accepted';
    } else if (commitVotes + stretchVotes >= teamMemberIds.length * 0.7) {
      outcome = 'modified';
    } else if (discussionVotes > teamMemberIds.length * 0.3) {
      outcome = 'needs-revision';
    } else {
      outcome = 'rejected';
    }

    const votingRound = {
      roundNumber: roundNumber || commitment.commitmentProcess.teamVoting.votingRounds.length + 1,
      proposedCommitment,
      votes: votes.map(vote => ({
        ...vote,
        timestamp: new Date()
      })),
      outcome
    };

    commitment.commitmentProcess.teamVoting.votingRounds.push(votingRound);

    // If accepted, record final vote
    if (outcome === 'accepted') {
      commitment.commitmentProcess.teamVoting.finalVote = {
        totalVotes: votes.length,
        commitVotes: commitVotes + stretchVotes,
        concernVotes: ambitiousVotes + discussionVotes,
        consensusAchieved: true,
        decisionTimestamp: new Date()
      };
      commitment.status = 'under-review';
    }

    await commitment.save();

    res.json({
      success: true,
      message: 'Team voting recorded successfully',
      data: {
        outcome,
        votingRound,
        consensusAchieved: outcome === 'accepted'
      }
    });
  } catch (error) {
    console.error('Error recording team voting:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to record team voting',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// Finalize sprint commitment
const finalizeCommitment = async (req, res) => {
  try {
    const { commitmentId } = req.params;
    const {
      committedItems,
      sprintGoal,
      assumptions,
      constraints,
      dependencies
    } = req.body;

    const commitment = await SprintCommitment.findById(commitmentId);
    if (!commitment) {
      return res.status(404).json({
        success: false,
        message: 'Sprint commitment not found'
      });
    }

    if (commitment.status !== 'under-review') {
      return res.status(400).json({
        success: false,
        message: 'Commitment must be under review to finalize'
      });
    }

    // Validate commitment items exist in candidate items
    const candidateItemIds = commitment.candidateItems.map(item => item.backlogItemId.toString());
    const committedItemIds = committedItems.map(item => item.backlogItemId.toString());
    
    const invalidItems = committedItemIds.filter(id => !candidateItemIds.includes(id));
    if (invalidItems.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Some committed items are not in candidate items list'
      });
    }

    // Calculate totals
    const totalStoryPoints = committedItems.reduce((sum, item) => sum + item.storyPoints, 0);
    const totalHours = committedItems.reduce((sum, item) => sum + item.estimatedHours, 0);

    // Calculate capacity utilization
    const availableHours = commitment.developmentTeam.totalCapacity.availableHours;
    const plannedUtilization = availableHours > 0 ? (totalHours / availableHours) * 100 : 0;

    // Update final commitment
    commitment.finalCommitment = {
      committedItems,
      totalCommittedStoryPoints: totalStoryPoints,
      totalEstimatedHours: totalHours,
      capacityUtilization: {
        plannedUtilization,
        buffer: 10,
        contingencyTime: availableHours * 0.1
      },
      sprintGoal: {
        primary: sprintGoal.primary,
        success_criteria: sprintGoal.success_criteria || [],
        businessValue: sprintGoal.businessValue || '',
        stakeholderValue: sprintGoal.stakeholderValue || ''
      },
      assumptions: assumptions || [],
      constraints: constraints || [],
      dependencies: dependencies || []
    };

    commitment.timestamps.commitmentFinalized = new Date();
    commitment.status = 'committed';

    // Validate feasibility
    const feasibilityCheck = commitment.validateCommitmentFeasibility();
    if (!feasibilityCheck.feasible) {
      return res.status(400).json({
        success: false,
        message: 'Commitment validation failed',
        data: feasibilityCheck
      });
    }

    await commitment.save();

    const finalizedCommitment = await SprintCommitment.findById(commitmentId)
      .populate('finalCommitment.committedItems.backlogItemId', 'title description priority')
      .populate('developmentTeam.members.userId', 'name email role');

    res.json({
      success: true,
      message: 'Sprint commitment finalized successfully',
      data: {
        commitment: finalizedCommitment,
        feasibilityCheck
      }
    });
  } catch (error) {
    console.error('Error finalizing commitment:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to finalize commitment',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// Update daily progress
const updateDailyProgress = async (req, res) => {
  try {
    const { commitmentId } = req.params;
    const { completedStoryPoints, impediments, newRisks, adjustments } = req.body;

    const commitment = await SprintCommitment.findById(commitmentId);
    if (!commitment) {
      return res.status(404).json({
        success: false,
        message: 'Sprint commitment not found'
      });
    }

    if (commitment.status !== 'in-progress') {
      return res.status(400).json({
        success: false,
        message: 'Can only update progress for commitments in progress'
      });
    }

    await commitment.updateProgress(
      completedStoryPoints,
      impediments || [],
      newRisks || []
    );

    // Add adjustments if provided
    if (adjustments && adjustments.length > 0) {
      const progressEntry = commitment.commitmentTracking.dailyProgress[
        commitment.commitmentTracking.dailyProgress.length - 1
      ];
      progressEntry.adjustments = adjustments;
      await commitment.save();
    }

    const updatedCommitment = await SprintCommitment.findById(commitmentId)
      .populate('finalCommitment.committedItems.backlogItemId', 'title status');

    res.json({
      success: true,
      message: 'Daily progress updated successfully',
      data: {
        commitment: updatedCommitment,
        commitmentHealth: updatedCommitment.commitmentHealth,
        latestProgress: updatedCommitment.commitmentTracking.dailyProgress[
          updatedCommitment.commitmentTracking.dailyProgress.length - 1
        ]
      }
    });
  } catch (error) {
    console.error('Error updating daily progress:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update daily progress',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// Conduct mid-sprint review
const conductMidSprintReview = async (req, res) => {
  try {
    const { commitmentId } = req.params;
    const {
      onTrackToMeetCommitment,
      currentVelocity,
      projectedCompletion,
      necessaryAdjustments,
      teamConfidence,
      escalationNeeded,
      escalationReasons
    } = req.body;

    const commitment = await SprintCommitment.findById(commitmentId);
    if (!commitment) {
      return res.status(404).json({
        success: false,
        message: 'Sprint commitment not found'
      });
    }

    if (commitment.status !== 'in-progress') {
      return res.status(400).json({
        success: false,
        message: 'Mid-sprint review can only be conducted for commitments in progress'
      });
    }

    commitment.commitmentTracking.midSprintReview = {
      conducted: true,
      conductedDate: new Date(),
      onTrackToMeetCommitment,
      currentVelocity,
      projectedCompletion,
      necessaryAdjustments: necessaryAdjustments || [],
      teamConfidence,
      escalationNeeded: escalationNeeded || false,
      escalationReasons: escalationReasons || []
    };

    await commitment.save();

    res.json({
      success: true,
      message: 'Mid-sprint review completed successfully',
      data: {
        midSprintReview: commitment.commitmentTracking.midSprintReview,
        commitmentHealth: commitment.commitmentHealth
      }
    });
  } catch (error) {
    console.error('Error conducting mid-sprint review:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to conduct mid-sprint review',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// Adjust sprint commitment
const adjustSprintCommitment = async (req, res) => {
  try {
    const { commitmentId } = req.params;
    const adjustmentData = req.body;

    const commitment = await SprintCommitment.findById(commitmentId);
    if (!commitment) {
      return res.status(404).json({
        success: false,
        message: 'Sprint commitment not found'
      });
    }

    if (commitment.status !== 'in-progress') {
      return res.status(400).json({
        success: false,
        message: 'Can only adjust commitments in progress'
      });
    }

    // Validate team consensus for adjustment
    if (!adjustmentData.teamConsensus) {
      return res.status(400).json({
        success: false,
        message: 'Team consensus required for commitment adjustments'
      });
    }

    // For scope changes, require Product Owner approval
    if (['scope-reduction', 'scope-addition'].includes(adjustmentData.adjustmentType) && 
        !adjustmentData.productOwnerApproval) {
      return res.status(400).json({
        success: false,
        message: 'Product Owner approval required for scope adjustments'
      });
    }

    adjustmentData.changedBy = req.user.id;
    await commitment.adjustCommitment(adjustmentData);

    const updatedCommitment = await SprintCommitment.findById(commitmentId)
      .populate('commitmentTracking.commitmentAdjustments.itemsAffected', 'title');

    res.json({
      success: true,
      message: 'Sprint commitment adjusted successfully',
      data: {
        commitment: updatedCommitment,
        latestAdjustment: updatedCommitment.commitmentTracking.commitmentAdjustments[
          updatedCommitment.commitmentTracking.commitmentAdjustments.length - 1
        ]
      }
    });
  } catch (error) {
    console.error('Error adjusting sprint commitment:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to adjust sprint commitment',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// Get commitment analytics
const getCommitmentAnalytics = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { timeframe = '6months' } = req.query;

    let dateFilter = new Date();
    switch (timeframe) {
      case '3months':
        dateFilter.setMonth(dateFilter.getMonth() - 3);
        break;
      case '6months':
        dateFilter.setMonth(dateFilter.getMonth() - 6);
        break;
      case '1year':
        dateFilter.setFullYear(dateFilter.getFullYear() - 1);
        break;
      default:
        dateFilter.setMonth(dateFilter.getMonth() - 6);
    }

    const commitments = await SprintCommitment.find({
      project: projectId,
      status: 'completed',
      createdAt: { $gte: dateFilter }
    }).populate('sprint', 'sprintNumber startDate endDate');

    // Calculate analytics
    const analytics = {
      totalCommitments: commitments.length,
      averageVelocity: 0,
      velocityTrend: 'stable',
      commitmentAccuracy: 0,
      teamConsensusAverage: 0,
      commonRisks: [],
      improvementAreas: [],
      velocityHistory: []
    };

    if (commitments.length > 0) {
      // Average velocity
      const velocities = commitments
        .map(c => c.retrospectiveData?.commitmentRetrospective?.actualVelocity)
        .filter(v => v > 0);
      
      analytics.averageVelocity = velocities.length > 0 
        ? Math.round(velocities.reduce((sum, v) => sum + v, 0) / velocities.length)
        : 0;

      // Velocity trend
      if (velocities.length >= 4) {
        const firstHalf = velocities.slice(-Math.ceil(velocities.length / 2));
        const secondHalf = velocities.slice(0, Math.floor(velocities.length / 2));
        const firstAvg = firstHalf.reduce((sum, v) => sum + v, 0) / firstHalf.length;
        const secondAvg = secondHalf.reduce((sum, v) => sum + v, 0) / secondHalf.length;
        
        if (firstAvg > secondAvg * 1.1) analytics.velocityTrend = 'increasing';
        else if (firstAvg < secondAvg * 0.9) analytics.velocityTrend = 'decreasing';
      }

      // Commitment accuracy
      const accuracyScores = commitments
        .map(c => c.velocityAccuracy)
        .filter(a => a !== null);
      
      analytics.commitmentAccuracy = accuracyScores.length > 0
        ? Math.round(accuracyScores.reduce((sum, a) => sum + a, 0) / accuracyScores.length)
        : 0;

      // Team consensus average
      const consensusScores = commitments.map(c => c.teamConsensusScore);
      analytics.teamConsensusAverage = consensusScores.length > 0
        ? Math.round(consensusScores.reduce((sum, s) => sum + s, 0) / consensusScores.length)
        : 0;

      // Velocity history
      analytics.velocityHistory = commitments.map(c => ({
        sprintNumber: c.sprint.sprintNumber,
        actualVelocity: c.retrospectiveData?.commitmentRetrospective?.actualVelocity || 0,
        plannedVelocity: c.velocityAnalysis?.forecastedVelocity?.recommended || 0,
        date: c.sprint.endDate
      })).reverse();

      // Common risks
      const allRisks = commitments.flatMap(c => 
        c.commitmentProcess?.riskAssessment?.identifiedRisks || []
      );
      
      const riskCounts = {};
      allRisks.forEach(risk => {
        const key = `${risk.category}-${risk.description.toLowerCase()}`;
        riskCounts[key] = (riskCounts[key] || 0) + 1;
      });
      
      analytics.commonRisks = Object.entries(riskCounts)
        .sort(([,a], [,b]) => b - a)
        .slice(0, 5)
        .map(([key, count]) => {
          const [category] = key.split('-');
          return { category, count };
        });

      // Improvement areas
      const improvementActions = commitments.flatMap(c =>
        c.retrospectiveData?.commitmentRetrospective?.improvementActions || []
      );
      
      const actionCounts = {};
      improvementActions.forEach(action => {
        actionCounts[action.category] = (actionCounts[action.category] || 0) + 1;
      });
      
      analytics.improvementAreas = Object.entries(actionCounts)
        .sort(([,a], [,b]) => b - a)
        .slice(0, 5)
        .map(([category, count]) => ({ category, count }));
    }

    res.json({
      success: true,
      data: analytics
    });
  } catch (error) {
    console.error('Error getting commitment analytics:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get commitment analytics',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// Complete sprint commitment retrospective
const completeCommitmentRetrospective = async (req, res) => {
  try {
    const { commitmentId } = req.params;
    const retrospectiveData = req.body;

    const commitment = await SprintCommitment.findById(commitmentId);
    if (!commitment) {
      return res.status(404).json({
        success: false,
        message: 'Sprint commitment not found'
      });
    }

    if (commitment.status !== 'completed') {
      return res.status(400).json({
        success: false,
        message: 'Retrospective can only be completed for finished commitments'
      });
    }

    commitment.retrospectiveData = {
      commitmentRetrospective: {
        ...retrospectiveData,
        estimationAccuracy: {
          ...retrospectiveData.estimationAccuracy,
          overallAccuracy: calculateEstimationAccuracy(retrospectiveData.estimationAccuracy)
        }
      }
    };

    commitment.timestamps.retrospectiveCompleted = new Date();
    commitment.status = 'retrospective-done';

    await commitment.save();

    res.json({
      success: true,
      message: 'Commitment retrospective completed successfully',
      data: {
        retrospective: commitment.retrospectiveData.commitmentRetrospective,
        velocityAccuracy: commitment.velocityAccuracy
      }
    });
  } catch (error) {
    console.error('Error completing commitment retrospective:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to complete commitment retrospective',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// Helper function to calculate estimation accuracy
function calculateEstimationAccuracy(estimationData) {
  const total = estimationData.overestimated.length + 
                estimationData.underestimated.length + 
                estimationData.accurateEstimates.length;
  
  if (total === 0) return 'poor';
  
  const accuracyPercentage = (estimationData.accurateEstimates.length / total) * 100;
  
  if (accuracyPercentage >= 80) return 'excellent';
  if (accuracyPercentage >= 70) return 'good';
  if (accuracyPercentage >= 50) return 'fair';
  return 'poor';
}

module.exports = {
  getSprintCommitmentsForProject,
  createSprintCommitment,
  addCandidateItems,
  recordTeamVoting,
  finalizeCommitment,
  updateDailyProgress,
  conductMidSprintReview,
  adjustSprintCommitment,
  getCommitmentAnalytics,
  completeCommitmentRetrospective
};