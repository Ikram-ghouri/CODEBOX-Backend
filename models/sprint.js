const mongoose = require('mongoose');

/**
 * Sprint Review schema for product demonstration and stakeholder feedback
 */
const sprintReviewSchema = new mongoose.Schema({
  conductedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  conductedAt: {
    type: Date,
    default: Date.now
  },
  duration: {
    type: Number, // in minutes
    required: true,
    default: 240 // 4 hours for 4-week sprint
  },
  
  // Product demonstration details
  demoDetails: {
    productIncrement: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProductIncrement',
      required: true
    },
    featuresDemo: [{
      feature: { type: String, required: true },
      demoOrder: { type: Number, required: true },
      duration: { type: Number }, // minutes
      presenter: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      stakeholderQuestions: [{ 
        question: String, 
        askedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        answer: String,
        answeredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
      }]
    }],
    recordingUrl: { type: String }, // Link to demo recording
    screenshots: [{ type: String }], // Demo screenshots
    liveDemo: { type: Boolean, default: true },
    workingSoftwareShown: { type: Boolean, default: false }
  },
  
  // Stakeholder participation
  attendees: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    role: { 
      type: String, 
      enum: ['stakeholder', 'product-owner', 'scrum-master', 'development-team', 'customer', 'sponsor'],
      required: true 
    },
    attendanceStatus: {
      type: String,
      enum: ['present', 'absent', 'partial'],
      default: 'present'
    },
    feedback: {
      overallSatisfaction: { type: Number, min: 1, max: 5 },
      comments: { type: String, maxlength: 1000 },
      specificFeedback: [{
        feature: String,
        rating: { type: Number, min: 1, max: 5 },
        comment: String
      }]
    }
  }],
  
  // Product Backlog adaptation
  backlogChanges: {
    newItems: [{ 
      title: String, 
      description: String, 
      priority: String,
      requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
    }],
    modifiedItems: [{
      itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProductBacklog' },
      changes: String,
      reason: String
    }],
    removedItems: [{
      itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProductBacklog' },
      reason: String
    }]
  },
  
  // Sprint Goal assessment
  sprintGoalAchievement: {
    goalMet: { type: Boolean, default: false },
    achievementPercentage: { type: Number, min: 0, max: 100, default: 0 },
    notMetReason: { type: String, maxlength: 500 },
    stakeholderAgreement: { type: Boolean, default: false }
  },
  
  // Business value delivered
  valueDelivered: {
    measuredValue: { type: Number, default: 0 },
    valueMetrics: [{
      metric: String,
      value: Number,
      unit: String
    }],
    customerImpact: { type: String, maxlength: 1000 },
    marketFeedback: { type: String, maxlength: 1000 }
  },
  
  // Next Sprint planning input
  nextSprintInput: {
    priorityChanges: { type: String, maxlength: 1000 },
    capacityAdjustments: { type: String, maxlength: 500 },
    stakeholderRequests: [{ 
      request: String, 
      requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      priority: { type: String, enum: ['low', 'medium', 'high', 'critical'] }
    }]
  },
  
  notes: {
    type: String,
    maxlength: [5000, 'Notes cannot exceed 5000 characters']
  }
}, { _id: true });

/**
 * Sprint Retrospective schema - separate from Sprint Review
 */
