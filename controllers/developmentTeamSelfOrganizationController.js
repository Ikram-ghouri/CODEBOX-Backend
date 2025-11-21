const DevelopmentTeamSelfOrganization = require('../models/developmentTeamSelfOrganization');
const User = require('../models/user');
const Project = require('../models/project');
const Sprint = require('../models/sprint');
const Task = require('../models/task');

/**
 * SCRUM Development Team Self-Organization Controller
 * Implements comprehensive Development Team role-specific features for SCRUM compliance
 * 
 * Features:
 * - Cross-Functional Collaboration Management
 * - Collective Ownership Tracking
 * - Technical Decision-Making Autonomy
 * - Self-Organization Assessment
 * - Team Performance Metrics
 * - Skill Gap Analysis and Development
 */

// Create Development Team Self-Organization Profile
exports.createDevelopmentTeamSelfOrganization = async (req, res) => {
  try {
    const { team, sprint, teamMembers } = req.body;
    
    // Validate team (project) exists
    const teamProject = await Project.findById(team);
    if (!teamProject) {
      return res.status(404).json({
        success: false,
        message: 'Team (Project) not found'
      });
    }
    
    // Validate team members exist and have appropriate roles
    if (teamMembers && teamMembers.length > 0) {
      const memberIds = teamMembers.map(member => member.memberId);
      const users = await User.find({ _id: { $in: memberIds } });
      
      if (users.length !== memberIds.length) {
        return res.status(400).json({
          success: false,
          message: 'One or more team members not found'
        });
      }
      
      // Validate roles
      const invalidRoles = teamMembers.filter(member => 
        !['developer', 'tester', 'designer', 'analyst', 'architect', 'devops'].includes(member.role)
      );
      
      if (invalidRoles.length > 0) {
        return res.status(400).json({
          success: false,
          message: 'Invalid roles detected. Valid roles: developer, tester, designer, analyst, architect, devops'
        });
      }
    }
    
    // Check if self-organization profile already exists
    const existingSelfOrganization = await DevelopmentTeamSelfOrganization.findOne({
      team,
      sprint: sprint || undefined
    });
    
    if (existingSelfOrganization) {
      return res.status(409).json({
        success: false,
        message: 'Development Team self-organization profile already exists for this context'
      });
    }
    
    // Create new self-organization profile with SCRUM-compliant defaults
    const selfOrganizationData = {
      team,
      sprint,
      teamMembers: teamMembers || [],
      crossFunctionalCollaboration: {
        skillMatrix: [],
        pairProgrammingSessions: [],
        knowledgeSharingActivities: [],
        collaborationMetrics: {
          pairProgrammingFrequency: 0,
          knowledgeSharingFrequency: 0,
          crossFunctionalWorkPercentage: 0,
          skillGapCoverage: 0,
          teamCohesionScore: 5
        }
      },
      collectiveOwnership: {
        codeOwnership: [],
        qualityResponsibility: {
          codeReviewPractices: {
            reviewCoverage: 0,
            averageReviewTime: 0,
            reviewQualityScore: 5,
            participationRate: 0
          },
          testingPractices: {
            unitTestCoverage: 0,
            integrationTestCoverage: 0,
            automatedTestingLevel: 5,
            defectRate: 0
          },
          qualityMetrics: {
            codeQualityScore: 5,
            technicalDebtLevel: 'moderate',
            refactoringFrequency: 0
          }
        },
        ownershipMetrics: {
          codeOwnershipDistribution: 0,
          collectiveResponsibilityScore: 5,
          knowledgeSpreadIndex: 0.5,
          busFactor: 1
        }
      },
      technicalDecisionMaking: {
        decisionCategories: [
          {
            category: 'implementation-approach',
            autonomyLevel: 'full-autonomy',
            escalationThreshold: {
              impact: 'medium',
              cost: 500,
              timeframe: 'sprint'
            }
          },
          {
            category: 'tool-selection',
            autonomyLevel: 'guided-autonomy',
            escalationThreshold: {
              impact: 'high',
              cost: 1000,
              timeframe: 'release'
            }
          },
          {
            category: 'architecture',
            autonomyLevel: 'consultation-required',
            escalationThreshold: {
              impact: 'critical',
              cost: 5000,
              timeframe: 'long-term'
            }
          }
        ],
        technicalDecisions: [],
        decisionMakingMetrics: {
          averageDecisionTime: 0,
          consensusRate: 0,
          implementationSuccessRate: 0,
          teamSatisfactionWithProcess: 5,
          escalationRate: 0
        }
      },
      selfOrganizationAssessment: {
        maturityIndicators: {
          autonomy: {
            taskSelection: 3,
            problemSolving: 3,
            processImprovement: 3,
            conflictResolution: 3
          },
          collaboration: {
            knowledgeSharing: 3,
            crossFunctionalWork: 3,
            collectiveDecisionMaking: 3,
            mutualSupport: 3
          },
          accountability: {
            commitmentAdherence: 3,
            qualityOwnership: 3,
            transparentCommunication: 3,
            continuousImprovement: 3
          }
        },
        overallMaturityLevel: 3,
        maturityProgression: [],
        improvementInitiatives: []
      },
      performanceMetrics: {
        velocityTrends: [],
        teamEffectiveness: {
          currentLevel: 5,
          trend: 'stable',
          factorsInfluencing: [],
          measurementDate: new Date()
        },
        selfOrganizationMetrics: {
          autonomyIndex: 50,
          collaborationIndex: 50,
          ownershipIndex: 50,
          innovationIndex: 50,
          learningIndex: 50
        }
      }
    };
    
    const selfOrganization = new DevelopmentTeamSelfOrganization(selfOrganizationData);
    await selfOrganization.save();
    
    await selfOrganization.populate([
      { path: 'team', select: 'name description' },
      { path: 'sprint', select: 'sprintNumber startDate endDate goal' },
      { path: 'teamMembers.memberId', select: 'username email role' }
    ]);
    
    res.status(201).json({
      success: true,
      message: 'Development Team self-organization profile created successfully',
      data: selfOrganization
    });
    
  } catch (error) {
    console.error('Create Development Team self-organization error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create Development Team self-organization profile',
      error: error.message
    });
  }
};

