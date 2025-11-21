const mongoose = require('mongoose');

// Daily Scrum Schema - SCRUM-compliant 15-minute timeboxed meetings
const dailyScrumSchema = new mongoose.Schema({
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
  
  // Meeting Schedule
  meetingSchedule: {
    scheduledDate: {
      type: Date,
      required: true,
      index: true
    },
    scheduledTime: {
      type: String, // HH:MM format
      required: true
    },
    timeZone: {
      type: String,
      required: true,
      default: 'UTC'
    },
    duration: {
      type: Number,
      required: true,
      default: 15, // minutes
      max: 15 // SCRUM guideline: max 15 minutes
    },
    location: {
      type: String,
      enum: ['physical', 'virtual', 'hybrid'],
      default: 'virtual'
    },
    meetingLink: String,
    physicalLocation: String
  },

  // Development Team Participation
  developmentTeam: {
    scrumMaster: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    teamMembers: [{
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
      },
      role: {
        type: String,
        enum: ['developer', 'senior-developer', 'lead-developer', 'architect', 'qa-engineer', 'devops-engineer'],
        required: true
      },
      attendance: {
        type: String,
        enum: ['present', 'absent', 'late', 'left-early'],
        default: 'absent'
      },
      joinTime: Date,
      leaveTime: Date,
      speakingTime: {
        type: Number, // seconds
        default: 0
      },
      impedimentsRaised: Number,
      commitmentsMade: Number
    }],
    
    // Optional Observers (Product Owner, Stakeholders)
    observers: [{
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      role: {
        type: String,
        enum: ['product-owner', 'stakeholder', 'manager']
      },
      purpose: String, // Why they're observing
      joinTime: Date,
      leaveTime: Date
    }]
  },

  // Meeting Structure (SCRUM Three Questions)
  meetingStructure: {
    // What did you do yesterday?
    yesterdayUpdates: [{
      teamMemberId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
      },
      accomplishments: [{
        taskId: mongoose.Schema.Types.ObjectId,
        taskTitle: String,
        status: {
          type: String,
          enum: ['completed', 'in-progress', 'blocked', 'testing']
        },
        timeSpent: Number, // hours
        notes: String
      }],
      challenges: [String],
      learnings: [String],
      speakingDuration: Number // seconds
    }],

    // What will you do today?
    todayPlans: [{
      teamMemberId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
      },
      plannedTasks: [{
        taskId: mongoose.Schema.Types.ObjectId,
        taskTitle: String,
        priority: {
          type: String,
          enum: ['high', 'medium', 'low'],
          default: 'medium'
        },
        estimatedTime: Number, // hours
        dependencies: [String],
        riskFactors: [String]
      }],
      goals: [String],
      collaborationNeeds: [{
        withMember: mongoose.Schema.Types.ObjectId,
        purpose: String,
        urgency: {
          type: String,
          enum: ['urgent', 'today', 'this-week']
        }
      }],
      speakingDuration: Number // seconds
    }],

    // What impediments are in your way?
    impediments: [{
      raisedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
      },
      impedimentId: {
        type: String,
        required: true,
        unique: true
      },
      title: {
        type: String,
        required: true,
        maxlength: 100
      },
      description: {
        type: String,
        required: true,
        maxlength: 500
      },
      category: {
        type: String,
        enum: ['technical', 'resource', 'external-dependency', 'process', 'knowledge', 'tool', 'environment', 'communication'],
        required: true
      },
      severity: {
        type: String,
        enum: ['blocking', 'high', 'medium', 'low'],
        required: true
      },
      impact: {
        type: String,
        enum: ['sprint-goal-risk', 'delay-risk', 'quality-risk', 'team-morale', 'minor'],
        required: true
      },
      affectedTasks: [mongoose.Schema.Types.ObjectId],
      affectedTeamMembers: [mongoose.Schema.Types.ObjectId],
      estimatedResolutionTime: String,
      actionRequired: {
        type: String,
        enum: ['scrum-master', 'product-owner', 'external-team', 'management', 'team-internal'],
        required: true
      },
      assignedTo: mongoose.Schema.Types.ObjectId,
      targetResolution: Date,
      status: {
        type: String,
        enum: ['new', 'in-progress', 'escalated', 'resolved', 'closed'],
        default: 'new'
      },
      resolutionNotes: String,
      resolvedDate: Date
    }]
  },

  // Timebox Management
  timeboxing: {
    actualStartTime: Date,
    actualEndTime: Date,
    actualDuration: Number, // minutes
    timeboxCompliance: {
      type: String,
      enum: ['under-time', 'on-time', 'overtime'],
      default: 'on-time'
    },
    overtimeReason: String,
    
    // Time allocation tracking
    timeAllocation: {
      yesterdayUpdates: Number, // seconds
      todayPlans: Number, // seconds
      impedimentDiscussion: Number, // seconds
      teamCoordination: Number, // seconds
      scrumMasterFacilitation: Number, // seconds
      observerQuestions: Number, // seconds
      offTopicDiscussion: Number // seconds
    },
    
    // Individual speaking time tracking
    memberSpeakingTime: [{
      memberId: mongoose.Schema.Types.ObjectId,
      totalTime: Number, // seconds
      averagePerUpdate: Number, // seconds
      compliance: {
        type: String,
        enum: ['concise', 'appropriate', 'verbose', 'silent']
      }
    }],
    
    // Timer warnings and interventions
    timerInterventions: [{
      timestamp: Date,
      type: {
        type: String,
        enum: ['5-minute-warning', '2-minute-warning', '1-minute-warning', 'time-up', 'overtime-alert']
      },
      memberWarned: mongoose.Schema.Types.ObjectId,
      action: {
        type: String,
        enum: ['warning-given', 'topic-deferred', 'meeting-extended', 'discussion-stopped']
      },
      facilitatorNotes: String
    }]
  },

  // Meeting Effectiveness
  meetingEffectiveness: {
    // Team Synchronization Score
    synchronizationScore: {
      type: Number,
      min: 1,
      max: 10,
      default: 5
    },
    
    // Key Effectiveness Indicators
    effectivenessIndicators: {
      allMembersParticipated: Boolean,
      impedimentsIdentified: Boolean,
      coordinationAchieved: Boolean,
      sprintGoalAlignment: Boolean,
      timeboxRespected: Boolean,
      actionItemsCreated: Boolean
    },
    
    // Team Feedback
    teamFeedback: [{
      memberId: mongoose.Schema.Types.ObjectId,
      rating: {
        type: Number,
        min: 1,
        max: 5
      },
      feedback: String,
      suggestions: [String]
    }],
    
    // Scrum Master Assessment
    scrumMasterAssessment: {
      facilitationQuality: {
        type: String,
        enum: ['excellent', 'good', 'fair', 'needs-improvement']
      },
      timeManagement: {
        type: String,
        enum: ['excellent', 'good', 'fair', 'needs-improvement']
      },
      impedimentHandling: {
        type: String,
        enum: ['excellent', 'good', 'fair', 'needs-improvement']
      },
      teamEngagement: {
        type: String,
        enum: ['excellent', 'good', 'fair', 'needs-improvement']
      },
      notes: String,
      improvementActions: [String]
    }
  },

  // Sprint Progress Context
  sprintContext: {
    sprintDay: {
      type: Number,
      required: true,
      min: 1
    },
    remainingDays: {
      type: Number,
      required: true,
      min: 0
    },
    burndownSnapshot: {
      remainingStoryPoints: Number,
      completedStoryPoints: Number,
      burndownRate: Number,
      onTrack: Boolean,
      projectedCompletion: Number // percentage
    },
    sprintGoalProgress: {
      status: {
        type: String,
        enum: ['on-track', 'at-risk', 'off-track', 'achieved']
      },
      progressPercentage: Number,
      remainingWork: [String],
      risks: [String]
    }
  },

  // Action Items and Follow-ups
  actionItems: [{
    id: {
      type: String,
      required: true
    },
    description: {
      type: String,
      required: true,
      maxlength: 200
    },
    assignee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    category: {
      type: String,
      enum: ['impediment-removal', 'coordination', 'clarification', 'escalation', 'follow-up'],
      required: true
    },
    priority: {
      type: String,
      enum: ['urgent', 'high', 'medium', 'low'],
      default: 'medium'
    },
    dueDate: Date,
    status: {
      type: String,
      enum: ['open', 'in-progress', 'completed', 'deferred', 'cancelled'],
      default: 'open'
    },
    createdDuring: {
      type: String,
      enum: ['yesterday-updates', 'today-plans', 'impediments', 'coordination']
    },
    resolutionNotes: String,
    completedDate: Date
  }],

  // Meeting Artifacts
  artifacts: {
    meetingNotes: String,
    keyDecisions: [String],
    deferredTopics: [{
      topic: String,
      reason: String,
      scheduledFor: Date,
      assignedTo: mongoose.Schema.Types.ObjectId
    }],
    collaborationAgreements: [{
      participants: [mongoose.Schema.Types.ObjectId],
      agreement: String,
      timeline: String
    }],
    escalations: [{
      issue: String,
      escalatedTo: {
        type: String,
        enum: ['product-owner', 'management', 'external-team', 'tech-lead']
      },
      urgency: {
        type: String,
        enum: ['immediate', 'today', 'this-week']
      },
      status: {
        type: String,
        enum: ['pending', 'in-progress', 'resolved'],
        default: 'pending'
      }
    }]
  },

  // Recurring Meeting Pattern
  recurringPattern: {
    isRecurring: {
      type: Boolean,
      default: true
    },
    frequency: {
      type: String,
      enum: ['daily', 'weekdays-only', 'custom'],
      default: 'weekdays-only'
    },
    daysOfWeek: [{
      type: String,
      enum: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
    }],
    skipDates: [Date], // Holidays, team days off
    autoGenerate: {
      type: Boolean,
      default: true
    }
  },

  // Meeting Status
  status: {
    type: String,
    enum: ['scheduled', 'in-progress', 'completed', 'cancelled', 'rescheduled'],
    default: 'scheduled'
  },
  
  cancellationReason: String,
  rescheduledTo: Date,
  
  // Meta Information
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  
  facilitatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true // Usually Scrum Master
  },

  version: {
    type: Number,
    default: 1
  },
  
  changeLog: [{
    version: Number,
    changes: String,
    changedBy: mongoose.Schema.Types.ObjectId,
    timestamp: {
      type: Date,
      default: Date.now
    }
  }]
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for performance
dailyScrumSchema.index({ sprint: 1, 'meetingSchedule.scheduledDate': 1 });
dailyScrumSchema.index({ project: 1, status: 1 });
dailyScrumSchema.index({ 'developmentTeam.teamMembers.userId': 1 });
dailyScrumSchema.index({ 'meetingSchedule.scheduledDate': 1, status: 1 });
dailyScrumSchema.index({ facilitatedBy: 1 });
dailyScrumSchema.index({ createdAt: -1 });

