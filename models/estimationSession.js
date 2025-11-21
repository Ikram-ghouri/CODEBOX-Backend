const mongoose = require('mongoose');

/**
 * Estimation Session Schema
 * Handles Planning Poker and other SCRUM estimation techniques
 * Following SCRUM methodology and Jira best practices
 */

const estimateSchema = new mongoose.Schema({
  estimator: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  value: {
    type: Number,
    required: true,
    min: 0
  },
  confidence: {
    type: String,
    enum: ['low', 'medium', 'high'],
    default: 'medium'
  },
  reasoning: {
    type: String,
    maxlength: [500, 'Reasoning cannot exceed 500 characters']
  },
  submittedAt: {
    type: Date,
    default: Date.now
  },
  isRevealed: {
    type: Boolean,
    default: false
  }
}, { _id: false });

const discussionSchema = new mongoose.Schema({
  participant: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  message: {
    type: String,
    required: true,
    maxlength: [1000, 'Message cannot exceed 1000 characters']
  },
  timestamp: {
    type: Date,
    default: Date.now
  },
  messageType: {
    type: String,
    enum: ['question', 'clarification', 'concern', 'assumption', 'fact'],
    default: 'question'
  }
}, { _id: false });

const EstimationSessionSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Session title is required'],
    trim: true,
    maxlength: [200, 'Title cannot exceed 200 characters']
  },
  description: {
    type: String,
    trim: true,
    maxlength: [1000, 'Description cannot exceed 1000 characters']
  },
  
  // Session context
  project: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Project',
    required: [true, 'Project is required'],
    index: true
  },
  sprint: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Sprint'
  },
  
  // Items being estimated
  items: [{
    productBacklogItem: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProductBacklog',
      required: true
    },
    estimates: [estimateSchema],
    finalEstimate: {
      type: Number,
      min: 0
    },
    consensusReached: {
      type: Boolean,
      default: false
    },
    estimationMethod: {
      type: String,
      enum: ['planning-poker', 't-shirt-sizing', 'relative-estimation', 'dot-voting'],
      default: 'planning-poker'
    },
    completedAt: {
      type: Date
    },
    notes: {
      type: String,
      maxlength: [500, 'Notes cannot exceed 500 characters']
    }
  }],
  
  // Estimation technique configuration
  estimationTechnique: {
    type: String,
    enum: ['planning-poker', 't-shirt-sizing', 'relative-estimation', 'dot-voting', 'affinity-mapping'],
    default: 'planning-poker',
    required: true
  },
  
  // Planning Poker specific settings
  planningPokerConfig: {
    cardSet: {
      type: String,
      enum: ['fibonacci', 'modified-fibonacci', 'powers-of-2', 't-shirt', 'custom'],
      default: 'fibonacci'
    },
    customValues: [{
      type: String,
      trim: true
    }],
    allowHalfPoints: {
      type: Boolean,
      default: false
    },
    timeLimit: {
      type: Number, // minutes per item
      min: 1,
      max: 60,
      default: 15
    }
  },
  
  // Fibonacci sequences for Planning Poker
  fibonacciSequence: {
    type: [Number],
    default: [0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89]
  },
  modifiedFibonacciSequence: {
    type: [Number],
    default: [0, 0.5, 1, 2, 3, 5, 8, 13, 20, 40, 100]
  },
  
  // T-shirt sizing
  tShirtSizes: {
    type: [String],
    default: ['XS', 'S', 'M', 'L', 'XL', 'XXL']
  },
  tShirtToPoints: {
    type: Map,
    of: Number,
    default: new Map([
      ['XS', 1],
      ['S', 2],
      ['M', 5],
      ['L', 8],
      ['XL', 13],
      ['XXL', 21]
    ])
  },
  
  // Session participants
  facilitator: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Facilitator is required']
  },
  participants: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    role: {
      type: String,
      enum: ['developer', 'tester', 'product-owner', 'scrum-master', 'stakeholder'],
      required: true
    },
    canEstimate: {
      type: Boolean,
      default: true
    },
    joinedAt: {
      type: Date,
      default: Date.now
    },
    isActive: {
      type: Boolean,
      default: true
    }
  }],
  
  // Session lifecycle
  status: {
    type: String,
    enum: ['planned', 'active', 'paused', 'completed', 'cancelled'],
    default: 'planned',
    index: true
  },
  startedAt: {
    type: Date
  },
  completedAt: {
    type: Date
  },
  duration: {
    type: Number, // minutes
    min: 0
  },
  
  // Current state during session
  currentItem: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ProductBacklog'
  },
  estimatesRevealed: {
    type: Boolean,
    default: false
  },
  roundNumber: {
    type: Number,
    default: 1,
    min: 1
  },
  
  // Discussion and collaboration
  discussions: [discussionSchema],
  
  // Session rules and guidelines
  rules: {
    allowEstimateChanges: {
      type: Boolean,
      default: true
    },
    requireConsensus: {
      type: Boolean,
      default: true
    },
    maxRounds: {
      type: Number,
      default: 3,
      min: 1,
      max: 10
    },
    anonymousEstimates: {
      type: Boolean,
      default: true
    },
    allowObservers: {
      type: Boolean,
      default: true
    }
  },
  
  // Session outcomes and insights
  outcomes: {
    totalItemsEstimated: {
      type: Number,
      default: 0,
      min: 0
    },
    averageEstimationTime: {
      type: Number, // minutes
      default: 0
    },
    consensusRate: {
      type: Number, // percentage
      min: 0,
      max: 100,
      default: 0
    },
    participationRate: {
      type: Number, // percentage
      min: 0,
      max: 100,
      default: 0
    },
    mostDebatedItems: [{
      item: { type: mongoose.Schema.Types.ObjectId, ref: 'ProductBacklog' },
      discussionCount: { type: Number, default: 0 },
      estimateVariance: { type: Number, default: 0 }
    }]
  },
  
  // Team learning and retrospective
  sessionRetrospective: {
    whatWorkedWell: [{
      type: String,
      maxlength: 200
    }],
    whatCanImprove: [{
      type: String,
      maxlength: 200
    }],
    actionItems: [{
      description: { type: String, required: true },
      assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      dueDate: { type: Date }
    }],
    teamFeedback: [{
      participant: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      overallSatisfaction: { type: Number, min: 1, max: 5 },
      processClarity: { type: Number, min: 1, max: 5 },
      teamCollaboration: { type: Number, min: 1, max: 5 },
      comments: { type: String, maxlength: 300 }
    }]
  },
  
  // Integration with external tools
  integrations: {
    jiraSync: {
      enabled: { type: Boolean, default: false },
      lastSyncAt: { type: Date },
      syncStatus: { type: String, enum: ['pending', 'success', 'failed'], default: 'pending' }
    },
    slackNotifications: {
      enabled: { type: Boolean, default: false },
      channelId: { type: String },
      webhookUrl: { type: String }
    }
  },
  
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
EstimationSessionSchema.index({ project: 1, status: 1 });
EstimationSessionSchema.index({ facilitator: 1, createdAt: -1 });
EstimationSessionSchema.index({ sprint: 1 });
EstimationSessionSchema.index({ status: 1, startedAt: -1 });