// Get Development Team Self-Organization Profile
exports.getDevelopmentTeamSelfOrganization = async (req, res) => {
  try {
    const { id } = req.params;
    
    const selfOrganization = await DevelopmentTeamSelfOrganization.findById(id)
      .populate('team', 'name description')
      .populate('sprint', 'sprintNumber startDate endDate goal')
      .populate('teamMembers.memberId', 'username email role')
      .populate('crossFunctionalCollaboration.pairProgrammingSessions.participants', 'username email')
      .populate('crossFunctionalCollaboration.knowledgeSharingActivities.presenter', 'username email')
      .populate('technicalDecisionMaking.technicalDecisions.initiatedBy', 'username email');
    
    if (!selfOrganization) {
      return res.status(404).json({
        success: false,
        message: 'Development Team self-organization profile not found'
      });
    }
    
    res.json({
      success: true,
      data: selfOrganization
    });
    
  } catch (error) {
    console.error('Get Development Team self-organization error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve Development Team self-organization profile',
      error: error.message
    });
  }
};

// Add Team Member
exports.addTeamMember = async (req, res) => {
  try {
    const { selfOrganizationId } = req.params;
    const memberData = req.body;
    
    const selfOrganization = await DevelopmentTeamSelfOrganization.findById(selfOrganizationId);
    if (!selfOrganization) {
      return res.status(404).json({
        success: false,
        message: 'Development Team self-organization profile not found'
      });
    }
    
    // Validate required fields
    const requiredFields = ['memberId', 'role'];
    const missingFields = requiredFields.filter(field => !memberData[field]);
    
    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Missing required fields: ${missingFields.join(', ')}`
      });
    }
    
    // Validate member exists
    const member = await User.findById(memberData.memberId);
    if (!member) {
      return res.status(400).json({
        success: false,
        message: 'Team member not found'
      });
    }
    
    await selfOrganization.addTeamMember(memberData);
    
    await selfOrganization.populate('teamMembers.memberId', 'username email role');
    
    res.status(201).json({
      success: true,
      message: 'Team member added successfully',
      data: selfOrganization.teamMembers.slice(-1)[0]
    });
    
  } catch (error) {
    console.error('Add team member error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add team member',
      error: error.message
    });
  }
};

// Record Pair Programming Session
exports.recordPairProgrammingSession = async (req, res) => {
  try {
    const { selfOrganizationId } = req.params;
    const sessionData = req.body;
    
    const selfOrganization = await DevelopmentTeamSelfOrganization.findById(selfOrganizationId);
    if (!selfOrganization) {
      return res.status(404).json({
        success: false,
        message: 'Development Team self-organization profile not found'
      });
    }
    
    // Validate required fields
    const requiredFields = ['participants', 'duration'];
    const missingFields = requiredFields.filter(field => !sessionData[field]);
    
    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Missing required fields: ${missingFields.join(', ')}`
      });
    }
    
    // Validate participants exist
    if (sessionData.participants && sessionData.participants.length > 0) {
      const participants = await User.find({ _id: { $in: sessionData.participants } });
      if (participants.length !== sessionData.participants.length) {
        return res.status(400).json({
          success: false,
          message: 'One or more participants not found'
        });
      }
    }
    
    await selfOrganization.recordPairProgrammingSession(sessionData);
    
    await selfOrganization.populate('crossFunctionalCollaboration.pairProgrammingSessions.participants', 'username email');
    
    res.status(201).json({
      success: true,
      message: 'Pair programming session recorded successfully',
      data: selfOrganization.crossFunctionalCollaboration.pairProgrammingSessions.slice(-1)[0]
    });
    
  } catch (error) {
    console.error('Record pair programming session error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to record pair programming session',
      error: error.message
    });
  }
};

