const ScrumMasterFacilitation = require('../models/scrumMasterFacilitation');
const User = require('../models/user');
const Project = require('../models/project');
const Sprint = require('../models/sprint');

/**
 * SCRUM Scrum Master Facilitation Controller
 * Implements comprehensive Scrum Master role-specific features for SCRUM compliance
 * 
 * Features:
 * - Scrum Event Facilitation Management
 * - Impediment Removal and Tracking
 * - Team Coaching and Development
 * - Organizational Change Leadership
 * - Servant Leadership Practices
 * - Performance Metrics and Analytics
 */

// Create Scrum Master Facilitation Profile
exports.createScrumMasterFacilitation = async (req, res) => {
  try {
    const { scrumMaster, project, sprint } = req.body;
    
    // Validate Scrum Master role
    const scrumMasterUser = await User.findById(scrumMaster);
    if (!scrumMasterUser || scrumMasterUser.role !== 'scrum-master') {
      return res.status(400).json({
        success: false,
        message: 'Invalid Scrum Master. User must have scrum-master role.'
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
    
    // Check if facilitation profile already exists
    const existingFacilitation = await ScrumMasterFacilitation.findOne({
      scrumMaster,
      project,
      sprint: sprint || undefined
    });
    
    if (existingFacilitation) {
      return res.status(409).json({
        success: false,
        message: 'Scrum Master facilitation profile already exists for this context'
      });
    }
    
    // Create new facilitation profile with SCRUM-compliant defaults
    const facilitationData = {
      scrumMaster,
      project,
      sprint,
      eventFacilitation: {
        sprintPlanning: {
          facilitationScore: 5,
          timeboxManagement: 5,
          teamEngagement: 5,
          goalAchievement: false,
          facilitationTechniques: [],
          challenges: []
        },
        dailyScrum: {
          facilitationConsistency: 0,
          timeboxCompliance: 0,
          impedimentIdentification: 0,
          teamSynchronization: 5,
          facilitationStyle: 'servant-leader',
          interventions: []
        },
        sprintReview: {
          stakeholderEngagement: 5,
          feedbackQuality: 5,
          timeboxAdherence: false,
          productOwnerSupport: 5,
          facilitationApproach: 'structured-agenda'
        },
        sprintRetrospective: {
          psychologicalSafety: 5,
          participationBalance: 0.5,
          actionItemQuality: 5,
          continuousImprovement: 5,
          facilitationTechniques: []
        }
      },
      impedimentRemoval: {
        activeImpediments: [],
        impedimentMetrics: {
          totalImpediments: 0,
          resolvedImpediments: 0,
          averageResolutionTime: 0,
          impedimentsByCategory: {
            technical: 0,
            organizational: 0,
            externalDependency: 0,
            resource: 0,
            process: 0,
            communication: 0,
            skillGap: 0
          },
          escalationRate: 0,
          preventionSuccess: 0
        }
      },
      teamCoaching: {
        coachingActivities: [],
        teamMaturity: {
          selfOrganization: 1,
          collaboration: 1,
          scrumAdherence: 1,
          continuousImprovement: 1,
          technicalPractices: 1,
          communicationQuality: 1,
          overallMaturity: 1
        },
        individualDevelopment: [],
        conflictResolution: []
      },
      organizationalChange: {
        changeInitiatives: [],
        organizationalMetrics: {
          scrumAdoptionLevel: 0,
          teamAutonomy: 5,
          organizationalSupport: 5,
          changeResistance: 5,
          leadershipAlignment: 5
        }
      },
      servantLeadership: {
        leadershipStyle: {
          empowerment: 5,
          listening: 5,
          empathy: 5,
          healing: 5,
          awareness: 5,
          persuasion: 5,
          conceptualization: 5,
          foresight: 5,
          stewardship: 5,
          commitment: 5
        },
        serviceActivities: [],
        teamSatisfaction: {
          overallSatisfaction: 5,
          supportQuality: 5,
          facilitationEffectiveness: 5,
          coachingValue: 5,
          impedimentRemovalSpeed: 5
        }
      },
      performanceMetrics: {
        facilitationMetrics: {
          eventsPerSprint: 0,
          averageEventRating: 5,
          timeboxComplianceRate: 0
        },
        coachingMetrics: {
          coachingHoursPerSprint: 0,
          teamMaturityImprovement: 0,
          individualGoalsAchieved: 0
        },
        impedimentMetrics: {
          averageResolutionTime: 0,
          resolutionSuccessRate: 0,
          preventionRate: 0
        },
        leadershipMetrics: {
          teamAutonomyGrowth: 0,
          organizationalInfluence: 5,
          changeSuccessRate: 0
        }
      }
    };
    
    const facilitation = new ScrumMasterFacilitation(facilitationData);
    await facilitation.save();
    
    await facilitation.populate([
      { path: 'scrumMaster', select: 'username email role' },
      { path: 'project', select: 'name description' },
      { path: 'sprint', select: 'sprintNumber startDate endDate goal' }
    ]);
    
    res.status(201).json({
      success: true,
      message: 'Scrum Master facilitation profile created successfully',
      data: facilitation
    });
    
  } catch (error) {
    console.error('Create Scrum Master facilitation error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create Scrum Master facilitation profile',
      error: error.message
    });
  }
};

// Get Scrum Master Facilitation Profile
exports.getScrumMasterFacilitation = async (req, res) => {
  try {
    const { id } = req.params;
    
    const facilitation = await ScrumMasterFacilitation.findById(id)
      .populate('scrumMaster', 'username email role')
      .populate('project', 'name description')
      .populate('sprint', 'sprintNumber startDate endDate goal')
      .populate('impedimentRemoval.activeImpediments.identifiedBy', 'username email')
      .populate('impedimentRemoval.activeImpediments.assignedTo', 'username email')
      .populate('teamCoaching.coachingActivities.participants', 'username email role')
      .populate('teamCoaching.individualDevelopment.teamMemberId', 'username email role');
    
    if (!facilitation) {
      return res.status(404).json({
        success: false,
        message: 'Scrum Master facilitation profile not found'
      });
    }
    
    res.json({
      success: true,
      data: facilitation
    });
    
  } catch (error) {
    console.error('Get Scrum Master facilitation error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve Scrum Master facilitation profile',
      error: error.message
    });
  }
};

// Add Impediment
exports.addImpediment = async (req, res) => {
  try {
    const { facilitationId } = req.params;
    const impedimentData = req.body;
    
    const facilitation = await ScrumMasterFacilitation.findById(facilitationId);
    if (!facilitation) {
      return res.status(404).json({
        success: false,
        message: 'Scrum Master facilitation profile not found'
      });
    }
    
    // Validate impediment data
    const requiredFields = ['title', 'description', 'category', 'severity', 'impact', 'identifiedBy'];
    const missingFields = requiredFields.filter(field => !impedimentData[field]);
    
    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Missing required fields: ${missingFields.join(', ')}`
      });
    }
    
    // Validate identifiedBy user exists
    const identifier = await User.findById(impedimentData.identifiedBy);
    if (!identifier) {
      return res.status(400).json({
        success: false,
        message: 'Invalid identifiedBy user'
      });
    }
    
    await facilitation.addImpediment(impedimentData);
    
    await facilitation.populate([
      { path: 'impedimentRemoval.activeImpediments.identifiedBy', select: 'username email' },
      { path: 'impedimentRemoval.activeImpediments.assignedTo', select: 'username email' }
    ]);
    
    res.status(201).json({
      success: true,
      message: 'Impediment added successfully',
      data: facilitation.impedimentRemoval.activeImpediments.slice(-1)[0]
    });
    
  } catch (error) {
    console.error('Add impediment error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add impediment',
      error: error.message
    });
  }
};

// Update Impediment Status
exports.updateImpedimentStatus = async (req, res) => {
  try {
    const { facilitationId, impedimentId } = req.params;
    const { status, resolutionData } = req.body;
    
    if (!status) {
      return res.status(400).json({
        success: false,
        message: 'Status is required'
      });
    }
    
    const validStatuses = ['identified', 'analyzing', 'escalated', 'in-progress', 'resolved', 'closed'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status. Must be one of: ${validStatuses.join(', ')}`
      });
    }
    
    const facilitation = await ScrumMasterFacilitation.findById(facilitationId);
    if (!facilitation) {
      return res.status(404).json({
        success: false,
        message: 'Scrum Master facilitation profile not found'
      });
    }
    
    await facilitation.updateImpedimentStatus(impedimentId, status, resolutionData);
    
    const updatedImpediment = facilitation.impedimentRemoval.activeImpediments
      .find(imp => imp.impedimentId === impedimentId);
    
    res.json({
      success: true,
      message: 'Impediment status updated successfully',
      data: updatedImpediment
    });
    
  } catch (error) {
    console.error('Update impediment status error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update impediment status',
      error: error.message
    });
  }
};