const sprintRetrospectiveSchema = new mongoose.Schema({
  conductedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  conductedAt: {
    type: Date,
    default: Date.now
  },
  duration: {
    type: Number, // in minutes
    required: true,
    default: 180 // 3 hours for 4-week sprint
  },
  
  // Retrospective format used
  format: {
    type: String,
    enum: ['what-went-well', 'start-stop-continue', 'mad-sad-glad', 'sailboat', '4Ls', 'custom'],
    default: 'what-went-well'
  },
  
  // Team participation
  participants: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    participationLevel: {
      type: String,
      enum: ['active', 'moderate', 'minimal'],
      default: 'active'
    }
  }],
  
  // Retrospective insights
  whatWentWell: [{
    item: { type: String, required: true },
    votes: { type: Number, default: 0 },
    category: { 
      type: String, 
      enum: ['process', 'team', 'tools', 'communication', 'quality', 'delivery'],
      default: 'process'
    },
    impact: {
      type: String,
      enum: ['low', 'medium', 'high'],
      default: 'medium'
    }
  }],
  
  whatNeedsImprovement: [{
    item: { type: String, required: true },
    votes: { type: Number, default: 0 },
    category: { 
      type: String, 
      enum: ['process', 'team', 'tools', 'communication', 'quality', 'delivery'],
      default: 'process'
    },
    impact: {
      type: String,
      enum: ['low', 'medium', 'high'],
      default: 'medium'
    },
    rootCause: { type: String, maxlength: 500 }
  }],
  
  // Action items with ownership and tracking
  actionItems: [{
    description: { type: String, required: true },
    category: { 
      type: String, 
      enum: ['process-improvement', 'tool-change', 'skill-development', 'communication', 'team-building'],
      required: true
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    dueDate: { type: Date, required: true },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high'],
      default: 'medium'
    },
    effort: {
      type: String,
      enum: ['small', 'medium', 'large'],
      default: 'medium'
    },
    status: {
      type: String,
      enum: ['not-started', 'in-progress', 'completed', 'cancelled'],
      default: 'not-started'
    },
    isCompleted: { type: Boolean, default: false },
    completedAt: { type: Date },
    notes: { type: String, maxlength: 500 }
  }],
  
  // Team health and morale
  teamHealth: {
    overallMood: { type: Number, min: 1, max: 5, required: true },
    collaboration: { type: Number, min: 1, max: 5, required: true },
    delivery: { type: Number, min: 1, max: 5, required: true },
    learning: { type: Number, min: 1, max: 5, required: true },
    fun: { type: Number, min: 1, max: 5, required: true }
  },
  
  // Process improvements
  processChanges: [{
    change: { type: String, required: true },
    reason: { type: String, required: true },
    expectedImpact: { type: String, required: true },
    measurableOutcome: { type: String },
    implementationDate: { type: Date, default: Date.now },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
  }],
  
  notes: {
    type: String,
    maxlength: [5000, 'Notes cannot exceed 5000 characters']
  }
}, { _id: true });

/**
 * Daily Standup schema for tracking daily updates
 */
const dailyStandupSchema = new mongoose.Schema({
  date: {
    type: Date,
    required: true,
    default: Date.now
  },
  updates: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    whatDidYesterday: String,
    whatWillDoToday: String,
    blockers: String,
    submittedAt: {
      type: Date,
      default: Date.now
    }
  }]
}, { _id: true });

