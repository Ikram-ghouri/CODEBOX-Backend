const mongoose = require('mongoose');

// SCRUM Sprint Retrospective Model
// Implements timeboxed Sprint Retrospective meetings with team reflection and continuous improvement

const sprintRetrospectiveSchema = new mongoose.Schema({
  // Core Sprint Retrospective Information
  sprint: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Sprint',
    required: true,
    index: true
  },
  project: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Project',
    required: true,
    index: true
  },
  
  // Meeting Schedule and Timeboxing
  meetingSchedule: {
    scheduledDate: {
      type: Date,
      required: true,
      index: true
    },
    scheduledTime: {
      type: String,
      required: true,
      match: /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/
    },
    duration: {
      type: Number,
      required: true,
      min: 60, // Minimum 1 hour
      max: 180, // Maximum 3 hours
      default: function() {
        // SCRUM guideline: 45 minutes per week of Sprint duration, max 3 hours for 4-week Sprint
        const sprintDuration = this.sprint?.duration || 4; // weeks
        return Math.min(sprintDuration * 45, 180); // Max 3 hours for 4-week Sprint
      }
    },
    timeZone: {
      type: String,
      default: 'UTC'
    },
    location: {
      type: String,
      enum: ['virtual', 'physical', 'hybrid'],
      default: 'virtual'
    },
    meetingLink: String,
    physicalAddress: String
  },

  // Meeting Status and Lifecycle
  status: {
    type: String,
    enum: ['scheduled', 'in-progress', 'completed', 'cancelled'],
    default: 'scheduled',
    index: true
  },
  
  // Sprint Retrospective Participants (Development Team Only)
  participants: {
    scrumMaster: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    developmentTeam: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    }],
    attendees: [{
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      role: {
        type: String,
        enum: ['scrum-master', 'developer'],
        required: true
      },
      joinTime: Date,
      leaveTime: Date,
      participationLevel: {
        type: String,
        enum: ['active', 'passive', 'observer'],
        default: 'active'
      },
      speakingTime: {
        type: Number,
        default: 0 // minutes
      }
    }]
  },

  // Sprint Retrospective Timeboxing Management
  timeboxing: {
    targetDuration: {
      type: Number,
      required: true,
      default: 180 // 3 hours for 4-week Sprint
    },
    actualStartTime: Date,
    actualEndTime: Date,
    actualDuration: {
      type: Number,
      default: 0
    },
    timeboxCompliance: {
      type: String,
      enum: ['on-time', 'overtime', 'under-time'],
      default: 'on-time'
    },
    overtimeReason: String,
    timerInterventions: [{
      timestamp: {
        type: Date,
        default: Date.now
      },
      type: {
        type: String,
        enum: ['30-minute-warning', '15-minute-warning', '5-minute-warning', 'time-up', 'overtime-alert'],
        required: true
      },
      action: {
        type: String,
        enum: ['warning-given', 'time-extension-requested', 'meeting-continued', 'meeting-concluded'],
        required: true
      },
      facilitatorNotes: String
    }],
    segmentTimings: {
      setTheStage: {
        allocatedTime: {
          type: Number,
          default: 15 // 15 minutes for setting the stage
        },
        actualTime: Number
      },
      gatherData: {
        allocatedTime: {
          type: Number,
          default: 45 // 45 minutes for gathering data
        },
        actualTime: Number
      },
      generateInsights: {
        allocatedTime: {
          type: Number,
          default: 60 // 60 minutes for generating insights
        },
        actualTime: Number
      },
      decideWhatToDo: {
        allocatedTime: {
          type: Number,
          default: 45 // 45 minutes for deciding actions
        },
        actualTime: Number
      },
      closeRetrospective: {
        allocatedTime: {
          type: Number,
          default: 15 // 15 minutes for closing
        },
        actualTime: Number
      }
    }
  },

  // Sprint Retrospective Structure (5-Phase Approach)
  retrospectiveStructure: {
    // Phase 1: Set the Stage
    setTheStage: {
      welcomeMessage: String,
      retrospectiveGoal: {
        type: String,
        maxlength: 500
      },
      groundRules: [String],
      safetyCheck: {
        averageSafetyRating: {
          type: Number,
          min: 1,
          max: 5,
          default: 3
        },
        safetyRatings: [{
          teamMemberId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User'
          },
          rating: {
            type: Number,
            min: 1,
            max: 5,
            required: true
          },
          comments: String
        }]
      },
      iceBreaker: {
        activity: String,
        responses: [{
          teamMemberId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User'
          },
          response: String
        }]
      }
    },

    // Phase 2: Gather Data
    gatherData: {
      sprintMetrics: {
        velocityAchieved: Number,
        burndownTrend: String,
        qualityMetrics: {
          bugsFound: Number,
          technicalDebtIncurred: Number,
          codeReviewComments: Number
        },
        teamCollaboration: {
          pairProgrammingHours: Number,
          knowledgeSharingEvents: Number,
          helpRequestsResolved: Number
        }
      },
      timeline: [{
        date: Date,
        event: {
          type: String,
          required: true
        },
        impact: {
          type: String,
          enum: ['positive', 'negative', 'neutral'],
          required: true
        },
        description: {
          type: String,
          maxlength: 500
        },
        category: {
          type: String,
          enum: ['technical', 'process', 'team', 'external', 'communication'],
          required: true
        },
        submittedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        }
      }],
      feelingCards: [{
        teamMemberId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        },
        emotion: {
          type: String,
          enum: ['excited', 'happy', 'satisfied', 'neutral', 'concerned', 'frustrated', 'overwhelmed'],
          required: true
        },
        reason: {
          type: String,
          maxlength: 300
        },
        intensity: {
          type: Number,
          min: 1,
          max: 10,
          default: 5
        }
      }]
    },

    // Phase 3: Generate Insights
    generateInsights: {
      whatWentWell: [{
        insightId: {
          type: String,
          required: true
        },
        description: {
          type: String,
          required: true,
          maxlength: 500
        },
        category: {
          type: String,
          enum: ['process', 'teamwork', 'technical', 'communication', 'tools', 'environment'],
          required: true
        },
        impact: {
          type: String,
          enum: ['high', 'medium', 'low'],
          default: 'medium'
        },
        votes: [{
          teamMemberId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User'
          },
          voteType: {
            type: String,
            enum: ['dot-vote', 'thumb-up'],
            default: 'dot-vote'
          }
        }],
        submittedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        },
        sustainabilityPlan: {
          type: String,
          maxlength: 300
        }
      }],
      whatDidntGoWell: [{
        insightId: {
          type: String,
          required: true
        },
        description: {
          type: String,
          required: true,
          maxlength: 500
        },
        category: {
          type: String,
          enum: ['process', 'teamwork', 'technical', 'communication', 'tools', 'environment'],
          required: true
        },
        severity: {
          type: String,
          enum: ['critical', 'high', 'medium', 'low'],
          default: 'medium'
        },
        frequency: {
          type: String,
          enum: ['always', 'often', 'sometimes', 'rarely'],
          default: 'sometimes'
        },
        votes: [{
          teamMemberId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User'
          },
          voteType: {
            type: String,
            enum: ['dot-vote', 'priority-vote'],
            default: 'dot-vote'
          }
        }],
        submittedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        },
        rootCauseAnalysis: {
          type: String,
          maxlength: 500
        },
        potentialSolutions: [String]
      }],
      puzzles: [{
        insightId: {
          type: String,
          required: true
        },
        question: {
          type: String,
          required: true,
          maxlength: 300
        },
        context: {
          type: String,
          maxlength: 500
        },
        category: {
          type: String,
          enum: ['process', 'technical', 'team-dynamics', 'external-factors', 'tools'],
          required: true
        },
        submittedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        },
        discussionNotes: {
          type: String,
          maxlength: 1000
        },
        resolutionStatus: {
          type: String,
          enum: ['open', 'exploring', 'resolved', 'parked'],
          default: 'open'
        }
      }],
      patterns: [{
        patternType: {
          type: String,
          enum: ['recurring-issue', 'positive-trend', 'improvement-opportunity', 'team-strength'],
          required: true
        },
        description: {
          type: String,
          required: true,
          maxlength: 500
        },
        frequency: String,
        impact: {
          type: String,
          enum: ['high', 'medium', 'low'],
          default: 'medium'
        },
        relatedInsights: [String], // References to insight IDs
        actionRequired: {
          type: Boolean,
          default: false
        }
      }]
    },

    // Phase 4: Decide What to Do
    decideWhatToDo: {
      improvementActions: [{
        actionId: {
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
          enum: ['process-improvement', 'team-building', 'technical-improvement', 'communication', 'tools', 'environment'],
          required: true
        },
        priority: {
          type: String,
          enum: ['urgent', 'high', 'medium', 'low'],
          required: true
        },
        effort: {
          type: String,
          enum: ['low', 'medium', 'high'],
          required: true
        },
        impact: {
          type: String,
          enum: ['low', 'medium', 'high'],
          required: true
        },
        assignedTo: [{
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        }],
        dueDate: Date,
        successCriteria: {
          type: String,
          required: true,
          maxlength: 500
        },
        status: {
          type: String,
          enum: ['open', 'in-progress', 'completed', 'cancelled', 'deferred'],
          default: 'open'
        },
        relatedInsights: [String], // References to insight IDs
        votes: [{
          teamMemberId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User'
          },
          voteCount: {
            type: Number,
            default: 1
          }
        }],
        estimatedCompletionSprint: Number
      }],
      experiments: [{
        experimentId: {
          type: String,
          required: true
        },
        hypothesis: {
          type: String,
          required: true,
          maxlength: 500
        },
        procedure: {
          type: String,
          required: true,
          maxlength: 1000
        },
        successMetrics: [String],
        duration: {
          type: String,
          enum: ['one-sprint', 'two-sprints', 'one-month', 'ongoing'],
          required: true
        },
        assignedTo: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        },
        status: {
          type: String,
          enum: ['planned', 'running', 'completed', 'failed', 'cancelled'],
          default: 'planned'
        },
        results: {
          type: String,
          maxlength: 1000
        }
      }],
      commitments: [{
        commitment: {
          type: String,
          required: true,
          maxlength: 300
        },
        teamMemberId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        },
        targetDate: Date,
        fulfilled: {
          type: Boolean,
          default: false
        },
        notes: String
      }]
    },

    // Phase 5: Close the Retrospective
    closeRetrospective: {
      summaryOfActions: {
        type: String,
        maxlength: 1000
      },
      teamSentiment: {
        averageRating: {
          type: Number,
          min: 1,
          max: 10,
          default: 5
        },
        sentimentRatings: [{
          teamMemberId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User'
          },
          rating: {
            type: Number,
            min: 1,
            max: 10,
            required: true
          },
          feedback: String
        }]
      },
      retrospectiveRating: {
        averageRating: {
          type: Number,
          min: 1,
          max: 5,
          default: 3
        },
        ratings: [{
          teamMemberId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User'
          },
          rating: {
            type: Number,
            min: 1,
            max: 5,
            required: true
          },
          improvementSuggestions: String
        }]
      },
      appreciations: [{
        from: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        },
        to: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        },
        message: {
          type: String,
          required: true,
          maxlength: 300
        },
        category: {
          type: String,
          enum: ['collaboration', 'technical-skill', 'leadership', 'problem-solving', 'communication', 'support'],
          required: true
        }
      }],
      nextSteps: {
        nextRetrospectiveDate: Date,
        followUpMeetings: [{
          purpose: String,
          scheduledDate: Date,
          attendees: [{
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User'
          }]
        }],
        processChanges: [String]
      }
    }
  },

  // Meeting Facilitation and Quality
  facilitation: {
    facilitatorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    facilitationTechniques: [{
      technique: {
        type: String,
        enum: ['mad-sad-glad', 'start-stop-continue', 'what-went-well', 'lean-coffee', 'fishbone-diagram', 'five-whys', 'dot-voting', 'fist-of-five'],
        required: true
      },
      phase: {
        type: String,
        enum: ['set-stage', 'gather-data', 'generate-insights', 'decide-actions', 'close'],
        required: true
      },
      duration: Number, // minutes
      effectiveness: {
        type: Number,
        min: 1,
        max: 5,
        default: 3
      }
    }],
    participationMetrics: {
      totalSpeakingTime: Number,
      participationBalance: {
        type: Number,
        min: 0,
        max: 1,
        default: 0.5
      },
      quietMembers: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }],
      dominantSpeakers: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }]
    },
    facilitation: {
      timeManagement: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      engagementLevel: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      conflictResolution: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      facilitationNotes: String
    }
  },

  // Retrospective Effectiveness and Outcomes
  effectiveness: {
    actionItemsFromPreviousRetro: [{
      actionId: String,
      status: {
        type: String,
        enum: ['completed', 'in-progress', 'not-started', 'cancelled'],
        required: true
      },
      completionPercentage: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      },
      blockers: [String],
      outcomes: String
    }],
    improvementTrends: {
      processMaturity: {
        type: Number,
        min: 1,
        max: 5,
        default: 3
      },
      teamCoheation: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      technicalPractices: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      communicationQuality: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      }
    },
    outcomes: {
      actionItemsCreated: {
        type: Number,
        default: 0
      },
      experimentsPlanned: {
        type: Number,
        default: 0
      },
      teamCommitments: {
        type: Number,
        default: 0
      },
      processChanges: {
        type: Number,
        default: 0
      },
      satisfactionImprovement: {
        type: Number,
        min: -10,
        max: 10,
        default: 0
      }
    }
  },

  // SCRUM Ceremony Compliance
  scrumCompliance: {
    timeboxRespected: {
      type: Boolean,
      default: true
    },
    developmentTeamOnly: {
      type: Boolean,
      default: true
    },
    facilitatedByScrumMaster: {
      type: Boolean,
      default: true
    },
    actionItemsIdentified: {
      type: Boolean,
      default: false
    },
    continuousImprovementFocus: {
      type: Boolean,
      default: false
    },
    complianceScore: {
      type: Number,
      min: 0,
      max: 100,
      default: 0
    },
    complianceNotes: String
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for performance
sprintRetrospectiveSchema.index({ sprint: 1, status: 1 });
sprintRetrospectiveSchema.index({ project: 1, 'meetingSchedule.scheduledDate': 1 });
sprintRetrospectiveSchema.index({ 'participants.scrumMaster': 1 });
sprintRetrospectiveSchema.index({ 'participants.developmentTeam': 1 });
sprintRetrospectiveSchema.index({ createdAt: -1 });

// Virtual for meeting duration in hours
sprintRetrospectiveSchema.virtual('meetingDurationHours').get(function() {
  return this.timeboxing.actualDuration ? (this.timeboxing.actualDuration / 60).toFixed(1) : 0;
});

// Virtual for team participation rate
sprintRetrospectiveSchema.virtual('teamParticipationRate').get(function() {
  if (!this.participants.developmentTeam.length) return 0;
  const attended = this.participants.attendees.filter(a => a.role === 'developer').length;
  return ((attended / this.participants.developmentTeam.length) * 100).toFixed(1);
});

// Virtual for action items summary
sprintRetrospectiveSchema.virtual('actionItemsSummary').get(function() {
  if (!this.retrospectiveStructure?.decideWhatToDo?.improvementActions) return { total: 0 };
  
  const actions = this.retrospectiveStructure.decideWhatToDo.improvementActions;
  const summary = {
    total: actions.length,
    byPriority: {},
    byStatus: {},
    byCategory: {}
  };
  
  actions.forEach(action => {
    summary.byPriority[action.priority] = (summary.byPriority[action.priority] || 0) + 1;
    summary.byStatus[action.status] = (summary.byStatus[action.status] || 0) + 1;
    summary.byCategory[action.category] = (summary.byCategory[action.category] || 0) + 1;
  });
  
  return summary;
});

// Pre-save middleware to calculate metrics
sprintRetrospectiveSchema.pre('save', function(next) {
  // Calculate timebox compliance
  if (this.timeboxing.actualDuration && this.timeboxing.targetDuration) {
    if (this.timeboxing.actualDuration > this.timeboxing.targetDuration) {
      this.timeboxing.timeboxCompliance = 'overtime';
    } else if (this.timeboxing.actualDuration < this.timeboxing.targetDuration * 0.8) {
      this.timeboxing.timeboxCompliance = 'under-time';
    } else {
      this.timeboxing.timeboxCompliance = 'on-time';
    }
  }
  
  // Calculate action items created
  if (this.retrospectiveStructure?.decideWhatToDo?.improvementActions) {
    this.effectiveness.outcomes.actionItemsCreated = this.retrospectiveStructure.decideWhatToDo.improvementActions.length;
  }
  
  // Calculate experiments planned
  if (this.retrospectiveStructure?.decideWhatToDo?.experiments) {
    this.effectiveness.outcomes.experimentsPlanned = this.retrospectiveStructure.decideWhatToDo.experiments.length;
  }
  
  // Calculate team commitments
  if (this.retrospectiveStructure?.decideWhatToDo?.commitments) {
    this.effectiveness.outcomes.teamCommitments = this.retrospectiveStructure.decideWhatToDo.commitments.length;
  }
  
  // Calculate SCRUM compliance score
  let complianceScore = 0;
  if (this.scrumCompliance.timeboxRespected) complianceScore += 20;
  if (this.scrumCompliance.developmentTeamOnly) complianceScore += 20;
  if (this.scrumCompliance.facilitatedByScrumMaster) complianceScore += 20;
  if (this.scrumCompliance.actionItemsIdentified) complianceScore += 20;
  if (this.scrumCompliance.continuousImprovementFocus) complianceScore += 20;
  
  this.scrumCompliance.complianceScore = complianceScore;
  
  next();
});

// Instance methods
sprintRetrospectiveSchema.methods.startRetrospective = function() {
  this.status = 'in-progress';
  this.timeboxing.actualStartTime = new Date();
  return this.save();
};

sprintRetrospectiveSchema.methods.endRetrospective = function() {
  this.status = 'completed';
  this.timeboxing.actualEndTime = new Date();
  
  if (this.timeboxing.actualStartTime) {
    const duration = (this.timeboxing.actualEndTime - this.timeboxing.actualStartTime) / (1000 * 60); // minutes
    this.timeboxing.actualDuration = Math.round(duration);
  }
  
  return this.save();
};

sprintRetrospectiveSchema.methods.addTimerIntervention = function(type, action, notes) {
  this.timeboxing.timerInterventions.push({
    type,
    action,
    facilitatorNotes: notes
  });
  return this.save();
};

sprintRetrospectiveSchema.methods.addInsight = function(phase, insight) {
  if (!this.retrospectiveStructure.generateInsights[phase]) {
    this.retrospectiveStructure.generateInsights[phase] = [];
  }
  this.retrospectiveStructure.generateInsights[phase].push(insight);
  return this.save();
};

sprintRetrospectiveSchema.methods.addImprovementAction = function(actionData) {
  if (!this.retrospectiveStructure.decideWhatToDo.improvementActions) {
    this.retrospectiveStructure.decideWhatToDo.improvementActions = [];
  }
  this.retrospectiveStructure.decideWhatToDo.improvementActions.push(actionData);
  this.scrumCompliance.actionItemsIdentified = true;
  return this.save();
};

// Static methods
sprintRetrospectiveSchema.statics.getUpcomingRetrospectives = function(projectId, days = 7) {
  const endDate = new Date();
  endDate.setDate(endDate.getDate() + days);
  
  return this.find({
    project: projectId,
    status: 'scheduled',
    'meetingSchedule.scheduledDate': {
      $gte: new Date(),
      $lte: endDate
    }
  }).populate('sprint participants.scrumMaster participants.developmentTeam');
};

sprintRetrospectiveSchema.statics.getRetrospectiveMetrics = function(projectId, sprintId) {
  const match = { project: projectId };
  if (sprintId) match.sprint = sprintId;
  
  return this.aggregate([
    { $match: match },
    {
      $group: {
        _id: null,
        avgActionItems: { $avg: '$effectiveness.outcomes.actionItemsCreated' },
        avgTeamSentiment: { $avg: '$retrospectiveStructure.closeRetrospective.teamSentiment.averageRating' },
        avgRetrospectiveRating: { $avg: '$retrospectiveStructure.closeRetrospective.retrospectiveRating.averageRating' },
        timeboxComplianceRate: {
          $avg: {
            $cond: [{ $eq: ['$timeboxing.timeboxCompliance', 'on-time'] }, 1, 0]
          }
        },
        totalRetrospectives: { $sum: 1 },
        avgComplianceScore: { $avg: '$scrumCompliance.complianceScore' }
      }
    }
  ]);
};

module.exports = mongoose.model('SprintRetrospective', sprintRetrospectiveSchema);