const mongoose = require('mongoose');

/**
 * Risk Management Model
 * Comprehensive risk identification, assessment, mitigation tracking, and escalation workflows
 */

// Risk Assessment Schema
const riskAssessmentSchema = new mongoose.Schema({
  probability: {
    type: String,
    enum: ['very-low', 'low', 'medium', 'high', 'very-high'],
    required: true
  },
  impact: {
    type: String,
    enum: ['negligible', 'minor', 'moderate', 'major', 'catastrophic'],
    required: true
  },
  riskScore: {
    type: Number,
    min: 1,
    max: 25,
    required: true
  },
  riskLevel: {
    type: String,
    enum: ['low', 'medium', 'high', 'critical'],
    required: true
  },
  assessedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  assessedAt: {
    type: Date,
    default: Date.now
  },
  methodology: {
    type: String,
    enum: ['qualitative', 'quantitative', 'semi-quantitative'],
    default: 'qualitative'
  },
  confidence: {
    type: String,
    enum: ['low', 'medium', 'high'],
    default: 'medium'
  },
  rationale: {
    type: String,
    maxlength: 1000
  }
});

// Mitigation Action Schema
const mitigationActionSchema = new mongoose.Schema({
  strategy: {
    type: String,
    enum: ['avoid', 'mitigate', 'transfer', 'accept'],
    required: true
  },
  action: {
    type: String,
    required: true,
    maxlength: 500
  },
  description: {
    type: String,
    maxlength: 1000
  },
  assignedTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  dueDate: {
    type: Date,
    required: true
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    default: 'medium'
  },
  status: {
    type: String,
    enum: ['planned', 'in-progress', 'completed', 'cancelled', 'overdue'],
    default: 'planned'
  },
  effort: {
    hours: Number,
    cost: Number,
    resources: [String]
  },
  effectiveness: {
    expectedReduction: {
      type: Number,
      min: 0,
      max: 100
    },
    actualReduction: {
      type: Number,
      min: 0,
      max: 100
    },
    measuredAt: Date
  },
  progress: {
    percentage: {
      type: Number,
      min: 0,
      max: 100,
      default: 0
    },
    milestones: [{
      name: String,
      completed: Boolean,
      completedAt: Date
    }],
    notes: String
  }
}, {
  timestamps: true
});

// Risk Impact Schema
const riskImpactSchema = new mongoose.Schema({
  category: {
    type: String,
    enum: ['schedule', 'budget', 'scope', 'quality', 'resources', 'technical', 'business'],
    required: true
  },
  description: {
    type: String,
    required: true,
    maxlength: 500
  },
  quantification: {
    timeDelay: Number, // in days
    costIncrease: Number, // in currency
    scopeReduction: Number, // percentage
    qualityImpact: {
      type: String,
      enum: ['none', 'minimal', 'moderate', 'significant', 'severe']
    }
  },
  affectedItems: [{
    itemType: {
      type: String,
      enum: ['sprint', 'epic', 'user-story', 'feature', 'release']
    },
    itemId: mongoose.Schema.Types.ObjectId,
    impactLevel: {
      type: String,
      enum: ['low', 'medium', 'high']
    }
  }]
});

// Risk Trigger Schema
const riskTriggerSchema = new mongoose.Schema({
  condition: {
    type: String,
    required: true,
    maxlength: 300
  },
  threshold: {
    metric: String,
    operator: {
      type: String,
      enum: ['>', '<', '>=', '<=', '==', '!=']
    },
    value: mongoose.Schema.Types.Mixed
  },
  monitoringFrequency: {
    type: String,
    enum: ['daily', 'weekly', 'bi-weekly', 'monthly', 'on-demand'],
    default: 'weekly'
  },
  lastChecked: Date,
  isActive: {
    type: Boolean,
    default: true
  }
});

// Risk History Schema
const riskHistorySchema = new mongoose.Schema({
  action: {
    type: String,
    enum: ['created', 'updated', 'assessed', 'escalated', 'mitigated', 'closed', 'reopened'],
    required: true
  },
  performedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  timestamp: {
    type: Date,
    default: Date.now
  },
  changes: {
    field: String,
    oldValue: mongoose.Schema.Types.Mixed,
    newValue: mongoose.Schema.Types.Mixed
  },
  notes: {
    type: String,
    maxlength: 500
  },
  attachments: [{
    filename: String,
    url: String,
    uploadedAt: Date
  }]
});

