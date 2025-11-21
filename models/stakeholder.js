const mongoose = require('mongoose');

/**
 * Stakeholder Model
 * Manages stakeholder information, communication, and engagement tracking
 */

// Stakeholder Profile Schema
const stakeholderProfileSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100
  },
  email: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please enter a valid email']
  },
  phone: {
    type: String,
    trim: true,
    maxlength: 20
  },
  company: {
    type: String,
    trim: true,
    maxlength: 100
  },
  department: {
    type: String,
    trim: true,
    maxlength: 100
  },
  jobTitle: {
    type: String,
    trim: true,
    maxlength: 100
  },
  location: {
    type: String,
    trim: true,
    maxlength: 200
  },
  timezone: {
    type: String,
    default: 'UTC'
  },
  preferredCommunication: {
    type: String,
    enum: ['email', 'phone', 'slack', 'teams', 'in-person'],
    default: 'email'
  },
  avatar: {
    type: String, // URL to avatar image
    trim: true
  }
});

// Communication Preference Schema
const communicationPreferenceSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['email', 'sms', 'push', 'slack', 'teams'],
    required: true
  },
  enabled: {
    type: Boolean,
    default: true
  },
  frequency: {
    type: String,
    enum: ['immediate', 'daily', 'weekly', 'bi-weekly', 'monthly'],
    default: 'weekly'
  },
  timeSlots: [{
    day: {
      type: String,
      enum: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
    },
    startTime: String, // Format: "HH:MM"
    endTime: String   // Format: "HH:MM"
  }]
});

// Feedback Schema
const feedbackSchema = new mongoose.Schema({
  author: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Stakeholder',
    required: true
  },
  category: {
    type: String,
    enum: ['feature-request', 'bug-report', 'improvement', 'complaint', 'praise', 'general'],
    required: true
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'critical'],
    default: 'medium'
  },
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 200
  },
  description: {
    type: String,
    required: true,
    trim: true,
    maxlength: 2000
  },
  attachments: [{
    filename: String,
    url: String,
    mimeType: String,
    size: Number
  }],
  status: {
    type: String,
    enum: ['submitted', 'reviewed', 'in-progress', 'resolved', 'rejected'],
    default: 'submitted'
  },
  assignedTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  resolution: {
    response: String,
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    resolvedAt: Date,
    satisfactionRating: {
      type: Number,
      min: 1,
      max: 5
    }
  },
  tags: [String],
  relatedItems: [{
    itemType: {
      type: String,
      enum: ['epic', 'user-story', 'sprint', 'release']
    },
    itemId: mongoose.Schema.Types.ObjectId,
    relationship: {
      type: String,
      enum: ['blocks', 'relates-to', 'implements', 'fixes']
    }
  }]
}, {
  timestamps: true
});

// Approval Request Schema
const approvalRequestSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 200
  },
  description: {
    type: String,
    required: true,
    trim: true,
    maxlength: 2000
  },
  requestType: {
    type: String,
    enum: ['sprint-goal', 'release-plan', 'scope-change', 'budget-change', 'timeline-change', 'resource-allocation'],
    required: true
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    default: 'medium'
  },
  requestedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  approvers: [{
    stakeholder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Stakeholder',
      required: true
    },
    required: {
      type: Boolean,
      default: true
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'delegated'],
      default: 'pending'
    },
    response: String,
    respondedAt: Date,
    delegatedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Stakeholder'
    }
  }],
  attachments: [{
    filename: String,
    url: String,
    mimeType: String,
    size: Number
  }],
  deadline: Date,
  status: {
    type: String,
    enum: ['draft', 'submitted', 'under-review', 'approved', 'rejected', 'cancelled'],
    default: 'draft'
  },
  finalStatus: {
    decision: {
      type: String,
      enum: ['approved', 'rejected', 'conditional']
    },
    conditions: [String],
    decidedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    decidedAt: Date,
    notes: String
  },
  relatedProject: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Project'
  },
  impact: {
    scope: String,
    timeline: String,
    budget: String,
    resources: String,
    risks: [String]
  }
}, {
  timestamps: true
});