// Virtual for meeting effectiveness score
dailyScrumSchema.virtual('effectivenessScore').get(function() {
  if (!this.meetingEffectiveness) return 0;
  
  const indicators = this.meetingEffectiveness.effectivenessIndicators;
  if (!indicators) return 0;
  
  const trueCount = Object.values(indicators).filter(value => value === true).length;
  const totalIndicators = Object.keys(indicators).length;
  
  return totalIndicators > 0 ? Math.round((trueCount / totalIndicators) * 100) : 0;
});

// Virtual for timebox compliance score
dailyScrumSchema.virtual('timeboxComplianceScore').get(function() {
  if (!this.timeboxing || !this.timeboxing.actualDuration) return 0;
  
  const actualMinutes = this.timeboxing.actualDuration;
  const targetMinutes = this.meetingSchedule.duration || 15;
  
  if (actualMinutes <= targetMinutes) return 100;
  if (actualMinutes <= targetMinutes * 1.1) return 80; // 10% over
  if (actualMinutes <= targetMinutes * 1.2) return 60; // 20% over
  if (actualMinutes <= targetMinutes * 1.3) return 40; // 30% over
  return 20; // More than 30% over
});

// Virtual for participation score
dailyScrumSchema.virtual('participationScore').get(function() {
  if (!this.developmentTeam || !this.developmentTeam.teamMembers) return 0;
  
  const totalMembers = this.developmentTeam.teamMembers.length;
  const presentMembers = this.developmentTeam.teamMembers.filter(
    member => member.attendance === 'present'
  ).length;
  
  return totalMembers > 0 ? Math.round((presentMembers / totalMembers) * 100) : 0;
});