// Main Risk Schema
const riskSchema = new mongoose.Schema({
  // Basic Information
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
  category: {
    type: String,
    enum: ['technical', 'operational', 'financial', 'strategic', 'compliance', 'external', 'resource'],
    required: true
  },
  type: {
    type: String,
    enum: ['project', 'product', 'process', 'organizational'],
    required: true
  },
  
  // Project Association
  project: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Project',
    required: true
  },
  sprint: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Sprint'
  },
  epic: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Epic'
  },
  
  // Risk Details
  source: {
    type: String,
    enum: ['internal', 'external', 'technical', 'business', 'regulatory'],
    required: true
  },
  rootCause: {
    type: String,
    maxlength: 1000
  },
  assumptions: [String],
  constraints: [String],
  
  // Assessment
  currentAssessment: riskAssessmentSchema,
  initialAssessment: riskAssessmentSchema,
  assessmentHistory: [riskAssessmentSchema],
  
  // Impact Analysis
  impacts: [riskImpactSchema],
  
  // Mitigation
  mitigationActions: [mitigationActionSchema],
  mitigationStrategy: {
    type: String,
    enum: ['avoid', 'mitigate', 'transfer', 'accept'],
    required: true
  },
  contingencyPlan: {
    description: String,
    triggers: [riskTriggerSchema],
    actions: [String],
    resources: [String],
    timeline: String
  },
  
  // Status and Lifecycle
  status: {
    type: String,
    enum: ['identified', 'assessed', 'mitigating', 'monitoring', 'escalated', 'closed', 'materialized'],
    default: 'identified'
  },
  phase: {
    type: String,
    enum: ['planning', 'development', 'testing', 'deployment', 'maintenance'],
    required: true
  },
  
  // Ownership and Responsibility
  owner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  assignedTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  stakeholders: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    role: {
      type: String,
      enum: ['owner', 'assignee', 'reviewer', 'informed']
    },
    notifications: {
      type: Boolean,
      default: true
    }
  }],
  
  // Timing
  identifiedDate: {
    type: Date,
    default: Date.now
  },
  targetResolutionDate: Date,
  actualResolutionDate: Date,
  reviewDate: Date,
  
  // Monitoring and Triggers
  triggers: [riskTriggerSchema],
  monitoringFrequency: {
    type: String,
    enum: ['daily', 'weekly', 'bi-weekly', 'monthly'],
    default: 'weekly'
  },
  lastReviewed: Date,
  nextReview: Date,
  
  // Escalation
  escalationLevel: {
    type: Number,
    min: 0,
    max: 5,
    default: 0
  },
  escalationThreshold: {
    riskScore: Number,
    timeOverdue: Number // in days
  },
  escalatedTo: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    level: Number,
    escalatedAt: Date,
    resolved: Boolean
  }],
  
  // Dependencies
  dependencies: [{
    riskId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Risk'
    },
    relationshipType: {
      type: String,
      enum: ['blocks', 'blocked-by', 'related', 'causes', 'caused-by']
    },
    description: String
  }],
  
  // Documentation
  attachments: [{
    filename: String,
    url: String,
    description: String,
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    uploadedAt: {
      type: Date,
      default: Date.now
    }
  }],
  
  // History and Audit Trail
  history: [riskHistorySchema],
  
  // Metrics and KPIs
  metrics: {
    timeToIdentification: Number, // in hours
    timeToAssessment: Number, // in hours
    timeToMitigation: Number, // in hours
    timeToResolution: Number, // in hours
    mitigationEffectiveness: Number, // percentage
    costOfMitigation: Number,
    costOfMaterialization: Number
  },
  
  // Tags and Classification
  tags: [String],
  severity: {
    type: String,
    enum: ['low', 'medium', 'high', 'critical'],
    required: true
  },
  urgency: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    required: true
  },
  
  // Integration
  externalReferences: [{
    system: String,
    reference: String,
    url: String
  }],
  
  // Configuration
  isTemplate: {
    type: Boolean,
    default: false
  },
  isArchived: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true,
  collection: 'risks'
});

// Indexes for performance
riskSchema.index({ project: 1, status: 1 });
riskSchema.index({ owner: 1, status: 1 });
riskSchema.index({ 'currentAssessment.riskLevel': 1 });
riskSchema.index({ severity: 1, urgency: 1 });
riskSchema.index({ phase: 1, status: 1 });
riskSchema.index({ tags: 1 });
riskSchema.index({ identifiedDate: -1 });
riskSchema.index({ nextReview: 1 });

// Virtual for risk priority (combination of severity and urgency)
riskSchema.virtual('priority').get(function() {
  const severityWeight = { low: 1, medium: 2, high: 3, critical: 4 };
  const urgencyWeight = { low: 1, medium: 2, high: 3, urgent: 4 };
  
  const score = severityWeight[this.severity] + urgencyWeight[this.urgency];
  
  if (score <= 2) return 'low';
  if (score <= 4) return 'medium';
  if (score <= 6) return 'high';
  return 'critical';
});

// Virtual for days since identification
riskSchema.virtual('daysSinceIdentification').get(function() {
  return Math.floor((Date.now() - this.identifiedDate) / (1000 * 60 * 60 * 24));
});

// Virtual for days until target resolution
riskSchema.virtual('daysUntilResolution').get(function() {
  if (!this.targetResolutionDate) return null;
  return Math.floor((this.targetResolutionDate - Date.now()) / (1000 * 60 * 60 * 24));
});

// Virtual for overdue status
riskSchema.virtual('isOverdue').get(function() {
  if (!this.targetResolutionDate) return false;
  return Date.now() > this.targetResolutionDate && this.status !== 'closed';
});