const SprintSchema = new mongoose.Schema({
  name: { 
    type: String, 
    required: [true, 'Sprint name is required'],
    trim: true,
    minlength: [3, 'Sprint name must be at least 3 characters'],
    maxlength: [100, 'Sprint name cannot exceed 100 characters']
  },
  sprintNumber: {
    type: Number,
    min: 1
  },
  goal: { 
    type: String,
    trim: true,
    maxlength: [1000, 'Goal cannot exceed 1000 characters']
  },
  description: {
    type: String,
    trim: true,
    maxlength: [2000, 'Description cannot exceed 2000 characters']
  },
  
  // Product Goal connection (SCRUM requirement)
  productGoal: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ProductGoal',
    required: [true, 'Product Goal is required for Sprint Goal alignment'],
    index: true
  },
  goalAlignment: {
    type: String,
    required: [true, 'Sprint Goal must explain how it contributes to Product Goal'],
    maxlength: [500, 'Goal alignment explanation cannot exceed 500 characters']
  },
  
  startDate: { 
    type: Date, 
    required: [true, 'Start date is required']
  },
  endDate: { 
    type: Date, 
    required: [true, 'End date is required']
  },
  project: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Project', 
    required: [true, 'Project is required'],
    index: true
  },
  productBacklogItems: [{ 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'ProductBacklog' 
  }],
  
  // Product Increment for this sprint
  productIncrement: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ProductIncrement'
  },
  
  status: { 
    type: String, 
    enum: {
      values: ['planned', 'active', 'completed', 'cancelled'],
      message: '{VALUE} is not a valid sprint status'
    },
    default: 'planned',
    index: true
  },
  // Sprint capacity and velocity
  capacity: {
    storyPoints: {
      type: Number,
      min: 0,
      default: 0
    },
    hours: {
      type: Number,
      min: 0,
      default: 0
    }
  },
  committedStoryPoints: {
    type: Number,
    default: 0,
    min: 0
  },
  completedStoryPoints: {
    type: Number,
    default: 0,
    min: 0
  },
  velocity: {
    type: Number,
    default: 0,
    min: 0
  },
  // Team and roles
  scrumMaster: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  productOwner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  team: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  // Dates tracking
  actualStartDate: {
    type: Date
  },
  actualEndDate: {
    type: Date
  },
  completedDate: {
    type: Date
  },
  // Sprint metrics
  metrics: {
    totalTasks: { type: Number, default: 0 },
    completedTasks: { type: Number, default: 0 },
    inProgressTasks: { type: Number, default: 0 },
    todoTasks: { type: Number, default: 0 },
    blockedTasks: { type: Number, default: 0 },
    totalEstimatedHours: { type: Number, default: 0 },
    totalActualHours: { type: Number, default: 0 },
    carryOverTasks: { type: Number, default: 0 }
  },
  // Burndown data
  burndownData: [{
    date: {
      type: Date,
      required: true
    },
    remainingPoints: {
      type: Number,
      required: true
    },
    idealPoints: {
      type: Number,
      required: true
    },
    completedPoints: {
      type: Number,
      default: 0
    }
  }],
  // Sprint reviews and retrospectives
  sprintReviews: [sprintReviewSchema],
  retrospective: {
    conductedAt: Date,
    conductedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    whatWentWell: [{
      point: String,
      votes: { type: Number, default: 0 }
    }],
    whatNeedsImprovement: [{
      point: String,
      votes: { type: Number, default: 0 }
    }],
    actionItems: [{
      description: String,
      assignedTo: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      dueDate: Date,
      isCompleted: { type: Boolean, default: false }
    }]
  },
  // Daily standups
  dailyStandups: [dailyStandupSchema],
  
  // Sprint ceremonies
  sprintPlanning: {
    scheduledAt: Date,
    conductedAt: Date,
    duration: { type: Number, default: 480 }, // 8 hours for 4-week sprint
    attendees: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }],
    sprintCapacity: { type: Number, min: 0 },
    selectedItems: [{ 
      type: mongoose.Schema.Types.ObjectId, 
      ref: 'ProductBacklog' 
    }],
    teamCommitment: { type: String, maxlength: 1000 },
    notes: String
  },
  
  // Sprint Review (Product Demo)
  sprintReview: sprintReviewSchema,
  
  // Sprint Retrospective (Team Improvement)
  sprintRetrospective: sprintRetrospectiveSchema,
  
  // Sprint planning
  planningMeeting: {
    scheduledAt: Date,
    conductedAt: Date,
    attendees: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }],
    notes: String
  },
  // Sprint health
  healthStatus: {
    type: String,
    enum: ['on-track', 'at-risk', 'delayed', 'critical'],
    default: 'on-track'
  },
  riskFactors: [{
    description: String,
    severity: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical']
    },
    identifiedAt: {
      type: Date,
      default: Date.now
    },
    mitigationPlan: String,
    isResolved: {
      type: Boolean,
      default: false
    }
  }],
  // Tags and labels
  tags: [{
    type: String,
    trim: true,
    lowercase: true
  }],
  // Archive
  isArchived: {
    type: Boolean,
    default: false,
    index: true
  },
  archivedAt: {
    type: Date
  }
}, { 
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for better query performance
SprintSchema.index({ project: 1, status: 1 });
SprintSchema.index({ project: 1, startDate: -1 });
SprintSchema.index({ status: 1, endDate: 1 });
SprintSchema.index({ scrumMaster: 1 });
SprintSchema.index({ 'team': 1 });

// Compound indexes
SprintSchema.index({ project: 1, sprintNumber: 1 });
SprintSchema.index({ project: 1, isArchived: 1, status: 1 });

// Text index for search
SprintSchema.index({ name: 'text', goal: 'text', description: 'text' });

// Virtual for sprint duration in days
SprintSchema.virtual('durationDays').get(function() {
  if (!this.startDate || !this.endDate) return 0;
  const diff = this.endDate - this.startDate;
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
});

// Virtual for days remaining
SprintSchema.virtual('daysRemaining').get(function() {
  if (!this.endDate || this.status === 'completed' || this.status === 'cancelled') {
    return 0;
  }
  const now = new Date();
  const diff = this.endDate - now;
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
});

// Virtual for days elapsed
SprintSchema.virtual('daysElapsed').get(function() {
  const startDate = this.actualStartDate || this.startDate;
  if (!startDate) return 0;
  
  const now = new Date();
  const endDate = this.status === 'completed' ? (this.actualEndDate || this.endDate) : now;
  const diff = endDate - startDate;
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
});

// Virtual for completion percentage
SprintSchema.virtual('completionPercentage').get(function() {
  if (!this.metrics.totalTasks || this.metrics.totalTasks === 0) return 0;
  return Math.round((this.metrics.completedTasks / this.metrics.totalTasks) * 100);
});

// Virtual for story points completion percentage
SprintSchema.virtual('storyPointsCompletionPercentage').get(function() {
  if (!this.committedStoryPoints || this.committedStoryPoints === 0) return 0;
  return Math.round((this.completedStoryPoints / this.committedStoryPoints) * 100);
});

// Virtual for checking if sprint is active
SprintSchema.virtual('isActive').get(function() {
  return this.status === 'active';
});

// Virtual for checking if sprint is overdue
SprintSchema.virtual('isOverdue').get(function() {
  if (this.status === 'completed' || this.status === 'cancelled') return false;
  return new Date() > this.endDate;
});

// Virtual for team size
SprintSchema.virtual('teamSize').get(function() {
  return this.team ? this.team.length : 0;
});

// Virtual for average velocity per day
SprintSchema.virtual('velocityPerDay').get(function() {
  const duration = this.durationDays;
  if (!duration || duration === 0) return 0;
  return Math.round((this.completedStoryPoints / duration) * 10) / 10;
});

// Pre-save middleware to validate dates
SprintSchema.pre('save', function(next) {
  if (this.startDate && this.endDate && this.startDate >= this.endDate) {
    return next(new Error('End date must be after start date'));
  }
  next();
});

// Pre-save middleware to set actual dates
SprintSchema.pre('save', function(next) {
  if (this.isModified('status')) {
    if (this.status === 'active' && !this.actualStartDate) {
      this.actualStartDate = new Date();
    }
    if (this.status === 'completed' && !this.actualEndDate) {
      this.actualEndDate = new Date();
      this.completedDate = new Date();
    }
  }
  next();
});

// Pre-save middleware to calculate velocity
SprintSchema.pre('save', function(next) {
  if (this.status === 'completed') {
    this.velocity = this.completedStoryPoints;
  }
  next();
});

// Pre-save middleware to set archived date
SprintSchema.pre('save', function(next) {
  if (this.isModified('isArchived') && this.isArchived && !this.archivedAt) {
    this.archivedAt = new Date();
  }
  next();
});

// Instance method to start sprint
SprintSchema.methods.startSprint = function() {
  if (this.status !== 'planned') {
    throw new Error('Only planned sprints can be started');
  }
  this.status = 'active';
  this.actualStartDate = new Date();
  return this.save();
};

// Instance method to complete sprint
SprintSchema.methods.completeSprint = function() {
  if (this.status !== 'active') {
    throw new Error('Only active sprints can be completed');
  }
  this.status = 'completed';
  this.actualEndDate = new Date();
  this.completedDate = new Date();
  this.velocity = this.completedStoryPoints;
  return this.save();
};

// Instance method to cancel sprint
SprintSchema.methods.cancelSprint = function() {
  this.status = 'cancelled';
  return this.save();
};

// Instance method to add backlog item
SprintSchema.methods.addBacklogItem = function(backlogItemId) {
  if (!this.productBacklogItems.includes(backlogItemId)) {
    this.productBacklogItems.push(backlogItemId);
  }
  return this.save();
};

// Instance method to remove backlog item
SprintSchema.methods.removeBacklogItem = function(backlogItemId) {
  this.productBacklogItems = this.productBacklogItems.filter(
    item => item.toString() !== backlogItemId.toString()
  );
  return this.save();
};

// Instance method to add team member
SprintSchema.methods.addTeamMember = function(userId) {
  if (!this.team.includes(userId)) {
    this.team.push(userId);
  }
  return this.save();
};

// Instance method to update metrics
SprintSchema.methods.updateMetrics = async function() {
  const Task = mongoose.model('Task');
  const ProductBacklog = mongoose.model('ProductBacklog');
  
  // Get tasks for this sprint
  const tasks = await Task.find({ sprint: this._id });
  
  // Calculate task metrics
  this.metrics.totalTasks = tasks.length;
  this.metrics.completedTasks = tasks.filter(t => t.status === 'done').length;
  this.metrics.inProgressTasks = tasks.filter(t => t.status === 'in-progress').length;
  this.metrics.todoTasks = tasks.filter(t => t.status === 'todo').length;
  this.metrics.blockedTasks = tasks.filter(t => t.status === 'blocked').length;
  
  // Calculate hours
  this.metrics.totalEstimatedHours = tasks.reduce((sum, t) => sum + (t.estimatedHours || 0), 0);
  this.metrics.totalActualHours = tasks.reduce((sum, t) => sum + (t.actualHours || 0), 0);
  
  // Calculate story points
  const backlogItems = await ProductBacklog.find({ 
    _id: { $in: this.productBacklogItems } 
  });
  
  this.committedStoryPoints = backlogItems.reduce((sum, item) => sum + (item.storyPoints || 0), 0);
  this.completedStoryPoints = backlogItems
    .filter(item => item.status === 'completed')
    .reduce((sum, item) => sum + (item.storyPoints || 0), 0);
  
  return this.save();
};

// Instance method to add burndown data point
SprintSchema.methods.addBurndownDataPoint = function(remainingPoints, completedPoints = 0) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  // Calculate ideal remaining points
  const totalDays = this.durationDays;
  const daysPassed = this.daysElapsed;
  const idealPoints = this.committedStoryPoints - 
    (this.committedStoryPoints * (daysPassed / totalDays));
  
  // Check if data point for today already exists
  const existingIndex = this.burndownData.findIndex(d => {
    const dataDate = new Date(d.date);
    dataDate.setHours(0, 0, 0, 0);
    return dataDate.getTime() === today.getTime();
  });
  
  if (existingIndex >= 0) {
    // Update existing data point
    this.burndownData[existingIndex].remainingPoints = remainingPoints;
    this.burndownData[existingIndex].idealPoints = idealPoints;
    this.burndownData[existingIndex].completedPoints = completedPoints;
  } else {
    // Add new data point
    this.burndownData.push({
      date: today,
      remainingPoints,
      idealPoints,
      completedPoints
    });
  }
  
  return this.save();
};