// Add Coaching Activity
exports.addCoachingActivity = async (req, res) => {
  try {
    const { facilitationId } = req.params;
    const activityData = req.body;
    
    const facilitation = await ScrumMasterFacilitation.findById(facilitationId);
    if (!facilitation) {
      return res.status(404).json({
        success: false,
        message: 'Scrum Master facilitation profile not found'
      });
    }
    
    // Validate activity data
    const requiredFields = ['type', 'focus', 'duration'];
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
    
    await facilitation.addCoachingActivity(activityData);
    
    await facilitation.populate('teamCoaching.coachingActivities.participants', 'username email role');
    
    res.status(201).json({
      success: true,
      message: 'Coaching activity added successfully',
      data: facilitation.teamCoaching.coachingActivities.slice(-1)[0]
    });
    
  } catch (error) {
    console.error('Add coaching activity error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add coaching activity',
      error: error.message
    });
  }
};

// Update Team Maturity Assessment
exports.updateTeamMaturity = async (req, res) => {
  try {
    const { facilitationId } = req.params;
    const maturityData = req.body;
    
    const facilitation = await ScrumMasterFacilitation.findById(facilitationId);
    if (!facilitation) {
      return res.status(404).json({
        success: false,
        message: 'Scrum Master facilitation profile not found'
      });
    }
    
    // Validate maturity scores (1-5 scale)
    const maturityFields = [
      'selfOrganization', 'collaboration', 'scrumAdherence', 
      'continuousImprovement', 'technicalPractices', 'communicationQuality'
    ];
    
    for (const field of maturityFields) {
      if (maturityData[field] !== undefined) {
        if (maturityData[field] < 1 || maturityData[field] > 5) {
          return res.status(400).json({
            success: false,
            message: `${field} must be between 1 and 5`
          });
        }
      }
    }
    
    await facilitation.updateTeamMaturity(maturityData);
    
    res.json({
      success: true,
      message: 'Team maturity assessment updated successfully',
      data: facilitation.teamCoaching.teamMaturity
    });
    
  } catch (error) {
    console.error('Update team maturity error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update team maturity assessment',
      error: error.message
    });
  }
};