// Virtual for impediment resolution efficiency
dailyScrumSchema.virtual('impedimentEfficiency').get(function() {
  if (!this.meetingStructure || !this.meetingStructure.impediments) return 100;
  
  const impediments = this.meetingStructure.impediments;
  if (impediments.length === 0) return 100;
  
  const resolvedImpediments = impediments.filter(
    imp => imp.status === 'resolved' || imp.status === 'closed'
  ).length;
  
  return Math.round((resolvedImpediments / impediments.length) * 100);
});

// Methods
dailyScrumSchema.methods.startMeeting = function() {
  this.status = 'in-progress';
  this.timeboxing.actualStartTime = new Date();
  return this.save();
};

dailyScrumSchema.methods.endMeeting = function() {
  const now = new Date();
  this.status = 'completed';
  this.timeboxing.actualEndTime = now;
  
  if (this.timeboxing.actualStartTime) {
    const durationMs = now - this.timeboxing.actualStartTime;
    this.timeboxing.actualDuration = Math.round(durationMs / (1000 * 60)); // minutes
    
    // Determine compliance
    const targetDuration = this.meetingSchedule.duration || 15;
    if (this.timeboxing.actualDuration <= targetDuration) {
      this.timeboxing.timeboxCompliance = 'on-time';
    } else if (this.timeboxing.actualDuration <= targetDuration * 1.1) {
      this.timeboxing.timeboxCompliance = 'overtime';
    } else {
      this.timeboxing.timeboxCompliance = 'overtime';
    }
  }
  
  return this.save();
};