// Virtual for average estimate variance
EstimationSessionSchema.virtual('averageEstimateVariance').get(function() {
  let totalVariance = 0;
  let itemCount = 0;
  
  this.items.forEach(item => {
    if (item.estimates.length > 1) {
      const estimates = item.estimates.map(e => e.value);
      const avg = estimates.reduce((a, b) => a + b, 0) / estimates.length;
      const variance = estimates.reduce((sum, estimate) => {
        return sum + Math.pow(estimate - avg, 2);
      }, 0) / estimates.length;
      
      totalVariance += variance;
      itemCount++;
    }
  });
  
  return itemCount > 0 ? totalVariance / itemCount : 0;
});

// Virtual for session health score
EstimationSessionSchema.virtual('sessionHealthScore').get(function() {
  let score = 0;
  let factors = 0;
  
  // Participation rate (30%)
  if (this.outcomes.participationRate) {
    score += this.outcomes.participationRate * 0.3;
    factors++;
  }
  
  // Consensus rate (30%)
  if (this.outcomes.consensusRate) {
    score += this.outcomes.consensusRate * 0.3;
    factors++;
  }
  
  // Time efficiency (20%)
  if (this.outcomes.averageEstimationTime && this.planningPokerConfig.timeLimit) {
    const efficiency = Math.max(0, 100 - ((this.outcomes.averageEstimationTime / this.planningPokerConfig.timeLimit) * 100));
    score += efficiency * 0.2;
    factors++;
  }
  
  // Low variance (20%)
  const variance = this.averageEstimateVariance;
  if (variance !== undefined) {
    const varianceScore = Math.max(0, 100 - (variance * 10)); // Assume variance of 10 = 0 score
    score += varianceScore * 0.2;
    factors++;
  }
  
  return factors > 0 ? Math.round(score / factors) : 0;
});

// Instance method to start session
EstimationSessionSchema.methods.startSession = function() {
  this.status = 'active';
  this.startedAt = new Date();
  this.lastUpdatedAt = new Date();
  return this.save();
};

// Instance method to add estimate
EstimationSessionSchema.methods.addEstimate = function(itemId, estimatorId, value, confidence = 'medium', reasoning = '') {
  const item = this.items.find(i => i.productBacklogItem.toString() === itemId.toString());
  if (!item) {
    throw new Error('Item not found in estimation session');
  }
  
  // Remove existing estimate from same estimator
  item.estimates = item.estimates.filter(e => e.estimator.toString() !== estimatorId.toString());
  
  // Add new estimate
  item.estimates.push({
    estimator: estimatorId,
    value,
    confidence,
    reasoning,
    submittedAt: new Date(),
    isRevealed: this.estimatesRevealed
  });
  
  this.lastUpdatedAt = new Date();
  return this.save();
};