// Communication Log Schema
const communicationLogSchema = new mongoose.Schema({
  stakeholder: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Stakeholder',
    required: true
  },
  type: {
    type: String,
    enum: ['email', 'phone', 'meeting', 'presentation', 'demo', 'review', 'feedback-session'],
    required: true
  },
  subject: {
    type: String,
    required: true,
    trim: true,
    maxlength: 200
  },
  content: {
    type: String,
    trim: true,
    maxlength: 5000
  },
  participants: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  duration: Number, // in minutes
  scheduledAt: Date,
  completedAt: Date,
  status: {
    type: String,
    enum: ['scheduled', 'completed', 'cancelled', 'rescheduled'],
    default: 'scheduled'
  },
  outcome: {
    summary: String,
    actionItems: [{
      task: String,
      assignee: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      dueDate: Date,
      completed: {
        type: Boolean,
        default: false
      }
    }],
    decisions: [String],
    nextSteps: [String]
  },
  attachments: [{
    filename: String,
    url: String,
    mimeType: String,
    size: Number
  }],
  relatedProject: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Project'
  }
}, {
  timestamps: true
});

// Main Stakeholder Schema
const stakeholderSchema = new mongoose.Schema({
  profile: stakeholderProfileSchema,
  
  // Project associations
  projects: [{
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true
    },
    role: {
      type: String,
      enum: ['sponsor', 'business-owner', 'end-user', 'decision-maker', 'influencer', 'advisor'],
      required: true
    },
    influence: {
      type: String,
      enum: ['high', 'medium', 'low'],
      default: 'medium'
    },
    interest: {
      type: String,
      enum: ['high', 'medium', 'low'],
      default: 'medium'
    },
    joinedAt: {
      type: Date,
      default: Date.now
    },
    status: {
      type: String,
      enum: ['active', 'inactive', 'on-hold'],
      default: 'active'
    }
  }],
  
  // Communication preferences
  communicationPreferences: [communicationPreferenceSchema],
  
  // Engagement tracking
  engagement: {
    lastInteraction: Date,
    totalInteractions: {
      type: Number,
      default: 0
    },
    feedbackCount: {
      type: Number,
      default: 0
    },
    approvalsCount: {
      type: Number,
      default: 0
    },
    satisfactionScore: {
      type: Number,
      min: 1,
      max: 5,
      default: 3
    },
    responseRate: {
      type: Number, // percentage
      min: 0,
      max: 100,
      default: 0
    },
    averageResponseTime: {
      type: Number, // in hours
      default: 24
    }
  },
  
  // Account settings
  account: {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User' // If stakeholder has a user account
    },
    accessLevel: {
      type: String,
      enum: ['read-only', 'feedback-only', 'approval-only', 'full-access'],
      default: 'read-only'
    },
    portalAccess: {
      type: Boolean,
      default: false
    },
    lastLogin: Date,
    loginCount: {
      type: Number,
      default: 0
    }
  },
  
  // Notifications and alerts
  notifications: {
    enabled: {
      type: Boolean,
      default: true
    },
    types: [{
      type: String,
      enum: ['sprint-review', 'release-update', 'feedback-request', 'approval-request', 'demo-invitation'],
      enabled: {
        type: Boolean,
        default: true
      }
    }]
  },
  
  // Status and metadata
  status: {
    type: String,
    enum: ['active', 'inactive', 'archived'],
    default: 'active'
  },
  
  // Tags for categorization
  tags: [String],
  
  // Notes and comments
  notes: [{
    content: String,
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    createdAt: {
      type: Date,
      default: Date.now
    },
    isPrivate: {
      type: Boolean,
      default: false
    }
  }]
}, {
  timestamps: true,
  collection: 'stakeholders'
});

// Indexes for performance
stakeholderSchema.index({ 'profile.email': 1 }, { unique: true });
stakeholderSchema.index({ 'projects.project': 1 });
stakeholderSchema.index({ 'projects.role': 1 });
stakeholderSchema.index({ status: 1 });
stakeholderSchema.index({ 'engagement.lastInteraction': -1 });
stakeholderSchema.index({ tags: 1 });

