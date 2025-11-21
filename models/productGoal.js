const mongoose = require('mongoose');

/**
 * Product Goal Schema
 * Represents the long-term objective for a Product
 * Following SCRUM methodology and Jira best practices
 */

const milestoneSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: [200, 'Milestone title cannot exceed 200 characters']
  },
  description: {
    type: String,
    trim: true,
    maxlength: [1000, 'Milestone description cannot exceed 1000 characters']
  },
  targetDate: {
    type: Date,
    required: true
  },
  criteria: [{
    description: { type: String, required: true },
    isMet: { type: Boolean, default: false },
    completedAt: { type: Date }
  }],
  status: {
    type: String,
    enum: ['not-started', 'in-progress', 'completed', 'cancelled'],
    default: 'not-started'
  },
  actualCompletionDate: {
    type: Date
  }
}, { _id: false });

const successMetricSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    trim: true
  },
  targetValue: {
    type: Number,
    required: true
  },
  currentValue: {
    type: Number,
    default: 0
  },
  unit: {
    type: String,
    required: true,
    trim: true
  },
  measurementMethod: {
    type: String,
    required: true,
    trim: true
  },
  frequency: {
    type: String,
    enum: ['daily', 'weekly', 'monthly', 'quarterly', 'milestone'],
    default: 'weekly'
  },
  baseline: {
    value: { type: Number, default: 0 },
    recordedAt: { type: Date, default: Date.now }
  },
  history: [{
    value: { type: Number, required: true },
    recordedAt: { type: Date, default: Date.now },
    notes: { type: String }
  }]
}, { _id: false });

const stakeholderSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  role: {
    type: String,
    enum: ['primary-stakeholder', 'secondary-stakeholder', 'influencer', 'end-user', 'sponsor'],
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
  communicationPreference: {
    type: String,
    enum: ['email', 'meetings', 'reports', 'demos'],
    default: 'meetings'
  },
  feedback: [{
    content: { type: String, required: true },
    category: { 
      type: String, 
      enum: ['vision', 'scope', 'timeline', 'value', 'concerns', 'approval'],
      required: true 
    },
    providedAt: { type: Date, default: Date.now },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium'
    }
  }]
}, { _id: false });

const ProductGoalSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Product Goal title is required'],
    trim: true,
    maxlength: [200, 'Title cannot exceed 200 characters']
  },
  description: {
    type: String,
    required: [true, 'Product Goal description is required'],
    trim: true,
    maxlength: [2000, 'Description cannot exceed 2000 characters']
  },
  vision: {
    type: String,
    required: [true, 'Product vision is required'],
    trim: true,
    maxlength: [1000, 'Vision cannot exceed 1000 characters']
  },
  
  // Core relationships
  project: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Project',
    required: [true, 'Project is required'],
    index: true
  },
  parentGoal: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ProductGoal' // For hierarchical goals
  },
  childGoals: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ProductGoal'
  }],
  
  // Strategic alignment
  businessObjectives: [{
    objective: { type: String, required: true },
    alignment: { 
      type: String, 
      enum: ['high', 'medium', 'low'],
      default: 'medium'
    },
    contribution: { type: String } // How this goal contributes
  }],
  valueProposition: {
    type: String,
    required: [true, 'Value proposition is required'],
    maxlength: [500, 'Value proposition cannot exceed 500 characters']
  },
  targetAudience: {
    primary: { type: String, required: true },
    secondary: [{ type: String }],
    personas: [{
      name: { type: String, required: true },
      description: { type: String },
      needs: [{ type: String }],
      painPoints: [{ type: String }]
    }]
  },
  
  // Timeline and milestones
  startDate: {
    type: Date,
    required: [true, 'Start date is required']
  },
  targetDate: {
    type: Date,
    required: [true, 'Target date is required']
  },
  actualCompletionDate: {
    type: Date
  },
  milestones: [milestoneSchema],
  
  // Success criteria and metrics
  successCriteria: [{
    description: { type: String, required: true },
    priority: {
      type: String,
      enum: ['must-have', 'should-have', 'could-have'],
      default: 'must-have'
    },
    isMet: { type: Boolean, default: false },
    verificationMethod: { type: String, required: true }
  }],
  successMetrics: [successMetricSchema],
  
  // Scope and constraints
  scope: {
    included: [{ type: String }],
    excluded: [{ type: String }],
    assumptions: [{ type: String }],
    constraints: [{ type: String }],
    dependencies: [{
      description: { type: String, required: true },
      type: { 
        type: String, 
        enum: ['internal', 'external', 'technical', 'business'],
        required: true 
      },
      status: {
        type: String,
        enum: ['pending', 'resolved', 'blocked'],
        default: 'pending'
      },
      owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
    }]
  },
  
  // Stakeholder management
  stakeholders: [stakeholderSchema],
  productOwner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Product Owner is required']
  },
  
  // Status and progress
  status: {
    type: String,
    enum: ['draft', 'approved', 'active', 'on-hold', 'completed', 'cancelled'],
    default: 'draft',
    index: true
  },
  progress: {
    type: Number,
    min: 0,
    max: 100,
    default: 0
  },
  confidenceLevel: {
    type: String,
    enum: ['low', 'medium', 'high'],
    default: 'medium'
  },
  
  // Risk management
  risks: [{
    description: { type: String, required: true },
    category: {
      type: String,
      enum: ['technical', 'business', 'market', 'resource', 'timeline'],
      required: true
    },
    probability: {
      type: String,
      enum: ['low', 'medium', 'high'],
      required: true
    },
    impact: {
      type: String,
      enum: ['low', 'medium', 'high'],
      required: true
    },
    mitigation: { type: String },
    status: {
      type: String,
      enum: ['identified', 'assessed', 'mitigated', 'resolved'],
      default: 'identified'
    },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
  }],
  
  // Communication and reporting
  communicationPlan: {
    updateFrequency: {
      type: String,
      enum: ['daily', 'weekly', 'bi-weekly', 'monthly'],
      default: 'weekly'
    },
    reportingFormat: {
      type: String,
      enum: ['dashboard', 'email', 'presentation', 'document'],
      default: 'dashboard'
    },
    audienceSegments: [{
      audience: { type: String, required: true },
      method: { type: String, required: true },
      frequency: { type: String, required: true }
    }]
  },
  
  // Version control and changes
  version: {
    type: String,
    default: '1.0.0'
  },
  changeHistory: [{
    version: { type: String, required: true },
    changes: { type: String, required: true },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    changedAt: { type: Date, default: Date.now },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reason: { type: String }
  }],
  
  // Tracking and metadata
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  lastReviewedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  lastReviewedAt: {
    type: Date
  },
  nextReviewDate: {
    type: Date
  },
  
  // Timestamps
  createdAt: {
    type: Date,
    default: Date.now
  },
  lastUpdatedAt: {
    type: Date,
    default: Date.now
  }
});

// Indexes for performance
ProductGoalSchema.index({ project: 1, status: 1 });
ProductGoalSchema.index({ createdAt: -1 });
ProductGoalSchema.index({ targetDate: 1, status: 1 });
ProductGoalSchema.index({ productOwner: 1 });

// Virtual for days until target
ProductGoalSchema.virtual('daysUntilTarget').get(function() {
  if (!this.targetDate) return null;
  const now = new Date();
  const target = new Date(this.targetDate);
  const diffTime = target - now;
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
});

// Virtual for overall health score
ProductGoalSchema.virtual('healthScore').get(function() {
  let score = 0;
  let factors = 0;
  
  // Progress factor (40%)
  score += this.progress * 0.4;
  factors++;
  
  // Timeline factor (30%)
  const daysUntil = this.daysUntilTarget;
  if (daysUntil !== null) {
    if (daysUntil > 0) {
      score += Math.min(100, (daysUntil / 30) * 30); // 30 days = full score
    }
    factors++;
  }
  
  // Success metrics factor (30%)
  if (this.successMetrics.length > 0) {
    const metricsScore = this.successMetrics.reduce((acc, metric) => {
      const achievement = (metric.currentValue / metric.targetValue) * 100;
      return acc + Math.min(100, achievement);
    }, 0) / this.successMetrics.length;
    score += metricsScore * 0.3;
    factors++;
  }
  
  return factors > 0 ? Math.round(score / factors) : 0;
});