// Add Knowledge Sharing Activity
exports.addKnowledgeSharingActivity = async (req, res) => {
  try {
    const { selfOrganizationId } = req.params;
    const activityData = req.body;
    
    const selfOrganization = await DevelopmentTeamSelfOrganization.findById(selfOrganizationId);
    if (!selfOrganization) {
      return res.status(404).json({
        success: false,
        message: 'Development Team self-organization profile not found'
      });
    }
    
    // Validate required fields
    const requiredFields = ['type', 'presenter', 'topic', 'duration'];
    const missingFields = requiredFields.filter(field => !activityData[field]);
    
    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Missing required fields: ${missingFields.join(', ')}`
      });
    }
    
    // Validate presenter exists
    const presenter = await User.findById(activityData.presenter);
    if (!presenter) {
      return res.status(400).json({
        success: false,
        message: 'Presenter not found'
      });
    }
    
    // Validate attendees exist
    if (activityData.attendees && activityData.attendees.length > 0) {
      const attendees = await User.find({ _id: { $in: activityData.attendees } });
      if (attendees.length !== activityData.attendees.length) {
        return res.status(400).json({
          success: false,
          message: 'One or more attendees not found'
        });
      }
    }
    
    await selfOrganization.addKnowledgeSharingActivity(activityData);
    
    await selfOrganization.populate([
      { path: 'crossFunctionalCollaboration.knowledgeSharingActivities.presenter', select: 'username email' },
      { path: 'crossFunctionalCollaboration.knowledgeSharingActivities.attendees', select: 'username email' }
    ]);
    
    res.status(201).json({
      success: true,
      message: 'Knowledge sharing activity added successfully',
      data: selfOrganization.crossFunctionalCollaboration.knowledgeSharingActivities.slice(-1)[0]
    });
    
  } catch (error) {
    console.error('Add knowledge sharing activity error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add knowledge sharing activity',
      error: error.message
    });
  }
};

// Make Technical Decision
exports.makeTechnicalDecision = async (req, res) => {
  try {
    const { selfOrganizationId } = req.params;
    const decisionData = req.body;
    
    const selfOrganization = await DevelopmentTeamSelfOrganization.findById(selfOrganizationId);
    if (!selfOrganization) {
      return res.status(404).json({
        success: false,
        message: 'Development Team self-organization profile not found'
      });
    }
    
    // Validate required fields
    const requiredFields = ['title', 'description', 'category', 'initiatedBy', 'options'];
    const missingFields = requiredFields.filter(field => !decisionData[field]);
    
    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Missing required fields: ${missingFields.join(', ')}`
      });
    }
    
    // Validate initiator exists
    const initiator = await User.findById(decisionData.initiatedBy);
    if (!initiator) {
      return res.status(400).json({
        success: false,
        message: 'Decision initiator not found'
      });
    }
    
    // Validate participants exist
    if (decisionData.participants && decisionData.participants.length > 0) {
      const participantIds = decisionData.participants.map(p => p.memberId);
      const participants = await User.find({ _id: { $in: participantIds } });
      if (participants.length !== participantIds.length) {
        return res.status(400).json({
          success: false,
          message: 'One or more participants not found'
        });
      }
    }
    
    await selfOrganization.makeTechnicalDecision(decisionData);
    
    await selfOrganization.populate('technicalDecisionMaking.technicalDecisions.initiatedBy', 'username email');
    
    res.status(201).json({
      success: true,
      message: 'Technical decision recorded successfully',
      data: selfOrganization.technicalDecisionMaking.technicalDecisions.slice(-1)[0]
    });
    
  } catch (error) {
    console.error('Make technical decision error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to record technical decision',
      error: error.message
    });
  }
};