// Instance method to add daily standup
SprintSchema.methods.addDailyStandup = function(standupData) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  // Check if standup for today exists
  const existingIndex = this.dailyStandups.findIndex(s => {
    const standupDate = new Date(s.date);
    standupDate.setHours(0, 0, 0, 0);
    return standupDate.getTime() === today.getTime();
  });
  
  if (existingIndex >= 0) {
    // Add update to existing standup
    this.dailyStandups[existingIndex].updates.push(standupData);
  } else {
    // Create new standup
    this.dailyStandups.push({
      date: today,
      updates: [standupData]
    });
  }
  
  return this.save();
};

// Instance method to add retrospective
SprintSchema.methods.addRetrospective = function(retrospectiveData) {
  this.retrospective = {
    ...retrospectiveData,
    conductedAt: new Date()
  };
  return this.save();
};

// Instance method to add risk factor
SprintSchema.methods.addRiskFactor = function(riskData) {
  this.riskFactors.push(riskData);
  return this.save();
};

// Instance method to resolve risk
SprintSchema.methods.resolveRisk = function(riskId) {
  const risk = this.riskFactors.id(riskId);
  if (risk) {
    risk.isResolved = true;
  }
  return this.save();
};

// Static method to find sprints by project
SprintSchema.statics.findByProject = function(projectId, options = {}) {
  const query = {
    project: projectId,
    isArchived: false
  };
  
  if (options.status) {
    query.status = options.status;
  }
  
  return this.find(query)
    .sort({ sprintNumber: -1, startDate: -1 })
    .populate('scrumMaster', 'name email avatar')
    .populate('productOwner', 'name email avatar')
    .populate('team', 'name email avatar');
};