// Add Individual Development Plan
exports.addIndividualDevelopment = async (req, res) => {
  try {
    const { facilitationId } = req.params;
    const { teamMemberId, strengths, improvementAreas, developmentGoals, coachingNotes } = req.body;
    
    if (!teamMemberId) {
      return res.status(400).json({
        success: false,
        message: 'Team member ID is required'
      });
    }
    
    // Validate team member exists
    const teamMember = await User.findById(teamMemberId);
    if (!teamMember) {
      return res.status(400).json({
        success: false,
        message: 'Team member not found'
      });
    }
    
    const facilitation = await ScrumMasterFacilitation.findById(facilitationId);
    if (!facilitation) {
      return res.status(404).json({
        success: false,
        message: 'Scrum Master facilitation profile not found'
      });
    }
    
    // Check if development plan already exists for this member
    const existingIndex = facilitation.teamCoaching.individualDevelopment
      .findIndex(dev => dev.teamMemberId.toString() === teamMemberId);
    
    const developmentPlan = {
      teamMemberId,
      strengths: strengths || [],
      improvementAreas: improvementAreas || [],
      developmentGoals: developmentGoals || [],
      coachingNotes: coachingNotes || '',
      lastAssessment: new Date()
    };
    
    if (existingIndex >= 0) {
      facilitation.teamCoaching.individualDevelopment[existingIndex] = developmentPlan;
    } else {
      facilitation.teamCoaching.individualDevelopment.push(developmentPlan);
    }
    
    await facilitation.save();
    
    await facilitation.populate('teamCoaching.individualDevelopment.teamMemberId', 'username email role');
    
    res.status(201).json({
      success: true,
      message: 'Individual development plan added/updated successfully',
      data: developmentPlan
    });
    
  } catch (error) {
    console.error('Add individual development error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add individual development plan',
      error: error.message
    });
  }
};

