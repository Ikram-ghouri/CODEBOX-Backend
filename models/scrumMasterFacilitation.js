const mongoose = require('mongoose');

// SCRUM Scrum Master Facilitation Model
// Implements Scrum Master role-specific features for facilitation, coaching, and impediment removal

const scrumMasterFacilitationSchema = new mongoose.Schema({
  // Core Scrum Master Information
  scrumMaster: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  project: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Project',
    required: true,
    index: true
  },
  sprint: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Sprint',
    index: true
  },
  
  // Scrum Event Facilitation
  eventFacilitation: {
    sprintPlanning: {
      facilitationScore: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      timeboxManagement: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      teamEngagement: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      goalAchievement: {
        type: Boolean,
        default: false
      },
      facilitationTechniques: [{
        technique: {
          type: String,
          enum: ['planning-poker', 'fist-of-five', 'dot-voting', 'silent-brainstorming', 'affinity-mapping'],
          required: true
        },
        effectiveness: {
          type: Number,
          min: 1,
          max: 5,
          default: 3
        },
        usage: {
          type: String,
          enum: ['frequently', 'occasionally', 'rarely', 'never'],
          default: 'occasionally'
        }
      }],
      challenges: [{
        challenge: {
          type: String,
          enum: ['time-management', 'team-participation', 'scope-creep', 'technical-complexity', 'unclear-requirements'],
          required: true
        },
        severity: {
          type: String,
          enum: ['low', 'medium', 'high', 'critical'],
          default: 'medium'
        },
        resolution: {
          type: String,
          maxlength: 500
        },
        resolutionEffectiveness: {
          type: Number,
          min: 1,
          max: 5,
          default: 3
        }
      }]
    },
    
    dailyScrum: {
      facilitationConsistency: {
        type: Number,
        min: 0,
        max: 100,
        default: 0 // Percentage of Daily Scrums facilitated
      },
      timeboxCompliance: {
        type: Number,
        min: 0,
        max: 100,
        default: 0 // Percentage within 15-minute timebox
      },
      impedimentIdentification: {
        type: Number,
        min: 0,
        max: 100,
        default: 0 // Percentage of meetings where impediments were identified
      },
      teamSynchronization: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      facilitationStyle: {
        type: String,
        enum: ['servant-leader', 'coach', 'facilitator', 'teacher'],
        default: 'servant-leader'
      },
      interventions: [{
        type: {
          type: String,
          enum: ['timebox-reminder', 'focus-redirect', 'impediment-identification', 'format-guidance'],
          required: true
        },
        frequency: {
          type: String,
          enum: ['daily', 'weekly', 'occasional', 'rare'],
          default: 'occasional'
        },
        effectiveness: {
          type: Number,
          min: 1,
          max: 5,
          default: 3
        }
      }]
    },
    
    sprintReview: {
      stakeholderEngagement: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      feedbackQuality: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      timeboxAdherence: {
        type: Boolean,
        default: false
      },
      productOwnerSupport: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      facilitationApproach: {
        type: String,
        enum: ['structured-agenda', 'interactive-demo', 'feedback-focused', 'collaborative'],
        default: 'structured-agenda'
      }
    },
    
    sprintRetrospective: {
      psychologicalSafety: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      participationBalance: {
        type: Number,
        min: 0,
        max: 1,
        default: 0.5
      },
      actionItemQuality: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      continuousImprovement: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      facilitationTechniques: [{
        technique: {
          type: String,
          enum: ['mad-sad-glad', 'start-stop-continue', 'what-went-well', 'lean-coffee', 'fishbone-diagram'],
          required: true
        },
        frequency: {
          type: String,
          enum: ['always', 'often', 'sometimes', 'rarely'],
          default: 'sometimes'
        },
        teamReception: {
          type: Number,
          min: 1,
          max: 5,
          default: 3
        }
      }]
    }
  },

  // Impediment Removal and Tracking
  impedimentRemoval: {
    activeImpediments: [{
      impedimentId: {
        type: String,
        required: true,
        unique: true
      },
      title: {
        type: String,
        required: true,
        maxlength: 200
      },
      description: {
        type: String,
        required: true,
        maxlength: 1000
      },
      category: {
        type: String,
        enum: ['technical', 'organizational', 'external-dependency', 'resource', 'process', 'communication', 'skill-gap'],
        required: true
      },
      severity: {
        type: String,
        enum: ['blocking', 'high', 'medium', 'low'],
        required: true
      },
      impact: {
        type: String,
        enum: ['team-productivity', 'sprint-goal', 'quality', 'delivery-date', 'team-morale'],
        required: true
      },
      identifiedDate: {
        type: Date,
        default: Date.now
      },
      identifiedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
      },
      status: {
        type: String,
        enum: ['identified', 'analyzing', 'escalated', 'in-progress', 'resolved', 'closed'],
        default: 'identified'
      },
      assignedTo: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      escalationLevel: {
        type: String,
        enum: ['team-level', 'project-level', 'organization-level', 'external'],
        default: 'team-level'
      },
      resolutionSteps: [{
        step: {
          type: String,
          required: true
        },
        completedDate: Date,
        completedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        },
        notes: String
      }],
      resolutionDate: Date,
      resolutionTime: Number, // hours from identification to resolution
      preventionMeasures: [String],
      lessonsLearned: String
    }],
    
    impedimentMetrics: {
      totalImpediments: {
        type: Number,
        default: 0
      },
      resolvedImpediments: {
        type: Number,
        default: 0
      },
      averageResolutionTime: {
        type: Number,
        default: 0 // hours
      },
      impedimentsByCategory: {
        technical: { type: Number, default: 0 },
        organizational: { type: Number, default: 0 },
        externalDependency: { type: Number, default: 0 },
        resource: { type: Number, default: 0 },
        process: { type: Number, default: 0 },
        communication: { type: Number, default: 0 },
        skillGap: { type: Number, default: 0 }
      },
      escalationRate: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      },
      preventionSuccess: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      }
    }
  },

  // Team Coaching and Development
  teamCoaching: {
    coachingActivities: [{
      activityId: {
        type: String,
        required: true
      },
      type: {
        type: String,
        enum: ['one-on-one', 'team-session', 'workshop', 'mentoring', 'feedback-session'],
        required: true
      },
      focus: {
        type: String,
        enum: ['scrum-practices', 'self-organization', 'collaboration', 'technical-skills', 'communication', 'conflict-resolution'],
        required: true
      },
      participants: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }],
      date: {
        type: Date,
        default: Date.now
      },
      duration: {
        type: Number,
        required: true // minutes
      },
      objectives: [String],
      outcomes: [String],
      followUpActions: [String],
      effectiveness: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      }
    }],
    
    teamMaturity: {
      selfOrganization: {
        type: Number,
        min: 1,
        max: 5,
        default: 1
      },
      collaboration: {
        type: Number,
        min: 1,
        max: 5,
        default: 1
      },
      scrumAdherence: {
        type: Number,
        min: 1,
        max: 5,
        default: 1
      },
      continuousImprovement: {
        type: Number,
        min: 1,
        max: 5,
        default: 1
      },
      technicalPractices: {
        type: Number,
        min: 1,
        max: 5,
        default: 1
      },
      communicationQuality: {
        type: Number,
        min: 1,
        max: 5,
        default: 1
      },
      overallMaturity: {
        type: Number,
        min: 1,
        max: 5,
        default: 1
      }
    },
    
    individualDevelopment: [{
      teamMemberId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
      },
      strengths: [String],
      improvementAreas: [String],
      developmentGoals: [{
        goal: {
          type: String,
          required: true
        },
        targetDate: Date,
        status: {
          type: String,
          enum: ['not-started', 'in-progress', 'achieved', 'deferred'],
          default: 'not-started'
        },
        supportProvided: [String]
      }],
      coachingNotes: String,
      lastAssessment: Date
    }],
    
    conflictResolution: [{
      conflictId: {
        type: String,
        required: true
      },
      conflictType: {
        type: String,
        enum: ['interpersonal', 'role-confusion', 'resource-competition', 'technical-disagreement', 'process-conflict'],
        required: true
      },
      partiesInvolved: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }],
      severity: {
        type: String,
        enum: ['low', 'medium', 'high', 'critical'],
        default: 'medium'
      },
      identifiedDate: {
        type: Date,
        default: Date.now
      },
      resolutionApproach: {
        type: String,
        enum: ['mediation', 'coaching', 'team-discussion', 'one-on-one', 'escalation'],
        required: true
      },
      resolutionDate: Date,
      outcome: {
        type: String,
        enum: ['resolved', 'partially-resolved', 'escalated', 'ongoing'],
        default: 'ongoing'
      },
      preventionMeasures: [String],
      lessonsLearned: String
    }]
  },

  // Organizational Change and Improvement
  organizationalChange: {
    changeInitiatives: [{
      initiativeId: {
        type: String,
        required: true
      },
      title: {
        type: String,
        required: true,
        maxlength: 200
      },
      description: {
        type: String,
        required: true,
        maxlength: 1000
      },
      scope: {
        type: String,
        enum: ['team-level', 'project-level', 'department-level', 'organization-level'],
        required: true
      },
      type: {
        type: String,
        enum: ['process-improvement', 'tool-adoption', 'culture-change', 'practice-implementation', 'structure-change'],
        required: true
      },
      startDate: {
        type: Date,
        default: Date.now
      },
      targetDate: Date,
      status: {
        type: String,
        enum: ['planning', 'implementing', 'monitoring', 'completed', 'cancelled'],
        default: 'planning'
      },
      stakeholders: [{
        stakeholderId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        },
        role: {
          type: String,
          enum: ['sponsor', 'champion', 'participant', 'affected-party'],
          required: true
        },
        engagementLevel: {
          type: String,
          enum: ['high', 'medium', 'low', 'resistant'],
          default: 'medium'
        }
      }],
      successMetrics: [{
        metric: {
          type: String,
          required: true
        },
        baseline: Number,
        target: Number,
        current: Number,
        measurementFrequency: {
          type: String,
          enum: ['daily', 'weekly', 'sprint', 'monthly'],
          default: 'sprint'
        }
      }],
      challenges: [{
        challenge: String,
        mitigation: String,
        status: {
          type: String,
          enum: ['identified', 'mitigating', 'resolved'],
          default: 'identified'
        }
      }],
      outcomes: String,
      lessonsLearned: String
    }],
    
    organizationalMetrics: {
      scrumAdoptionLevel: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      },
      teamAutonomy: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      organizationalSupport: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      changeResistance: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      leadershipAlignment: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      }
    }
  },

  // Servant Leadership Practices
  servantLeadership: {
    leadershipStyle: {
      empowerment: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      listening: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      empathy: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      healing: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      awareness: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      persuasion: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      conceptualization: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      foresight: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      stewardship: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      commitment: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      }
    },
    
    serviceActivities: [{
      activity: {
        type: String,
        enum: ['shield-team', 'remove-impediment', 'facilitate-decision', 'provide-resource', 'coach-individual', 'improve-process'],
        required: true
      },
      frequency: {
        type: String,
        enum: ['daily', 'weekly', 'sprint', 'as-needed'],
        default: 'as-needed'
      },
      impact: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      teamFeedback: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      }
    }],
    
    teamSatisfaction: {
      overallSatisfaction: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      supportQuality: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      facilitationEffectiveness: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      coachingValue: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      impedimentRemovalSpeed: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      }
    }
  },

  // Scrum Master Performance Metrics
  performanceMetrics: {
    facilitationMetrics: {
      eventsPerSprint: {
        type: Number,
        default: 0
      },
      averageEventRating: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      timeboxComplianceRate: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      }
    },
    
    coachingMetrics: {
      coachingHoursPerSprint: {
        type: Number,
        default: 0
      },
      teamMaturityImprovement: {
        type: Number,
        min: -5,
        max: 5,
        default: 0
      },
      individualGoalsAchieved: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      }
    },
    
    impedimentMetrics: {
      averageResolutionTime: {
        type: Number,
        default: 0 // hours
      },
      resolutionSuccessRate: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      },
      preventionRate: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      }
    },
    
    leadershipMetrics: {
      teamAutonomyGrowth: {
        type: Number,
        min: -10,
        max: 10,
        default: 0
      },
      organizationalInfluence: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      changeSuccessRate: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      }
    }
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for performance
scrumMasterFacilitationSchema.index({ scrumMaster: 1, project: 1 });
scrumMasterFacilitationSchema.index({ project: 1, sprint: 1 });
scrumMasterFacilitationSchema.index({ 'impedimentRemoval.activeImpediments.status': 1 });
scrumMasterFacilitationSchema.index({ createdAt: -1 });