// Method to calculate risk score
riskSchema.methods.calculateRiskScore = function() {
  if (!this.currentAssessment) return 0;
  
  const probabilityScores = {
    'very-low': 1,
    'low': 2,
    'medium': 3,
    'high': 4,
    'very-high': 5
  };
  
  const impactScores = {
    'negligible': 1,
    'minor': 2,
    'moderate': 3,
    'major': 4,
    'catastrophic': 5
  };
  
  const probScore = probabilityScores[this.currentAssessment.probability] || 3;
  const impactScore = impactScores[this.currentAssessment.impact] || 3;
  
  return probScore * impactScore;
};

// Method to determine risk level based on score
riskSchema.methods.getRiskLevel = function() {
  const score = this.calculateRiskScore();
  
  if (score <= 6) return 'low';
  if (score <= 12) return 'medium';
  if (score <= 20) return 'high';
  return 'critical';
};

// Method to check if escalation is needed
riskSchema.methods.needsEscalation = function() {
  const currentScore = this.calculateRiskScore();
  const threshold = this.escalationThreshold?.riskScore || 15;
  
  if (currentScore >= threshold) return true;
  
  if (this.isOverdue && this.escalationThreshold?.timeOverdue) {
    const daysOverdue = Math.abs(this.daysUntilResolution);
    return daysOverdue >= this.escalationThreshold.timeOverdue;
  }
  
  return false;
};

// Method to get active mitigation actions
riskSchema.methods.getActiveMitigations = function() {
  return this.mitigationActions.filter(action => 
    ['planned', 'in-progress'].includes(action.status)
  );
};

// Method to get mitigation progress
riskSchema.methods.getMitigationProgress = function() {
  const actions = this.mitigationActions;
  if (actions.length === 0) return 0;
  
  const totalProgress = actions.reduce((sum, action) => sum + action.progress.percentage, 0);
  return Math.round(totalProgress / actions.length);
};

// Static method to get risk analytics
riskSchema.statics.getRiskAnalytics = async function(projectId = null) {
  const matchStage = projectId ? { project: mongoose.Types.ObjectId(projectId) } : {};
  
  const pipeline = [
    { $match: matchStage },
    {
      $group: {
        _id: null,
        totalRisks: { $sum: 1 },
        openRisks: {
          $sum: { $cond: [{ $ne: ['$status', 'closed'] }, 1, 0] }
        },
        criticalRisks: {
          $sum: { $cond: [{ $eq: ['$severity', 'critical'] }, 1, 0] }
        },
        highRisks: {
          $sum: { $cond: [{ $eq: ['$severity', 'high'] }, 1, 0] }
        },
        overdueRisks: {
          $sum: { 
            $cond: [
              { 
                $and: [
                  { $ne: ['$targetResolutionDate', null] },
                  { $lt: ['$targetResolutionDate', new Date()] },
                  { $ne: ['$status', 'closed'] }
                ]
              }, 
              1, 
              0
            ]
          }
        },
        avgRiskScore: {
          $avg: '$currentAssessment.riskScore'
        }
      }
    }
  ];
  
  const results = await this.aggregate(pipeline);
  return results[0] || {
    totalRisks: 0,
    openRisks: 0,
    criticalRisks: 0,
    highRisks: 0,
    overdueRisks: 0,
    avgRiskScore: 0
  };
};

// Static method to get risks by category
riskSchema.statics.getRisksByCategory = async function(projectId = null) {
  const matchStage = projectId ? { project: mongoose.Types.ObjectId(projectId) } : {};
  
  const pipeline = [
    { $match: matchStage },
    {
      $group: {
        _id: '$category',
        count: { $sum: 1 },
        avgScore: { $avg: '$currentAssessment.riskScore' },
        criticalCount: {
          $sum: { $cond: [{ $eq: ['$severity', 'critical'] }, 1, 0] }
        }
      }
    },
    { $sort: { count: -1 } }
  ];
  
  return await this.aggregate(pipeline);
};

// Pre-save middleware to update risk scores and levels
riskSchema.pre('save', function(next) {
  if (this.currentAssessment) {
    this.currentAssessment.riskScore = this.calculateRiskScore();
    this.currentAssessment.riskLevel = this.getRiskLevel();
  }
  
  // Set next review date if not set
  if (!this.nextReview && this.monitoringFrequency) {
    const days = {
      'daily': 1,
      'weekly': 7,
      'bi-weekly': 14,
      'monthly': 30
    }[this.monitoringFrequency] || 7;
    
    this.nextReview = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  }
  
  next();
});

// Pre-save middleware to add history entry
riskSchema.pre('save', function(next) {
  if (this.isNew) {
    this.history.push({
      action: 'created',
      performedBy: this.owner,
      notes: 'Risk created'
    });
  } else if (this.isModified()) {
    // Track significant changes
    const modifiedPaths = this.modifiedPaths();
    const importantPaths = ['status', 'severity', 'currentAssessment', 'mitigationActions'];
    
    if (modifiedPaths.some(path => importantPaths.some(imp => path.includes(imp)))) {
      this.history.push({
        action: 'updated',
        performedBy: this.assignedTo || this.owner,
        notes: `Updated: ${modifiedPaths.join(', ')}`
      });
    }
  }
  
  next();
});

module.exports = mongoose.model('Risk', riskSchema);