// Add Change Initiative
exports.addChangeInitiative = async (req, res) => {
  try {
    const { facilitationId } = req.params;
    const initiativeData = req.body;
    
    const facilitation = await ScrumMasterFacilitation.findById(facilitationId);
    if (!facilitation) {
      return res.status(404).json({
        success: false,
        message: 'Scrum Master facilitation profile not found'
      });
    }
    
    // Validate initiative data
    const requiredFields = ['title', 'description', 'scope', 'type'];
    const missingFields = requiredFields.filter(field => !initiativeData[field]);
    
    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Missing required fields: ${missingFields.join(', ')}`
      });
    }
    
    // Validate stakeholders exist
    if (initiativeData.stakeholders && initiativeData.stakeholders.length > 0) {
      const stakeholderIds = initiativeData.stakeholders.map(s => s.stakeholderId);
      const stakeholders = await User.find({ _id: { $in: stakeholderIds } });
      if (stakeholders.length !== stakeholderIds.length) {
        return res.status(400).json({
          success: false,
          message: 'One or more stakeholders not found'
        });
      }
    }
    
    await facilitation.addChangeInitiative(initiativeData);
    
    res.status(201).json({
      success: true,
      message: 'Change initiative added successfully',
      data: facilitation.organizationalChange.changeInitiatives.slice(-1)[0]
    });
    
  } catch (error) {
    console.error('Add change initiative error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add change initiative',
      error: error.message
    });
  }
};

// Update Event Facilitation Score
exports.updateEventFacilitation = async (req, res) => {
  try {
    const { facilitationId } = req.params;
    const { eventType, facilitationData } = req.body;
    
    if (!eventType || !facilitationData) {
      return res.status(400).json({
        success: false,
        message: 'Event type and facilitation data are required'
      });
    }
    
    const validEventTypes = ['sprintPlanning', 'dailyScrum', 'sprintReview', 'sprintRetrospective'];
    if (!validEventTypes.includes(eventType)) {
      return res.status(400).json({
        success: false,
        message: `Invalid event type. Must be one of: ${validEventTypes.join(', ')}`
      });
    }
    
    const facilitation = await ScrumMasterFacilitation.findById(facilitationId);
    if (!facilitation) {
      return res.status(404).json({
        success: false,
        message: 'Scrum Master facilitation profile not found'
      });
    }
    
    // Update the specific event facilitation data
    facilitation.eventFacilitation[eventType] = {
      ...facilitation.eventFacilitation[eventType],
      ...facilitationData
    };
    
    await facilitation.save();
    
    res.json({
      success: true,
      message: `${eventType} facilitation updated successfully`,
      data: facilitation.eventFacilitation[eventType]
    });
    
  } catch (error) {
    console.error('Update event facilitation error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update event facilitation',
      error: error.message
    });
  }
};

// Update Servant Leadership Assessment
exports.updateServantLeadership = async (req, res) => {
  try {
    const { facilitationId } = req.params;
    const { leadershipStyle, serviceActivities, teamSatisfaction } = req.body;
    
    const facilitation = await ScrumMasterFacilitation.findById(facilitationId);
    if (!facilitation) {
      return res.status(404).json({
        success: false,
        message: 'Scrum Master facilitation profile not found'
      });
    }
    
    // Update leadership style scores (1-10 scale)
    if (leadershipStyle) {
      const styleFields = [
        'empowerment', 'listening', 'empathy', 'healing', 'awareness',
        'persuasion', 'conceptualization', 'foresight', 'stewardship', 'commitment'
      ];
      
      for (const field of styleFields) {
        if (leadershipStyle[field] !== undefined) {
          if (leadershipStyle[field] < 1 || leadershipStyle[field] > 10) {
            return res.status(400).json({
              success: false,
              message: `${field} must be between 1 and 10`
            });
          }
        }
      }
      
      facilitation.servantLeadership.leadershipStyle = {
        ...facilitation.servantLeadership.leadershipStyle,
        ...leadershipStyle
      };
    }
    
    if (serviceActivities) {
      facilitation.servantLeadership.serviceActivities = serviceActivities;
    }
    
    if (teamSatisfaction) {
      facilitation.servantLeadership.teamSatisfaction = {
        ...facilitation.servantLeadership.teamSatisfaction,
        ...teamSatisfaction
      };
    }
    
    await facilitation.save();
    
    res.json({
      success: true,
      message: 'Servant leadership assessment updated successfully',
      data: facilitation.servantLeadership
    });
    
  } catch (error) {
    console.error('Update servant leadership error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update servant leadership assessment',
      error: error.message
    });
  }
};

// Get Scrum Master Performance Metrics
exports.getScrumMasterMetrics = async (req, res) => {
  try {
    const { scrumMasterId, projectId } = req.params;
    
    // Validate Scrum Master exists
    const scrumMaster = await User.findById(scrumMasterId);
    if (!scrumMaster || scrumMaster.role !== 'scrum-master') {
      return res.status(400).json({
        success: false,
        message: 'Invalid Scrum Master'
      });
    }
    
    const metrics = await ScrumMasterFacilitation.getScrumMasterMetrics(scrumMasterId, projectId);
    
    res.json({
      success: true,
      data: metrics[0] || {
        avgFacilitationScore: 0,
        avgTeamSatisfaction: 0,
        avgImpedimentResolutionTime: 0,
        totalImpedimentsResolved: 0,
        avgTeamMaturity: 0,
        totalCoachingHours: 0
      }
    });
    
  } catch (error) {
    console.error('Get Scrum Master metrics error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve Scrum Master metrics',
      error: error.message
    });
  }
};

// Get Impediment Trends
exports.getImpedimentTrends = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { days = 30 } = req.query;
    
    const trends = await ScrumMasterFacilitation.getImpedimentTrends(projectId, parseInt(days));
    
    res.json({
      success: true,
      data: trends
    });
    
  } catch (error) {
    console.error('Get impediment trends error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve impediment trends',
      error: error.message
    });
  }
};

// Get Active Impediments
exports.getActiveImpediments = async (req, res) => {
  try {
    const { facilitationId } = req.params;
    const { status, category, severity } = req.query;
    
    const facilitation = await ScrumMasterFacilitation.findById(facilitationId)
      .populate('impedimentRemoval.activeImpediments.identifiedBy', 'username email')
      .populate('impedimentRemoval.activeImpediments.assignedTo', 'username email');
    
    if (!facilitation) {
      return res.status(404).json({
        success: false,
        message: 'Scrum Master facilitation profile not found'
      });
    }
    
    let impediments = facilitation.impedimentRemoval.activeImpediments;
    
    // Apply filters
    if (status) {
      impediments = impediments.filter(imp => imp.status === status);
    }
    if (category) {
      impediments = impediments.filter(imp => imp.category === category);
    }
    if (severity) {
      impediments = impediments.filter(imp => imp.severity === severity);
    }
    
    res.json({
      success: true,
      data: impediments
    });
    
  } catch (error) {
    console.error('Get active impediments error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve active impediments',
      error: error.message
    });
  }
};

// Get Team Development Summary
exports.getTeamDevelopmentSummary = async (req, res) => {
  try {
    const { facilitationId } = req.params;
    
    const facilitation = await ScrumMasterFacilitation.findById(facilitationId)
      .populate('teamCoaching.individualDevelopment.teamMemberId', 'username email role');
    
    if (!facilitation) {
      return res.status(404).json({
        success: false,
        message: 'Scrum Master facilitation profile not found'
      });
    }
    
    const summary = facilitation.teamDevelopmentSummary;
    
    res.json({
      success: true,
      data: {
        ...summary,
        teamMaturity: facilitation.teamCoaching.teamMaturity,
        individualDevelopment: facilitation.teamCoaching.individualDevelopment
      }
    });
    
  } catch (error) {
    console.error('Get team development summary error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve team development summary',
      error: error.message
    });
  }
};

// Get Organizational Change Initiatives
exports.getChangeInitiatives = async (req, res) => {
  try {
    const { facilitationId } = req.params;
    const { status, scope, type } = req.query;
    
    const facilitation = await ScrumMasterFacilitation.findById(facilitationId);
    
    if (!facilitation) {
      return res.status(404).json({
        success: false,
        message: 'Scrum Master facilitation profile not found'
      });
    }
    
    let initiatives = facilitation.organizationalChange.changeInitiatives;
    
    // Apply filters
    if (status) {
      initiatives = initiatives.filter(init => init.status === status);
    }
    if (scope) {
      initiatives = initiatives.filter(init => init.scope === scope);
    }
    if (type) {
      initiatives = initiatives.filter(init => init.type === type);
    }
    
    res.json({
      success: true,
      data: initiatives
    });
    
  } catch (error) {
    console.error('Get change initiatives error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve change initiatives',
      error: error.message
    });
  }
};

// Update Performance Metrics
exports.updatePerformanceMetrics = async (req, res) => {
  try {
    const { facilitationId } = req.params;
    const { facilitationMetrics, coachingMetrics, impedimentMetrics, leadershipMetrics } = req.body;
    
    const facilitation = await ScrumMasterFacilitation.findById(facilitationId);
    if (!facilitation) {
      return res.status(404).json({
        success: false,
        message: 'Scrum Master facilitation profile not found'
      });
    }
    
    if (facilitationMetrics) {
      facilitation.performanceMetrics.facilitationMetrics = {
        ...facilitation.performanceMetrics.facilitationMetrics,
        ...facilitationMetrics
      };
    }
    
    if (coachingMetrics) {
      facilitation.performanceMetrics.coachingMetrics = {
        ...facilitation.performanceMetrics.coachingMetrics,
        ...coachingMetrics
      };
    }
    
    if (impedimentMetrics) {
      facilitation.performanceMetrics.impedimentMetrics = {
        ...facilitation.performanceMetrics.impedimentMetrics,
        ...impedimentMetrics
      };
    }
    
    if (leadershipMetrics) {
      facilitation.performanceMetrics.leadershipMetrics = {
        ...facilitation.performanceMetrics.leadershipMetrics,
        ...leadershipMetrics
      };
    }
    
    await facilitation.save();
    
    res.json({
      success: true,
      message: 'Performance metrics updated successfully',
      data: facilitation.performanceMetrics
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

// List All Scrum Master Facilitations
exports.getAllScrumMasterFacilitations = async (req, res) => {
  try {
    const { 
      scrumMaster, 
      project, 
      sprint,
      page = 1, 
      limit = 10,
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;
    
    const query = {};
    if (scrumMaster) query.scrumMaster = scrumMaster;
    if (project) query.project = project;
    if (sprint) query.sprint = sprint;
    
    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;
    
    const facilitations = await ScrumMasterFacilitation.find(query)
      .populate('scrumMaster', 'username email role')
      .populate('project', 'name description')
      .populate('sprint', 'sprintNumber startDate endDate goal')
      .sort(sortOptions)
      .limit(limit * 1)
      .skip((page - 1) * limit);
    
    const total = await ScrumMasterFacilitation.countDocuments(query);
    
    res.json({
      success: true,
      data: facilitations,
      pagination: {
        page: parseInt(page),
        pages: Math.ceil(total / limit),
        total,
        limit: parseInt(limit)
      }
    });
    
  } catch (error) {
    console.error('Get all Scrum Master facilitations error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve Scrum Master facilitations',
      error: error.message
    });
  }
};

/**
 * Get effectiveness summary for a Scrum Master facilitation
 * @route GET /api/scrum-master-facilitation/:facilitationId/effectiveness-summary
 */
exports.getEffectivenessSummary = async (req, res) => {
  try {
    const { facilitationId } = req.params;

    const facilitation = await ScrumMasterFacilitation.findById(facilitationId);
    if (!facilitation) {
      return res.status(404).json({
        success: false,
        message: 'Scrum Master facilitation not found'
      });
    }

    // Calculate effectiveness metrics
    const summary = {
      facilitationId: facilitation._id,
      overallEffectiveness: facilitation.performanceMetrics?.overallEffectiveness || 'Not Available',
      impedimentResolution: {
        total: facilitation.impedimentTracking?.length || 0,
        resolved: facilitation.impedimentTracking?.filter(imp => imp.status === 'resolved').length || 0,
        inProgress: facilitation.impedimentTracking?.filter(imp => imp.status === 'in-progress').length || 0
      },
      teamMaturity: facilitation.teamMaturity || 'Not Available',
      coachingActivities: facilitation.coachingActivities?.length || 0,
      changeInitiatives: facilitation.changeInitiatives?.length || 0,
      lastUpdated: facilitation.updatedAt
    };

    res.json({
      success: true,
      data: summary
    });
  } catch (error) {
    console.error('Error getting effectiveness summary:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get effectiveness summary',
      error: error.message
    });
  }
};

module.exports = exports;