// Virtual for overall effectiveness score
scrumMasterFacilitationSchema.virtual('overallEffectiveness').get(function() {
  const facilitation = this.eventFacilitation;
  const coaching = this.teamCoaching;
  const leadership = this.servantLeadership;
  
  const scores = [
    facilitation.sprintPlanning?.facilitationScore || 5,
    facilitation.dailyScrum?.teamSynchronization || 5,
    facilitation.sprintReview?.stakeholderEngagement || 5,
    facilitation.sprintRetrospective?.psychologicalSafety || 5,
    coaching.teamMaturity?.overallMaturity || 1,
    leadership.teamSatisfaction?.overallSatisfaction || 5
  ];
  
  return (scores.reduce((sum, score) => sum + score, 0) / scores.length).toFixed(1);
});

// Virtual for active impediment count
scrumMasterFacilitationSchema.virtual('activeImpedimentCount').get(function() {
  if (!this.impedimentRemoval?.activeImpediments) return 0;
  return this.impedimentRemoval.activeImpediments.filter(imp => 
    ['identified', 'analyzing', 'in-progress'].includes(imp.status)
  ).length;
});

// Virtual for team development summary
scrumMasterFacilitationSchema.virtual('teamDevelopmentSummary').get(function() {
  if (!this.teamCoaching?.individualDevelopment) return { totalMembers: 0 };
  
  const development = this.teamCoaching.individualDevelopment;
  const summary = {
    totalMembers: development.length,
    membersWithGoals: development.filter(m => m.developmentGoals?.length > 0).length,
    achievedGoals: 0,
    inProgressGoals: 0
  };
  
  development.forEach(member => {
    member.developmentGoals?.forEach(goal => {
      if (goal.status === 'achieved') summary.achievedGoals++;
      if (goal.status === 'in-progress') summary.inProgressGoals++;
    });
  });
  
  return summary;
});