// Static method to find active sprint
SprintSchema.statics.findActiveSprint = function(projectId) {
  return this.findOne({
    project: projectId,
    status: 'active',
    isArchived: false
  })
  .populate('scrumMaster', 'name email avatar')
  .populate('productOwner', 'name email avatar')
  .populate('team', 'name email avatar')
  .populate('productBacklogItems');
};

// Static method to find upcoming sprints
SprintSchema.statics.findUpcoming = function(projectId) {
  return this.find({
    project: projectId,
    status: 'planned',
    startDate: { $gt: new Date() },
    isArchived: false
  })
  .sort({ startDate: 1 })
  .populate('scrumMaster', 'name email avatar');
};

// Static method to find completed sprints
SprintSchema.statics.findCompleted = function(projectId, limit = 10) {
  return this.find({
    project: projectId,
    status: 'completed',
    isArchived: false
  })
  .sort({ completedDate: -1 })
  .limit(limit)
  .populate('scrumMaster', 'name email avatar');
};

// Static method to get sprint statistics
SprintSchema.statics.getSprintStatistics = async function(projectId) {
  const stats = await this.aggregate([
    { 
      $match: { 
        project: mongoose.Types.ObjectId(projectId),
        isArchived: false
      } 
    },
    {
      $group: {
        _id: null,
        totalSprints: { $sum: 1 },
        activeSprints: {
          $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] }
        },
        completedSprints: {
          $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] }
        },
        avgVelocity: { 
          $avg: { 
            $cond: [
              { $eq: ['$status', 'completed'] },
              '$velocity',
              null
            ]
          }
        },
        avgCompletionRate: { $avg: '$metrics.completedTasks' },
        totalStoryPoints: { $sum: '$completedStoryPoints' }
      }
    }
  ]);
  
  return stats[0] || {};
};

// Static method to calculate team velocity
SprintSchema.statics.calculateTeamVelocity = async function(projectId, lastNSprints = 3) {
  const sprints = await this.find({
    project: projectId,
    status: 'completed',
    isArchived: false
  })
  .sort({ completedDate: -1 })
  .limit(lastNSprints);
  
  if (sprints.length === 0) return 0;
  
  const totalVelocity = sprints.reduce((sum, sprint) => sum + sprint.velocity, 0);
  return Math.round(totalVelocity / sprints.length);
};

// Static method to find overdue sprints
SprintSchema.statics.findOverdue = function(projectId) {
  return this.find({
    project: projectId,
    status: 'active',
    endDate: { $lt: new Date() },
    isArchived: false
  })
  .sort({ endDate: 1 })
  .populate('scrumMaster', 'name email avatar')
  .populate('project', 'title');
};

module.exports = mongoose.model('Sprint', SprintSchema);