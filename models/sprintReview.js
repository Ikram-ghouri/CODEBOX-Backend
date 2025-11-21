const mongoose = require('mongoose');

// SCRUM Sprint Review Model
// Implements timeboxed Sprint Review meetings with stakeholder feedback and Product Backlog adaptation

const sprintReviewSchema = new mongoose.Schema({
  // Core Sprint Review Information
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
      max: 480, // Maximum 8 hours
      default: function() {
        // SCRUM guideline: 1 hour per week of Sprint duration
        const sprintDuration = this.sprint?.duration || 4; // weeks
        return Math.min(sprintDuration * 60, 240); // Max 4 hours for 4-week Sprint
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
  
  // Sprint Review Participants
  participants: {
    productOwner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    scrumMaster: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    developmentTeam: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }],
    stakeholders: [{
      stakeholderId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      stakeholderType: {
        type: String,
        enum: ['customer', 'user', 'sponsor', 'management', 'business-analyst', 'subject-matter-expert', 'end-user', 'external-partner'],
        required: true
      },
      invitationStatus: {
        type: String,
        enum: ['invited', 'accepted', 'declined', 'tentative'],
        default: 'invited'
      },
      attendanceStatus: {
        type: String,
        enum: ['present', 'absent', 'late', 'left-early'],
        default: 'present'
      },
      stakeholderInfluence: {
        type: String,
        enum: ['high', 'medium', 'low'],
        default: 'medium'
      }
    }],
    attendees: [{
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      role: {
        type: String,
        enum: ['product-owner', 'scrum-master', 'developer', 'stakeholder', 'observer']
      },
      joinTime: Date,
      leaveTime: Date,
      participationLevel: {
        type: String,
        enum: ['active', 'passive', 'observer'],
        default: 'active'
      }
    }]
  },

  // Sprint Review Timeboxing Management
  timeboxing: {
    targetDuration: {
      type: Number,
      required: true,
      default: 240 // 4 hours for 4-week Sprint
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
      productIncrementDemo: {
        allocatedTime: {
          type: Number,
          default: 120 // 2 hours for demo
        },
        actualTime: Number
      },
      stakeholderFeedback: {
        allocatedTime: {
          type: Number,
          default: 60 // 1 hour for feedback
        },
        actualTime: Number
      },
      productBacklogAdaptation: {
        allocatedTime: {
          type: Number,
          default: 60 // 1 hour for adaptation
        },
        actualTime: Number
      }
    }
  },

  // Product Increment Demonstration
  productIncrement: {
    sprintGoalAchievement: {
      type: String,
      enum: ['fully-achieved', 'partially-achieved', 'not-achieved'],
      required: function() { return this.status === 'completed'; }
    },
    completedUserStories: [{
      userStoryId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Task' // Assuming user stories are stored as tasks
      },
      demonstrationOrder: Number,
      demonstrationTime: Number, // minutes spent demonstrating
      stakeholderReaction: {
        type: String,
        enum: ['very-positive', 'positive', 'neutral', 'negative', 'very-negative']
      },
      demonstrationNotes: String,
      acceptanceCriteriaMet: {
        type: Boolean,
        default: true
      }
    }],
    undoneWork: [{
      userStoryId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Task'
      },
      reasonNotCompleted: {
        type: String,
        enum: ['technical-complexity', 'external-dependency', 'requirement-change', 'resource-constraint', 'time-constraint', 'quality-issue']
      },
      impactOnSprintGoal: {
        type: String,
        enum: ['critical', 'significant', 'minor', 'none']
      },
      proposedAction: {
        type: String,
        enum: ['carry-to-next-sprint', 'return-to-backlog', 'modify-requirements', 'remove-from-scope']
      }
    }],
    technicalDebt: {
      newDebtIdentified: [{
        category: {
          type: String,
          enum: ['code-quality', 'architecture', 'documentation', 'testing', 'performance', 'security']
        },
        severity: {
          type: String,
          enum: ['low', 'medium', 'high', 'critical']
        },
        description: String,
        estimatedEffort: Number // story points or hours
      }],
      debtReduced: [{
        category: String,
        effortSpent: Number,
        impactOnQuality: String
      }]
    }
  },

  // Stakeholder Feedback Collection
  stakeholderFeedback: [{
    stakeholderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    feedbackType: {
      type: String,
      enum: ['product-feedback', 'feature-request', 'improvement-suggestion', 'concern', 'compliment', 'market-insight'],
      required: true
    },
    feedbackCategory: {
      type: String,
      enum: ['usability', 'functionality', 'performance', 'design', 'business-value', 'market-fit', 'user-experience'],
      required: true
    },
    feedbackText: {
      type: String,
      required: true,
      maxlength: 1000
    },
    priority: {
      type: String,
      enum: ['high', 'medium', 'low'],
      default: 'medium'
    },
    businessValue: {
      type: String,
      enum: ['very-high', 'high', 'medium', 'low', 'very-low'],
      default: 'medium'
    },
    userStoryImpacted: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Task'
    }],
    actionRequired: {
      type: String,
      enum: ['immediate', 'next-sprint', 'future-release', 'product-backlog', 'no-action'],
      default: 'product-backlog'
    },
    productOwnerResponse: String,
    feedbackStatus: {
      type: String,
      enum: ['new', 'acknowledged', 'analyzed', 'incorporated', 'rejected', 'deferred'],
      default: 'new'
    },
    estimatedEffort: Number, // story points
    potentialROI: Number // estimated return on investment
  }],

  // Product Backlog Adaptation
  productBacklogAdaptation: {
    backlogChanges: [{
      changeType: {
        type: String,
        enum: ['new-item-added', 'item-modified', 'item-removed', 'priority-changed', 'estimate-updated'],
        required: true
      },
      itemId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Task'
      },
      previousState: mongoose.Schema.Types.Mixed, // Store the previous state
      newState: mongoose.Schema.Types.Mixed, // Store the new state
      changeReason: {
        type: String,
        enum: ['stakeholder-feedback', 'market-change', 'technical-discovery', 'business-priority', 'user-need'],
        required: true
      },
      stakeholderRequesterId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      estimatedImpact: {
        type: String,
        enum: ['high', 'medium', 'low']
      }
    }],
    newUserStories: [{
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
      acceptanceCriteria: [String],
      businessValue: {
        type: String,
        enum: ['very-high', 'high', 'medium', 'low', 'very-low'],
        required: true
      },
      estimatedEffort: Number, // story points
      proposedPriority: {
        type: String,
        enum: ['must-have', 'should-have', 'could-have', 'wont-have'],
        default: 'should-have'
      },
      stakeholderOrigin: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      needsRefinement: {
        type: Boolean,
        default: true
      }
    }],
    priorityChanges: [{
      itemId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Task'
      },
      previousPriority: Number,
      newPriority: Number,
      changeJustification: String,
      stakeholderConsensus: {
        type: Boolean,
        default: false
      }
    }]
  },

  // Meeting Effectiveness and Quality
  meetingQuality: {
    preparation: {
      productIncrementReady: {
        type: Boolean,
        default: false
      },
      stakeholdersNotified: {
        type: Boolean,
        default: false
      },
      demoEnvironmentPrepared: {
        type: Boolean,
        default: false
      },
      feedbackMechanismReady: {
        type: Boolean,
        default: false
      }
    },
    facilitation: {
      facilitatorId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      structureFollowed: {
        type: Boolean,
        default: true
      },
      timeManagementScore: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      stakeholderEngagement: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      facilitationNotes: String
    },
    outcomes: {
      valueDelivered: {
        type: String,
        enum: ['exceeded-expectations', 'met-expectations', 'below-expectations', 'failed-to-deliver'],
        required: function() { return this.status === 'completed'; }
      },
      stakeholderSatisfaction: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      feedbackQuality: {
        type: String,
        enum: ['highly-actionable', 'actionable', 'somewhat-actionable', 'not-actionable'],
        default: 'actionable'
      },
      productBacklogImprovement: {
        type: Boolean,
        default: false
      },
      marketInsightsGained: {
        type: Boolean,
        default: false
      }
    }
  },

  // Sprint Review Metrics and KPIs
  reviewMetrics: {
    completionPercentage: {
      type: Number,
      min: 0,
      max: 100,
      default: 0
    },
    velocityAchieved: Number, // story points completed
    burnupChart: [{
      date: Date,
      scopeCompleted: Number,
      totalScope: Number
    }],
    stakeholderMetrics: {
      totalInvited: {
        type: Number,
        default: 0
      },
      totalAttended: {
        type: Number,
        default: 0
      },
      attendanceRate: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      },
      averageFeedbackScore: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      }
    },
    valueMetrics: {
      businessValueDelivered: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      userSatisfactionScore: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      marketFeedbackScore: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      }
    }
  },

  // Follow-up Actions and Next Steps
  actionItems: [{
    actionId: {
      type: String,
      required: true,
      unique: true
    },
    description: {
      type: String,
      required: true,
      maxlength: 500
    },
    category: {
      type: String,
      enum: ['product-backlog-update', 'stakeholder-follow-up', 'technical-improvement', 'process-improvement', 'market-research'],
      required: true
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    dueDate: Date,
    priority: {
      type: String,
      enum: ['urgent', 'high', 'medium', 'low'],
      default: 'medium'
    },
    status: {
      type: String,
      enum: ['open', 'in-progress', 'completed', 'cancelled'],
      default: 'open'
    },
    completionDate: Date,
    completionNotes: String
  }],

  // SCRUM Ceremony Compliance
  scrumCompliance: {
    timeboxRespected: {
      type: Boolean,
      default: true
    },
    allParticipantsPresent: {
      type: Boolean,
      default: false
    },
    productIncrementDemonstrated: {
      type: Boolean,
      default: false
    },
    stakeholderFeedbackCollected: {
      type: Boolean,
      default: false
    },
    productBacklogAdapted: {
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
sprintReviewSchema.index({ sprint: 1, status: 1 });
sprintReviewSchema.index({ project: 1, 'meetingSchedule.scheduledDate': 1 });
sprintReviewSchema.index({ 'participants.productOwner': 1 });
sprintReviewSchema.index({ 'participants.stakeholders.stakeholderId': 1 });
sprintReviewSchema.index({ createdAt: -1 });

// Virtual for meeting duration in hours
sprintReviewSchema.virtual('meetingDurationHours').get(function() {
  return this.timeboxing.actualDuration ? (this.timeboxing.actualDuration / 60).toFixed(1) : 0;
});

// Virtual for stakeholder attendance rate
sprintReviewSchema.virtual('stakeholderAttendanceRate').get(function() {
  if (!this.participants.stakeholders.length) return 0;
  const attended = this.participants.stakeholders.filter(s => s.attendanceStatus === 'present').length;
  return ((attended / this.participants.stakeholders.length) * 100).toFixed(1);
});

// Virtual for feedback summary
sprintReviewSchema.virtual('feedbackSummary').get(function() {
  if (!this.stakeholderFeedback.length) return { total: 0 };
  
  const summary = {
    total: this.stakeholderFeedback.length,
    byType: {},
    byPriority: {},
    averageBusinessValue: 0
  };
  
  this.stakeholderFeedback.forEach(feedback => {
    summary.byType[feedback.feedbackType] = (summary.byType[feedback.feedbackType] || 0) + 1;
    summary.byPriority[feedback.priority] = (summary.byPriority[feedback.priority] || 0) + 1;
  });
  
  return summary;
});

// Pre-save middleware to calculate metrics
sprintReviewSchema.pre('save', function(next) {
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
  
  // Calculate completion percentage
  if (this.productIncrement.completedUserStories.length || this.productIncrement.undoneWork.length) {
    const total = this.productIncrement.completedUserStories.length + this.productIncrement.undoneWork.length;
    this.reviewMetrics.completionPercentage = Math.round((this.productIncrement.completedUserStories.length / total) * 100);
  }
  
  // Calculate stakeholder metrics
  if (this.participants.stakeholders.length) {
    this.reviewMetrics.stakeholderMetrics.totalInvited = this.participants.stakeholders.length;
    this.reviewMetrics.stakeholderMetrics.totalAttended = this.participants.stakeholders.filter(s => s.attendanceStatus === 'present').length;
    this.reviewMetrics.stakeholderMetrics.attendanceRate = Math.round((this.reviewMetrics.stakeholderMetrics.totalAttended / this.reviewMetrics.stakeholderMetrics.totalInvited) * 100);
  }
  
  // Calculate SCRUM compliance score
  let complianceScore = 0;
  if (this.scrumCompliance.timeboxRespected) complianceScore += 20;
  if (this.scrumCompliance.productIncrementDemonstrated) complianceScore += 30;
  if (this.scrumCompliance.stakeholderFeedbackCollected) complianceScore += 25;
  if (this.scrumCompliance.productBacklogAdapted) complianceScore += 25;
  
  this.scrumCompliance.complianceScore = complianceScore;
  
  next();
});

// Instance methods
sprintReviewSchema.methods.startReview = function() {
  this.status = 'in-progress';
  this.timeboxing.actualStartTime = new Date();
  return this.save();
};

sprintReviewSchema.methods.endReview = function() {
  this.status = 'completed';
  this.timeboxing.actualEndTime = new Date();
  
  if (this.timeboxing.actualStartTime) {
    const duration = (this.timeboxing.actualEndTime - this.timeboxing.actualStartTime) / (1000 * 60); // minutes
    this.timeboxing.actualDuration = Math.round(duration);
  }
  
  return this.save();
};

sprintReviewSchema.methods.addTimerIntervention = function(type, action, notes) {
  this.timeboxing.timerInterventions.push({
    type,
    action,
    facilitatorNotes: notes
  });
  return this.save();
};

sprintReviewSchema.methods.addStakeholderFeedback = function(stakeholderId, feedbackData) {
  this.stakeholderFeedback.push({
    stakeholderId,
    ...feedbackData
  });
  return this.save();
};

sprintReviewSchema.methods.adaptProductBacklog = function(changes) {
  this.productBacklogAdaptation.backlogChanges.push(...changes);
  this.scrumCompliance.productBacklogAdapted = true;
  return this.save();
};

// Static methods
sprintReviewSchema.statics.getUpcomingReviews = function(projectId, days = 7) {
  const endDate = new Date();
  endDate.setDate(endDate.getDate() + days);
  
  return this.find({
    project: projectId,
    status: 'scheduled',
    'meetingSchedule.scheduledDate': {
      $gte: new Date(),
      $lte: endDate
    }
  }).populate('sprint participants.productOwner participants.scrumMaster participants.developmentTeam');
};

sprintReviewSchema.statics.getReviewMetrics = function(projectId, sprintId) {
  const match = { project: projectId };
  if (sprintId) match.sprint = sprintId;
  
  return this.aggregate([
    { $match: match },
    {
      $group: {
        _id: null,
        avgCompletionRate: { $avg: '$reviewMetrics.completionPercentage' },
        avgStakeholderSatisfaction: { $avg: '$meetingQuality.outcomes.stakeholderSatisfaction' },
        avgAttendanceRate: { $avg: '$reviewMetrics.stakeholderMetrics.attendanceRate' },
        timeboxComplianceRate: {
          $avg: {
            $cond: [{ $eq: ['$timeboxing.timeboxCompliance', 'on-time'] }, 1, 0]
          }
        },
        totalReviews: { $sum: 1 },
        avgComplianceScore: { $avg: '$scrumCompliance.complianceScore' }
      }
    }
  ]);
};

module.exports = mongoose.model('SprintReview', sprintReviewSchema);