// Pre-save middleware to calculate metrics
scrumMasterFacilitationSchema.pre('save', function(next) {
  // Calculate impediment metrics
  if (this.impedimentRemoval?.activeImpediments) {
    const impediments = this.impedimentRemoval.activeImpediments;
    const resolved = impediments.filter(imp => imp.status === 'resolved');
    
    this.impedimentRemoval.impedimentMetrics.totalImpediments = impediments.length;
    this.impedimentRemoval.impedimentMetrics.resolvedImpediments = resolved.length;
    
    if (resolved.length > 0) {
      const totalTime = resolved.reduce((sum, imp) => sum + (imp.resolutionTime || 0), 0);
      this.impedimentRemoval.impedimentMetrics.averageResolutionTime = totalTime / resolved.length;
    }
    
    // Calculate category distribution
    const categories = this.impedimentRemoval.impedimentMetrics.impedimentsByCategory;
    Object.keys(categories).forEach(key => categories[key] = 0);
    
    impediments.forEach(imp => {
      const category = imp.category.replace('-', '');
      if (categories.hasOwnProperty(category)) {
        categories[category]++;
      }
    });
  }
  
  // Calculate overall team maturity
  if (this.teamCoaching?.teamMaturity) {
    const maturity = this.teamCoaching.teamMaturity;
    const scores = [
      maturity.selfOrganization,
      maturity.collaboration,
      maturity.scrumAdherence,
      maturity.continuousImprovement,
      maturity.technicalPractices,
      maturity.communicationQuality
    ];
    maturity.overallMaturity = scores.reduce((sum, score) => sum + score, 0) / scores.length;
  }
  
  next();
});