// Update Decision Outcome
exports.updateDecisionOutcome = async (req, res) => {
  try {
    const { selfOrganizationId, decisionId } = req.params;
    const { selectedOption, rationale, consensusLevel, dissent } = req.body;
    
    if (!selectedOption) {
      return res.status(400).json({
        success: false,
        message: 'Selected option is required'
      });
    }
    
    const selfOrganization = await DevelopmentTeamSelfOrganization.findById(selfOrganizationId);
    if (!selfOrganization) {
      return res.status(404).json({
        success: false,
        message: 'Development Team self-organization profile not found'
      });
    }
    
    const decision = selfOrganization.technicalDecisionMaking.technicalDecisions
      .find(d => d.decisionId === decisionId);
    
    if (!decision) {
      return res.status(404).json({
        success: false,
        message: 'Technical decision not found'
      });
    }
    
    decision.outcome = {
      selectedOption,
      rationale: rationale || '',
      decisionDate: new Date(),
      consensusLevel: consensusLevel || 'majority',
      dissent: dissent || []
    };
    
    await selfOrganization.save();
    
    res.json({
      success: true,
      message: 'Decision outcome updated successfully',
      data: decision
    });
    
  } catch (error) {
    console.error('Update decision outcome error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update decision outcome',
      error: error.message
    });
  }
};