// Instance method to reveal estimates
EstimationSessionSchema.methods.revealEstimates = function(itemId) {
  const item = this.items.find(i => i.productBacklogItem.toString() === itemId.toString());
  if (!item) {
    throw new Error('Item not found in estimation session');
  }
  
  item.estimates.forEach(estimate => {
    estimate.isRevealed = true;
  });
  
  this.estimatesRevealed = true;
  this.lastUpdatedAt = new Date();
  return this.save();
};

// Instance method to finalize estimate
EstimationSessionSchema.methods.finalizeEstimate = function(itemId, finalValue, notes = '') {
  const item = this.items.find(i => i.productBacklogItem.toString() === itemId.toString());
  if (!item) {
    throw new Error('Item not found in estimation session');
  }
  
  item.finalEstimate = finalValue;
  item.consensusReached = true;
  item.completedAt = new Date();
  item.notes = notes;
  
  this.outcomes.totalItemsEstimated++;
  this.lastUpdatedAt = new Date();
  
  return this.save();
};

// Instance method to calculate consensus
EstimationSessionSchema.methods.checkConsensus = function(itemId, threshold = 2) {
  const item = this.items.find(i => i.productBacklogItem.toString() === itemId.toString());
  if (!item || item.estimates.length < 2) {
    return false;
  }
  
  const estimates = item.estimates.map(e => e.value);
  const max = Math.max(...estimates);
  const min = Math.min(...estimates);
  
  return (max - min) <= threshold;
};

// Instance method to get estimate statistics
EstimationSessionSchema.methods.getEstimateStats = function(itemId) {
  const item = this.items.find(i => i.productBacklogItem.toString() === itemId.toString());
  if (!item || item.estimates.length === 0) {
    return null;
  }
  
  const estimates = item.estimates.map(e => e.value);
  const sum = estimates.reduce((a, b) => a + b, 0);
  const avg = sum / estimates.length;
  const sortedEstimates = estimates.sort((a, b) => a - b);
  
  return {
    count: estimates.length,
    min: Math.min(...estimates),
    max: Math.max(...estimates),
    average: Math.round(avg * 100) / 100,
    median: sortedEstimates[Math.floor(sortedEstimates.length / 2)],
    range: Math.max(...estimates) - Math.min(...estimates),
    variance: estimates.reduce((sum, estimate) => {
      return sum + Math.pow(estimate - avg, 2);
    }, 0) / estimates.length
  };
};

// Instance method to complete session
EstimationSessionSchema.methods.completeSession = function() {
  this.status = 'completed';
  this.completedAt = new Date();
  
  // Calculate final metrics
  const totalItems = this.items.length;
  const completedItems = this.items.filter(i => i.consensusReached).length;
  
  if (totalItems > 0) {
    this.outcomes.consensusRate = Math.round((completedItems / totalItems) * 100);
  }
  
  if (this.startedAt && this.completedAt) {
    this.duration = Math.round((this.completedAt - this.startedAt) / (1000 * 60)); // minutes
    
    if (completedItems > 0) {
      this.outcomes.averageEstimationTime = Math.round(this.duration / completedItems);
    }
  }
  
  this.lastUpdatedAt = new Date();
  return this.save();
};

// Static method to get Fibonacci values
EstimationSessionSchema.statics.getFibonacciSequence = function(type = 'standard') {
  const sequences = {
    standard: [0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89],
    modified: [0, 0.5, 1, 2, 3, 5, 8, 13, 20, 40, 100],
    strict: [1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144]
  };
  
  return sequences[type] || sequences.standard;
};

// Static method to get active sessions
EstimationSessionSchema.statics.getActiveSessions = function(userId = null) {
  const query = { status: 'active' };
  
  if (userId) {
    query.$or = [
      { facilitator: userId },
      { 'participants.user': userId }
    ];
  }
  
  return this.find(query)
    .populate('facilitator', 'name email')
    .populate('participants.user', 'name email')
    .populate('currentItem', 'title userStory')
    .sort({ startedAt: -1 });
};

// Pre-save middleware
EstimationSessionSchema.pre('save', function(next) {
  this.lastUpdatedAt = new Date();
  
  // Calculate participation rate
  if (this.participants.length > 0) {
    const activeParticipants = this.participants.filter(p => p.isActive).length;
    this.outcomes.participationRate = Math.round((activeParticipants / this.participants.length) * 100);
  }
  
  next();
});

module.exports = mongoose.model('EstimationSession', EstimationSessionSchema);