// Virtual for full name
stakeholderSchema.virtual('fullName').get(function() {
  return this.profile.name;
});

// Virtual for active projects count
stakeholderSchema.virtual('activeProjectsCount').get(function() {
  return this.projects.filter(p => p.status === 'active').length;
});

// Method to calculate engagement score
stakeholderSchema.methods.calculateEngagementScore = function() {
  let score = 50; // Base score
  
  // Recent interaction bonus
  const daysSinceLastInteraction = this.engagement.lastInteraction 
    ? Math.floor((Date.now() - this.engagement.lastInteraction) / (1000 * 60 * 60 * 24))
    : 365;
  
  if (daysSinceLastInteraction <= 7) score += 20;
  else if (daysSinceLastInteraction <= 30) score += 10;
  else if (daysSinceLastInteraction > 90) score -= 20;
  
  // Response rate influence
  score += (this.engagement.responseRate - 50) * 0.3;
  
  // Feedback participation
  if (this.engagement.feedbackCount > 5) score += 15;
  else if (this.engagement.feedbackCount > 0) score += 5;
  
  // Satisfaction score influence
  score += (this.engagement.satisfactionScore - 3) * 5;
  
  // Portal usage
  if (this.account.portalAccess && this.account.loginCount > 10) score += 10;
  
  return Math.max(0, Math.min(100, Math.round(score)));
};

// Method to get stakeholder influence matrix position
stakeholderSchema.methods.getInfluenceMatrix = function() {
  const projects = this.projects.filter(p => p.status === 'active');
  if (projects.length === 0) return { influence: 'low', interest: 'low' };
  
  // Calculate average influence and interest across active projects
  const avgInfluence = projects.reduce((sum, p) => {
    const influenceScore = { high: 3, medium: 2, low: 1 }[p.influence] || 1;
    return sum + influenceScore;
  }, 0) / projects.length;
  
  const avgInterest = projects.reduce((sum, p) => {
    const interestScore = { high: 3, medium: 2, low: 1 }[p.interest] || 1;
    return sum + interestScore;
  }, 0) / projects.length;
  
  return {
    influence: avgInfluence >= 2.5 ? 'high' : avgInfluence >= 1.5 ? 'medium' : 'low',
    interest: avgInterest >= 2.5 ? 'high' : avgInterest >= 1.5 ? 'medium' : 'low'
  };
};

// Static method to get stakeholder analytics
stakeholderSchema.statics.getAnalytics = async function(projectId) {
  const pipeline = [
    { $match: projectId ? { 'projects.project': mongoose.Types.ObjectId(projectId) } : {} },
    {
      $group: {
        _id: null,
        totalStakeholders: { $sum: 1 },
        activeStakeholders: {
          $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] }
        },
        avgEngagementScore: { $avg: '$engagement.satisfactionScore' },
        avgResponseRate: { $avg: '$engagement.responseRate' },
        totalFeedback: { $sum: '$engagement.feedbackCount' },
        portalUsers: {
          $sum: { $cond: ['$account.portalAccess', 1, 0] }
        }
      }
    }
  ];
  
  const results = await this.aggregate(pipeline);
  return results[0] || {
    totalStakeholders: 0,
    activeStakeholders: 0,
    avgEngagementScore: 0,
    avgResponseRate: 0,
    totalFeedback: 0,
    portalUsers: 0
  };
};

// Pre-save middleware to update engagement
stakeholderSchema.pre('save', function(next) {
  if (this.isModified('engagement.lastInteraction')) {
    this.engagement.totalInteractions += 1;
  }
  next();
});

module.exports = {
  Stakeholder: mongoose.model('Stakeholder', stakeholderSchema),
  Feedback: mongoose.model('Feedback', feedbackSchema),
  ApprovalRequest: mongoose.model('ApprovalRequest', approvalRequestSchema),
  CommunicationLog: mongoose.model('CommunicationLog', communicationLogSchema)
};