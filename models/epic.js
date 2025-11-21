const mongoose = require('mongoose');

/**
 * Epic Schema
 * Represents a large body of work that can be broken down into smaller stories
 * Following Jira methodology and SCRUM best practices
 */

const epicCriteriaSchema = new mongoose.Schema({
  description: {
    type: String,
    required: true,
    trim: true,
    maxlength: [500, 'Criteria description cannot exceed 500 characters']
  },
  priority: {
    type: String,
    enum: ['must-have', 'should-have', 'could-have', 'wont-have'],
    default: 'should-have'
  },
  isMet: {
    type: Boolean,
    default: false
  },
  verificationMethod: {
    type: String,
    required: true,
    maxlength: [200, 'Verification method cannot exceed 200 characters']
  },
  completedAt: {
    type: Date
  }
}, { _id: false });

const releaseSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: [100, 'Release name cannot exceed 100 characters']
  },
  version: {
    type: String,
    required: true,
    trim: true
  },
  plannedDate: {
    type: Date,
    required: true
  },
  actualDate: {
    type: Date
  },
  status: {
    type: String,
    enum: ['planned', 'in-progress', 'released', 'cancelled'],
    default: 'planned'
  },
  releaseNotes: {
    type: String,
    maxlength: [2000, 'Release notes cannot exceed 2000 characters']
  }
}, { _id: false });

const EpicSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Epic title is required'],
    trim: true,
    maxlength: [200, 'Title cannot exceed 200 characters']
  },
  description: {
    type: String,
    required: [true, 'Epic description is required'],
    trim: true,
    maxlength: [2000, 'Description cannot exceed 2000 characters']
  },
  
  // Epic hierarchy and organization
  project: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Project',
    required: [true, 'Project is required'],
    index: true
  },
  theme: {
    type: String,
    required: [true, 'Theme is required for epic organization'],
    trim: true,
    maxlength: [100, 'Theme cannot exceed 100 characters'],
    index: true
  },
  parentEpic: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Epic' // For epic hierarchies
  },
  childEpics: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Epic'
  }],
  
  // Business context
  businessValue: {
    type: String,
    required: [true, 'Business value is required'],
    trim: true,
    maxlength: [1000, 'Business value cannot exceed 1000 characters']
  },
  valueScore: {
    type: Number,
    min: [1, 'Value score must be at least 1'],
    max: [100, 'Value score cannot exceed 100'],
    default: 50
  },
  
  // User impact and personas
  targetUsers: [{
    persona: { type: String, required: true },
    impact: { 
      type: String, 
      enum: ['high', 'medium', 'low'],
      default: 'medium'
    },
    userNeed: { type: String, required: true },
    painPoint: { type: String }
  }],
  
  // Success criteria and outcomes
  successCriteria: [epicCriteriaSchema],
  expectedOutcomes: [{
    outcome: { type: String, required: true },
    measurable: { type: Boolean, default: true },
    metric: { type: String },
    targetValue: { type: Number },
    currentValue: { type: Number, default: 0 }
  }],
  
  // Sizing and estimation
  storyPointEstimate: {
    type: Number,
    min: [0, 'Story points cannot be negative'],
    max: [1000, 'Story point estimate cannot exceed 1000']
  },
  tShirtSize: {
    type: String,
    enum: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    index: true
  },
  effortEstimate: {
    optimistic: { type: Number, min: 0 }, // in story points
    mostLikely: { type: Number, min: 0 },
    pessimistic: { type: Number, min: 0 },
    calculated: { type: Number, min: 0 } // (optimistic + 4*mostLikely + pessimistic) / 6
  },
  
  // Timeline and releases
  startDate: {
    type: Date
  },
  targetDate: {
    type: Date,
    required: [true, 'Target date is required']
  },
  actualStartDate: {
    type: Date
  },
  actualCompletionDate: {
    type: Date
  },
  releases: [releaseSchema],
  
  // Status and progress tracking
  status: {
    type: String,
    enum: ['draft', 'ready', 'in-progress', 'testing', 'done', 'cancelled'],
    default: 'draft',
    index: true
  },
  progress: {
    type: Number,
    min: 0,
    max: 100,
    default: 0
  },
  
  // Ownership and stakeholders
  epicOwner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Epic owner is required']
  },
  productOwner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Product owner is required']
  },
  stakeholders: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    role: { 
      type: String, 
      enum: ['sponsor', 'business-stakeholder', 'technical-stakeholder', 'end-user-representative'],
      required: true 
    },
    influence: {
      type: String,
      enum: ['high', 'medium', 'low'],
      default: 'medium'
    }
  }],
  
  // Dependencies and constraints
  dependencies: [{
    epic: { type: mongoose.Schema.Types.ObjectId, ref: 'Epic' },
    type: { 
      type: String, 
      enum: ['blocks', 'blocked-by', 'related-to', 'duplicate-of'],
      required: true 
    },
    description: { type: String, maxlength: 500 }
  }],
  constraints: [{
    type: { 
      type: String, 
      enum: ['technical', 'business', 'regulatory', 'resource', 'timeline'],
      required: true 
    },
    description: { type: String, required: true },
    impact: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium'
    }
  }],
  
  // Risk management
  risks: [{
    description: { type: String, required: true },
    category: {
      type: String,
      enum: ['technical', 'business', 'resource', 'timeline', 'market'],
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
    mitigation: { type: String, required: true },
    status: {
      type: String,
      enum: ['identified', 'mitigated', 'resolved', 'accepted'],
      default: 'identified'
    },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
  }],
  
  // Story breakdown
  stories: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ProductBacklog'
  }],
  totalStories: {
    type: Number,
    default: 0,
    min: 0
  },
  completedStories: {
    type: Number,
    default: 0,
    min: 0
  },
  
  // Acceptance criteria at epic level
  acceptanceCriteria: [{
    description: { type: String, required: true },
    isMet: { type: Boolean, default: false },
    verificationMethod: { type: String, required: true },
    priority: {
      type: String,
      enum: ['must-have', 'should-have', 'could-have'],
      default: 'must-have'
    }
  }],
  
  // Labels and categorization
  labels: [{
    type: String,
    trim: true,
    lowercase: true
  }],
  tags: [{
    type: String,
    trim: true,
    lowercase: true
  }],
  
  // Priority and ranking
  priority: {
    type: String,
    enum: ['critical', 'high', 'medium', 'low'],
    default: 'medium',
    index: true
  },
  rank: {
    type: Number,
    default: 0,
    index: true
  },
  
  // Communication and documentation
  communicationPlan: {
    updateFrequency: {
      type: String,
      enum: ['daily', 'weekly', 'bi-weekly', 'monthly'],
      default: 'weekly'
    },
    stakeholderMeetings: [{
      stakeholder: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      frequency: { type: String, required: true },
      purpose: { type: String, required: true }
    }]
  },
  
  // Feedback and validation
  feedback: [{
    from: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    category: {
      type: String,
      enum: ['scope', 'priority', 'timeline', 'value', 'technical', 'general'],
      required: true
    },
    content: { type: String, required: true, maxlength: 1000 },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium'
    },
    status: {
      type: String,
      enum: ['open', 'acknowledged', 'addressed', 'dismissed'],
      default: 'open'
    },
    providedAt: { type: Date, default: Date.now },
    response: { type: String, maxlength: 500 }
  }],
  
  // Tracking and metadata
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  lastUpdatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  
  // Archive and lifecycle
  isArchived: {
    type: Boolean,
    default: false,
    index: true
  },
  archivedAt: {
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
EpicSchema.index({ project: 1, theme: 1 });
EpicSchema.index({ status: 1, priority: 1 });
EpicSchema.index({ epicOwner: 1 });
EpicSchema.index({ targetDate: 1, status: 1 });
EpicSchema.index({ createdAt: -1 });

// Text search index
EpicSchema.index({ 
  title: 'text', 
  description: 'text', 
  businessValue: 'text',
  theme: 'text'
});

// Compound indexes
EpicSchema.index({ project: 1, status: 1, priority: 1 });
EpicSchema.index({ theme: 1, rank: 1 });

// Virtual for completion percentage
EpicSchema.virtual('completionPercentage').get(function() {
  if (this.totalStories === 0) return 0;
  return Math.round((this.completedStories / this.totalStories) * 100);
});

// Virtual for risk score
EpicSchema.virtual('riskScore').get(function() {
  if (this.risks.length === 0) return 0;
  
  const riskValues = { low: 1, medium: 3, high: 5 };
  const totalRisk = this.risks.reduce((acc, risk) => {
    const probability = riskValues[risk.probability] || 1;
    const impact = riskValues[risk.impact] || 1;
    return acc + (probability * impact);
  }, 0);
  
  return Math.min(25, totalRisk); // Cap at 25 (5x5)
});

// Virtual for days until target
EpicSchema.virtual('daysUntilTarget').get(function() {
  if (!this.targetDate) return null;
  const now = new Date();
  const target = new Date(this.targetDate);
  const diffTime = target - now;
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
});

// Instance method to update progress
EpicSchema.methods.updateProgress = function() {
  if (this.totalStories > 0) {
    this.progress = Math.round((this.completedStories / this.totalStories) * 100);
  }
  
  // Auto-update status based on progress
  if (this.progress >= 100 && this.status !== 'done') {
    this.status = 'done';
    this.actualCompletionDate = new Date();
  } else if (this.progress > 0 && this.status === 'ready') {
    this.status = 'in-progress';
    this.actualStartDate = this.actualStartDate || new Date();
  }
  
  this.lastUpdatedAt = new Date();
  return this.save();
};

// Instance method to add story
EpicSchema.methods.addStory = function(storyId) {
  if (!this.stories.includes(storyId)) {
    this.stories.push(storyId);
    this.totalStories = this.stories.length;
    this.lastUpdatedAt = new Date();
    return this.save();
  }
  return Promise.resolve(this);
};

// Instance method to mark story complete
EpicSchema.methods.markStoryComplete = function(storyId) {
  if (this.stories.includes(storyId)) {
    this.completedStories = Math.min(this.completedStories + 1, this.totalStories);
    this.updateProgress();
    return this.save();
  }
  throw new Error('Story not found in epic');
};

// Instance method to calculate effort estimate
EpicSchema.methods.calculateEffortEstimate = function() {
  const { optimistic, mostLikely, pessimistic } = this.effortEstimate;
  if (optimistic && mostLikely && pessimistic) {
    this.effortEstimate.calculated = Math.round(
      (optimistic + (4 * mostLikely) + pessimistic) / 6
    );
  }
  return this.effortEstimate.calculated;
};

// Static method to get epics by theme
EpicSchema.statics.getByTheme = function(theme, projectId = null) {
  const query = { theme, isArchived: false };
  if (projectId) {
    query.project = projectId;
  }
  
  return this.find(query)
    .populate('epicOwner', 'name email')
    .populate('productOwner', 'name email')
    .sort({ rank: 1, createdAt: -1 });
};

// Static method to get epic roadmap
EpicSchema.statics.getRoadmap = function(projectId, timeframe = 'quarter') {
  const now = new Date();
  let endDate;
  
  switch (timeframe) {
    case 'month':
      endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      break;
    case 'quarter':
      endDate = new Date(now.getFullYear(), now.getMonth() + 3, 0);
      break;
    case 'year':
      endDate = new Date(now.getFullYear() + 1, 0, 0);
      break;
    default:
      endDate = new Date(now.getFullYear(), now.getMonth() + 3, 0);
  }
  
  return this.find({
    project: projectId,
    targetDate: { $lte: endDate },
    status: { $in: ['ready', 'in-progress'] },
    isArchived: false
  })
    .populate('epicOwner', 'name email')
    .populate('stories', 'title status storyPoints')
    .sort({ targetDate: 1, priority: -1 });
};

// Pre-save middleware
EpicSchema.pre('save', function(next) {
  this.lastUpdatedAt = new Date();
  
  // Calculate effort estimate if values provided
  if (this.isModified('effortEstimate')) {
    this.calculateEffortEstimate();
  }
  
  // Update story counts
  if (this.isModified('stories')) {
    this.totalStories = this.stories.length;
  }
  
  next();
});

module.exports = mongoose.model('Epic', EpicSchema);