// Update Maturity Assessment
exports.updateMaturityAssessment = async (req, res) => {
  try {
    const { selfOrganizationId } = req.params;
    const assessmentData = req.body;
    
    const selfOrganization = await DevelopmentTeamSelfOrganization.findById(selfOrganizationId);
    if (!selfOrganization) {
      return res.status(404).json({
        success: false,
        message: 'Development Team self-organization profile not found'
      });
    }
    
    // Validate required fields for progression tracking
    const requiredFields = ['autonomyScore', 'collaborationScore', 'accountabilityScore', 'overallScore'];
    const missingFields = requiredFields.filter(field => !assessmentData[field]);
    
    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Missing required fields: ${missingFields.join(', ')}`
      });
    }
    
    // Validate score ranges (1-5)
    const scoreFields = ['autonomyScore', 'collaborationScore', 'accountabilityScore', 'overallScore'];
    for (const field of scoreFields) {
      if (assessmentData[field] < 1 || assessmentData[field] > 5) {
        return res.status(400).json({
          success: false,
          message: `${field} must be between 1 and 5`
        });
      }
    }
    
    await selfOrganization.updateMaturityAssessment(assessmentData);
    
    res.json({
      success: true,
      message: 'Maturity assessment updated successfully',
      data: selfOrganization.selfOrganizationAssessment.maturityProgression.slice(-1)[0]
    });
    
  } catch (error) {
    console.error('Update maturity assessment error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update maturity assessment',
      error: error.message
    });
  }
};

// Add Skill to Matrix
exports.addSkillToMatrix = async (req, res) => {
  try {
    const { selfOrganizationId } = req.params;
    const { skill, requiredForProject, currentCoverage } = req.body;
    
    if (!skill) {
      return res.status(400).json({
        success: false,
        message: 'Skill name is required'
      });
    }
    
    const selfOrganization = await DevelopmentTeamSelfOrganization.findById(selfOrganizationId);
    if (!selfOrganization) {
      return res.status(404).json({
        success: false,
        message: 'Development Team self-organization profile not found'
      });
    }
    
    // Validate coverage members exist
    if (currentCoverage && currentCoverage.length > 0) {
      const memberIds = currentCoverage.map(c => c.memberId);
      const members = await User.find({ _id: { $in: memberIds } });
      if (members.length !== memberIds.length) {
        return res.status(400).json({
          success: false,
          message: 'One or more team members not found'
        });
      }
    }
    
    // Check if skill already exists
    const existingSkillIndex = selfOrganization.crossFunctionalCollaboration.skillMatrix
      .findIndex(s => s.skill === skill);
    
    const skillData = {
      skill,
      requiredForProject: requiredForProject !== undefined ? requiredForProject : true,
      currentCoverage: currentCoverage || [],
      gapAnalysis: {
        hasGap: !currentCoverage || currentCoverage.length < 2,
        severity: 'medium',
        mitigationPlan: '',
        learningPlan: []
      }
    };
    
    if (existingSkillIndex >= 0) {
      selfOrganization.crossFunctionalCollaboration.skillMatrix[existingSkillIndex] = skillData;
    } else {
      selfOrganization.crossFunctionalCollaboration.skillMatrix.push(skillData);
    }
    
    await selfOrganization.save();
    
    res.status(201).json({
      success: true,
      message: 'Skill added to matrix successfully',
      data: skillData
    });
    
  } catch (error) {
    console.error('Add skill to matrix error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add skill to matrix',
      error: error.message
    });
  }
};

// Update Code Ownership
exports.updateCodeOwnership = async (req, res) => {
  try {
    const { selfOrganizationId } = req.params;
    const ownershipData = req.body;
    
    const selfOrganization = await DevelopmentTeamSelfOrganization.findById(selfOrganizationId);
    if (!selfOrganization) {
      return res.status(404).json({
        success: false,
        message: 'Development Team self-organization profile not found'
      });
    }
    
    // Validate required fields
    const requiredFields = ['component', 'primaryContributors'];
    const missingFields = requiredFields.filter(field => !ownershipData[field]);
    
    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Missing required fields: ${missingFields.join(', ')}`
      });
    }
    
    // Validate contributors exist
    if (ownershipData.primaryContributors) {
      const contributorIds = ownershipData.primaryContributors.map(c => c.memberId);
      const contributors = await User.find({ _id: { $in: contributorIds } });
      if (contributors.length !== contributorIds.length) {
        return res.status(400).json({
          success: false,
          message: 'One or more contributors not found'
        });
      }
    }
    
    // Check if component already exists
    const existingIndex = selfOrganization.collectiveOwnership.codeOwnership
      .findIndex(c => c.component === ownershipData.component);
    
    const ownershipInfo = {
      component: ownershipData.component,
      repository: ownershipData.repository || '',
      primaryContributors: ownershipData.primaryContributors || [],
      backupContributors: ownershipData.backupContributors || [],
      ownershipHealth: {
        busFactor: Math.max(1, ownershipData.primaryContributors?.length || 1),
        knowledgeDistribution: ownershipData.primaryContributors?.length > 1 ? 75 : 25,
        documentationQuality: 5,
        testCoverage: 0
      },
      riskFactors: []
    };
    
    if (existingIndex >= 0) {
      selfOrganization.collectiveOwnership.codeOwnership[existingIndex] = ownershipInfo;
    } else {
      selfOrganization.collectiveOwnership.codeOwnership.push(ownershipInfo);
    }
    
    await selfOrganization.save();
    
    res.status(201).json({
      success: true,
      message: 'Code ownership updated successfully',
      data: ownershipInfo
    });
    
  } catch (error) {
    console.error('Update code ownership error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update code ownership',
      error: error.message
    });
  }
};