// Instance method to update progress
ProductGoalSchema.methods.updateProgress = function() {
  if (this.successCriteria.length === 0) {
    this.progress = 0;
    return;
  }
  
  const metCriteria = this.successCriteria.filter(c => c.isMet).length;
  this.progress = Math.round((metCriteria / this.successCriteria.length) * 100);
  
  if (this.progress >= 100 && this.status === 'active') {
    this.status = 'completed';
    this.actualCompletionDate = new Date();
  }
  
  this.lastUpdatedAt = new Date();
};

// Instance method to add stakeholder feedback
ProductGoalSchema.methods.addStakeholderFeedback = function(stakeholderId, feedback, category, priority = 'medium') {
  const stakeholder = this.stakeholders.find(s => s.user.toString() === stakeholderId.toString());
  if (stakeholder) {
    stakeholder.feedback.push({
      content: feedback,
      category,
      priority,
      providedAt: new Date()
    });
    this.lastUpdatedAt = new Date();
    return this.save();
  }
  throw new Error('Stakeholder not found');
};

// Instance method to update metric value
ProductGoalSchema.methods.updateMetricValue = function(metricName, value, notes = '') {
  const metric = this.successMetrics.find(m => m.name === metricName);
  if (metric) {
    metric.history.push({
      value,
      notes,
      recordedAt: new Date()
    });
    metric.currentValue = value;
    this.lastUpdatedAt = new Date();
    return this.save();
  }
  throw new Error('Metric not found');
};

// Instance method to add milestone
ProductGoalSchema.methods.addMilestone = function(title, description, targetDate, criteria = []) {
  this.milestones.push({
    title,
    description,
    targetDate,
    criteria: criteria.map(c => ({ description: c, isMet: false }))
  });
  this.lastUpdatedAt = new Date();
  return this.save();
};

// Instance method to mark milestone complete
ProductGoalSchema.methods.completeMilestone = function(milestoneIndex) {
  if (milestoneIndex >= 0 && milestoneIndex < this.milestones.length) {
    this.milestones[milestoneIndex].status = 'completed';
    this.milestones[milestoneIndex].actualCompletionDate = new Date();
    this.updateProgress();
    return this.save();
  }
  throw new Error('Milestone index out of range');
};

// Static method to get active goals for project
ProductGoalSchema.statics.getActiveForProject = function(projectId) {
  return this.find({
    project: projectId,
    status: { $in: ['approved', 'active'] }
  })
    .populate('productOwner', 'name email')
    .populate('stakeholders.user', 'name email role')
    .sort({ createdAt: -1 });
};

// Static method to get goals by status
ProductGoalSchema.statics.getByStatus = function(status, projectId = null) {
  const query = { status };
  if (projectId) {
    query.project = projectId;
  }
  
  return this.find(query)
    .populate('project', 'title')
    .populate('productOwner', 'name email')
    .sort({ targetDate: 1 });
};

// Static method to get overdue goals
ProductGoalSchema.statics.getOverdue = function(projectId = null) {
  const query = {
    targetDate: { $lt: new Date() },
    status: { $in: ['approved', 'active'] }
  };
  
  if (projectId) {
    query.project = projectId;
  }
  
  return this.find(query)
    .populate('project', 'title')
    .populate('productOwner', 'name email')
    .sort({ targetDate: 1 });
};

// Pre-save middleware
ProductGoalSchema.pre('save', function(next) {
  this.lastUpdatedAt = new Date();
  
  // Auto-update progress when success criteria change
  if (this.isModified('successCriteria')) {
    this.updateProgress();
  }
  
  // Set next review date if not set
  if (!this.nextReviewDate) {
    const reviewInterval = this.communicationPlan?.updateFrequency || 'weekly';
    const daysToAdd = {
      'daily': 1,
      'weekly': 7,
      'bi-weekly': 14,
      'monthly': 30
    }[reviewInterval] || 7;
    
    this.nextReviewDate = new Date(Date.now() + (daysToAdd * 24 * 60 * 60 * 1000));
  }
  
  next();
});

module.exports = mongoose.model('ProductGoal', ProductGoalSchema);