// Instance methods
scrumMasterFacilitationSchema.methods.addImpediment = function(impedimentData) {
  const impedimentId = `imp_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  
  this.impedimentRemoval.activeImpediments.push({
    impedimentId,
    ...impedimentData
  });
  
  return this.save();
};

scrumMasterFacilitationSchema.methods.updateImpedimentStatus = function(impedimentId, status, resolutionData) {
  const impediment = this.impedimentRemoval.activeImpediments.find(imp => imp.impedimentId === impedimentId);
  if (!impediment) throw new Error('Impediment not found');
  
  impediment.status = status;
  
  if (status === 'resolved' && resolutionData) {
    impediment.resolutionDate = new Date();
    impediment.resolutionTime = (impediment.resolutionDate - impediment.identifiedDate) / (1000 * 60 * 60); // hours
    impediment.preventionMeasures = resolutionData.preventionMeasures || [];
    impediment.lessonsLearned = resolutionData.lessonsLearned;
  }
  
  return this.save();
};

scrumMasterFacilitationSchema.methods.addCoachingActivity = function(activityData) {
  const activityId = `coaching_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  
  this.teamCoaching.coachingActivities.push({
    activityId,
    ...activityData
  });
  
  return this.save();
};

scrumMasterFacilitationSchema.methods.updateTeamMaturity = function(maturityData) {
  this.teamCoaching.teamMaturity = {
    ...this.teamCoaching.teamMaturity,
    ...maturityData
  };
  
  return this.save();
};