dailyScrumSchema.methods.addImpediment = function(impedimentData) {
  const impedimentId = `IMP-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  
  const impediment = {
    impedimentId,
    ...impedimentData,
    status: 'new'
  };
  
  this.meetingStructure.impediments.push(impediment);
  return this.save();
};

dailyScrumSchema.methods.recordTimerIntervention = function(interventionData) {
  this.timeboxing.timerInterventions.push({
    timestamp: new Date(),
    ...interventionData
  });
  return this.save();
};

dailyScrumSchema.methods.updateMemberSpeakingTime = function(memberId, additionalSeconds) {
  const member = this.developmentTeam.teamMembers.find(
    m => m.userId.toString() === memberId.toString()
  );
  
  if (member) {
    member.speakingTime = (member.speakingTime || 0) + additionalSeconds;
  }
  
  // Update timebox tracking
  if (!this.timeboxing.memberSpeakingTime) {
    this.timeboxing.memberSpeakingTime = [];
  }
  
  let memberTime = this.timeboxing.memberSpeakingTime.find(
    mt => mt.memberId.toString() === memberId.toString()
  );
  
  if (!memberTime) {
    memberTime = {
      memberId,
      totalTime: 0,
      averagePerUpdate: 0,
      compliance: 'appropriate'
    };
    this.timeboxing.memberSpeakingTime.push(memberTime);
  }
  
  memberTime.totalTime += additionalSeconds;
  
  // Calculate compliance (rough guideline: 2-3 minutes per person in 15-minute meeting)
  const targetTime = (15 * 60) / this.developmentTeam.teamMembers.length; // seconds
  if (memberTime.totalTime <= targetTime * 0.5) {
    memberTime.compliance = 'silent';
  } else if (memberTime.totalTime <= targetTime * 1.2) {
    memberTime.compliance = 'concise';
  } else if (memberTime.totalTime <= targetTime * 1.5) {
    memberTime.compliance = 'appropriate';
  } else {
    memberTime.compliance = 'verbose';
  }
  
  return this.save();
};

dailyScrumSchema.methods.calculateSprintProgress = function() {
  // This would integrate with Sprint and Task models to get real-time progress
  // For now, return placeholder structure
  return {
    remainingStoryPoints: 0,
    completedStoryPoints: 0,
    burndownRate: 0,
    onTrack: true,
    projectedCompletion: 100
  };
};

// Static methods
dailyScrumSchema.statics.generateDailyScrumsForSprint = async function(sprintId, projectId, facilitatorId) {
  const Sprint = require('./sprint');
  const sprint = await Sprint.findById(sprintId);
  
  if (!sprint) {
    throw new Error('Sprint not found');
  }
  
  const meetings = [];
  const startDate = new Date(sprint.startDate);
  const endDate = new Date(sprint.endDate);
  const currentDate = new Date(startDate);
  
  while (currentDate < endDate) {
    // Skip weekends (Saturday = 6, Sunday = 0)
    if (currentDate.getDay() !== 0 && currentDate.getDay() !== 6) {
      const meeting = new this({
        sprint: sprintId,
        project: projectId,
        meetingSchedule: {
          scheduledDate: new Date(currentDate),
          scheduledTime: '09:00', // Default time
          timeZone: 'UTC',
          duration: 15
        },
        createdBy: facilitatorId,
        facilitatedBy: facilitatorId,
        status: 'scheduled'
      });
      
      meetings.push(meeting);
    }
    
    currentDate.setDate(currentDate.getDate() + 1);
  }
  
  return await this.insertMany(meetings);
};

dailyScrumSchema.statics.getTodaysMeetings = function(userId, date = new Date()) {
  const startOfDay = new Date(date);
  startOfDay.setHours(0, 0, 0, 0);
  
  const endOfDay = new Date(date);
  endOfDay.setHours(23, 59, 59, 999);
  
  return this.find({
    $or: [
      { 'developmentTeam.teamMembers.userId': userId },
      { 'developmentTeam.scrumMaster': userId },
      { facilitatedBy: userId }
    ],
    'meetingSchedule.scheduledDate': {
      $gte: startOfDay,
      $lte: endOfDay
    },
    status: { $in: ['scheduled', 'in-progress'] }
  })
  .populate('sprint', 'sprintNumber startDate endDate')
  .populate('project', 'name')
  .populate('developmentTeam.teamMembers.userId', 'name email role')
  .populate('developmentTeam.scrumMaster', 'name email role')
  .sort({ 'meetingSchedule.scheduledTime': 1 });
};

dailyScrumSchema.statics.getTeamEffectivenessMetrics = async function(projectId, timeframe = 30) {
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - timeframe);
  
  const meetings = await this.find({
    project: projectId,
    status: 'completed',
    createdAt: { $gte: startDate }
  });
  
  if (meetings.length === 0) {
    return {
      averageEffectiveness: 0,
      timeboxCompliance: 0,
      participationRate: 0,
      impedimentResolution: 0,
      totalMeetings: 0
    };
  }
  
  const metrics = meetings.reduce((acc, meeting) => {
    acc.totalEffectiveness += meeting.effectivenessScore || 0;
    acc.totalTimeboxCompliance += meeting.timeboxComplianceScore || 0;
    acc.totalParticipation += meeting.participationScore || 0;
    acc.totalImpedimentEfficiency += meeting.impedimentEfficiency || 0;
    return acc;
  }, {
    totalEffectiveness: 0,
    totalTimeboxCompliance: 0,
    totalParticipation: 0,
    totalImpedimentEfficiency: 0
  });
  
  return {
    averageEffectiveness: Math.round(metrics.totalEffectiveness / meetings.length),
    timeboxCompliance: Math.round(metrics.totalTimeboxCompliance / meetings.length),
    participationRate: Math.round(metrics.totalParticipation / meetings.length),
    impedimentResolution: Math.round(metrics.totalImpedimentEfficiency / meetings.length),
    totalMeetings: meetings.length
  };
};

module.exports = mongoose.model('DailyScrum', dailyScrumSchema);