// Get Team Performance Metrics
exports.getTeamMetrics = async (req, res) => {
  try {
    const { teamId, sprintId } = req.params;
    
    // Validate team exists
    const team = await Project.findById(teamId);
    if (!team) {
      return res.status(400).json({
        success: false,
        message: 'Team not found'
      });
    }
    
    const metrics = await DevelopmentTeamSelfOrganization.getTeamMetrics(teamId, sprintId);
    
    res.json({
      success: true,
      data: metrics[0] || {
        avgMaturityLevel: 0,
        avgCollaborationScore: 0,
        avgAutonomyIndex: 0,
        totalPairSessions: 0,
        totalKnowledgeSharing: 0,
        avgDecisionTime: 0
      }
    });
    
  } catch (error) {
    console.error('Get team metrics error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve team metrics',
      error: error.message
    });
  }
};

// Get Skill Gap Analysis
exports.getSkillGapAnalysis = async (req, res) => {
  try {
    const { teamId } = req.params;
    
    const gapAnalysis = await DevelopmentTeamSelfOrganization.getSkillGapAnalysis(teamId);
    
    res.json({
      success: true,
      data: gapAnalysis
    });
    
  } catch (error) {
    console.error('Get skill gap analysis error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve skill gap analysis',
      error: error.message
    });
  }
};

// Get Self-Organization Dashboard
exports.getSelfOrganizationDashboard = async (req, res) => {
  try {
    const { selfOrganizationId } = req.params;
    
    const selfOrganization = await DevelopmentTeamSelfOrganization.findById(selfOrganizationId)
      .populate('teamMembers.memberId', 'username email role');
    
    if (!selfOrganization) {
      return res.status(404).json({
        success: false,
        message: 'Development Team self-organization profile not found'
      });
    }
    
    const dashboard = {
      overallSelfOrganizationScore: selfOrganization.overallSelfOrganizationScore,
      teamSkillCoverage: selfOrganization.teamSkillCoverage,
      decisionMakingEffectiveness: selfOrganization.decisionMakingEffectiveness,
      maturityLevel: selfOrganization.selfOrganizationAssessment.overallMaturityLevel,
      collaborationMetrics: selfOrganization.crossFunctionalCollaboration.collaborationMetrics,
      ownershipMetrics: selfOrganization.collectiveOwnership.ownershipMetrics,
      performanceMetrics: selfOrganization.performanceMetrics.selfOrganizationMetrics,
      teamSize: selfOrganization.teamMembers.length,
      recentActivities: {
        pairSessions: selfOrganization.crossFunctionalCollaboration.pairProgrammingSessions.length,
        knowledgeSharing: selfOrganization.crossFunctionalCollaboration.knowledgeSharingActivities.length,
        decisions: selfOrganization.technicalDecisionMaking.technicalDecisions.length
      }
    };
    
    res.json({
      success: true,
      data: dashboard
    });
    
  } catch (error) {
    console.error('Get self-organization dashboard error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve self-organization dashboard',
      error: error.message
    });
  }
};

// List All Development Team Self-Organizations
exports.getAllDevelopmentTeamSelfOrganizations = async (req, res) => {
  try {
    const { 
      team, 
      sprint,
      page = 1, 
      limit = 10,
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;
    
    const query = {};
    if (team) query.team = team;
    if (sprint) query.sprint = sprint;
    
    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;
    
    const selfOrganizations = await DevelopmentTeamSelfOrganization.find(query)
      .populate('team', 'name description')
      .populate('sprint', 'sprintNumber startDate endDate goal')
      .populate('teamMembers.memberId', 'username email role')
      .sort(sortOptions)
      .limit(limit * 1)
      .skip((page - 1) * limit);
    
    const total = await DevelopmentTeamSelfOrganization.countDocuments(query);
    
    res.json({
      success: true,
      data: selfOrganizations,
      pagination: {
        page: parseInt(page),
        pages: Math.ceil(total / limit),
        total,
        limit: parseInt(limit)
      }
    });
    
  } catch (error) {
    console.error('Get all Development Team self-organizations error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve Development Team self-organizations',
      error: error.message
    });
  }
};

module.exports = exports;