scrumMasterFacilitationSchema.methods.addChangeInitiative = function(initiativeData) {
  const initiativeId = `change_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  
  this.organizationalChange.changeInitiatives.push({
    initiativeId,
    ...initiativeData
  });
  
  return this.save();
};

// Static methods
scrumMasterFacilitationSchema.statics.getScrumMasterMetrics = function(scrumMasterId, projectId) {
  const match = { scrumMaster: scrumMasterId };
  if (projectId) match.project = projectId;
  
  return this.aggregate([
    { $match: match },
    {
      $group: {
        _id: null,
        avgFacilitationScore: { $avg: '$eventFacilitation.sprintPlanning.facilitationScore' },
        avgTeamSatisfaction: { $avg: '$servantLeadership.teamSatisfaction.overallSatisfaction' },
        avgImpedimentResolutionTime: { $avg: '$impedimentRemoval.impedimentMetrics.averageResolutionTime' },
        totalImpedimentsResolved: { $sum: '$impedimentRemoval.impedimentMetrics.resolvedImpediments' },
        avgTeamMaturity: { $avg: '$teamCoaching.teamMaturity.overallMaturity' },
        totalCoachingHours: { $sum: '$performanceMetrics.coachingMetrics.coachingHoursPerSprint' }
      }
    }
  ]);
};

scrumMasterFacilitationSchema.statics.getImpedimentTrends = function(projectId, days = 30) {
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);
  
  return this.aggregate([
    { $match: { project: projectId, createdAt: { $gte: startDate } } },
    { $unwind: '$impedimentRemoval.activeImpediments' },
    {
      $group: {
        _id: {
          category: '$impedimentRemoval.activeImpediments.category',
          severity: '$impedimentRemoval.activeImpediments.severity'
        },
        count: { $sum: 1 },
        avgResolutionTime: { $avg: '$impedimentRemoval.activeImpediments.resolutionTime' }
      }
    },
    { $sort: { count: -1 } }
  ]);
};

module.exports = mongoose.model('ScrumMasterFacilitation', scrumMasterFacilitationSchema);