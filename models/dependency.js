const mongoose = require('mongoose');

// Dependency types and relationships
const dependencyTypes = {
  FINISH_TO_START: 'finish_to_start',     // Most common: predecessor must finish before successor starts
  START_TO_START: 'start_to_start',       // Both items start together
  FINISH_TO_FINISH: 'finish_to_finish',   // Both items finish together
  START_TO_FINISH: 'start_to_finish',     // Successor can't finish until predecessor starts
  BLOCKS: 'blocks',                       // One item blocks another
  ENABLES: 'enables',                     // One item enables another
  RELATES_TO: 'relates_to'                // General relationship
};

const dependencyStatus = {
  ACTIVE: 'active',
  RESOLVED: 'resolved',
  BROKEN: 'broken',
  SUSPENDED: 'suspended'
};

const criticality = {
  LOW: 'low',
  MEDIUM: 'medium',
  HIGH: 'high',
  CRITICAL: 'critical'
};

const workItemTypes = {
  TASK: 'task',
  EPIC: 'epic',
  SPRINT: 'sprint',
  PROJECT: 'project',
  FEATURE: 'feature',
  USER_STORY: 'user_story',
  BUG: 'bug',
  MILESTONE: 'milestone'
};

// Individual dependency schema
const dependencySchema = new mongoose.Schema({
  // Basic dependency information
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 200
  },
  description: {
    type: String,
    trim: true,
    maxlength: 1000
  },
  
  // Dependency relationship
  type: {
    type: String,
    enum: Object.values(dependencyTypes),
    required: true,
    default: dependencyTypes.FINISH_TO_START
  },
  
  // Source (predecessor) work item
  source: {
    itemType: {
      type: String,
      enum: Object.values(workItemTypes),
      required: true
    },
    itemId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      refPath: 'source.itemType'
    },
    itemTitle: String, // Denormalized for performance
    itemStatus: String, // Denormalized for performance
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project'
    }
  },
  
  // Target (successor) work item
  target: {
    itemType: {
      type: String,
      enum: Object.values(workItemTypes),
      required: true
    },
    itemId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      refPath: 'target.itemType'
    },
    itemTitle: String, // Denormalized for performance
    itemStatus: String, // Denormalized for performance
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project'
    }
  },
  
  // Dependency metadata
  status: {
    type: String,
    enum: Object.values(dependencyStatus),
    default: dependencyStatus.ACTIVE
  },
  
  criticality: {
    type: String,
    enum: Object.values(criticality),
    default: criticality.MEDIUM
  },
  
  // Timing and constraints
  lag: {
    type: Number,
    default: 0,
    min: 0
  }, // Days between predecessor finish and successor start
  
  leadTime: {
    type: Number,
    default: 0,
    min: 0
  }, // Days successor can start before predecessor finishes
  
  // Expected dates based on dependency
  expectedStartDate: Date,
  expectedEndDate: Date,
  
  // Risk and impact assessment
  impactAssessment: {
    delayRisk: {
      type: String,
      enum: Object.values(criticality),
      default: criticality.MEDIUM
    },
    costImpact: {
      type: String,
      enum: ['none', 'low', 'medium', 'high', 'severe'],
      default: 'low'
    },
    qualityImpact: {
      type: String,
      enum: ['none', 'low', 'medium', 'high', 'severe'],
      default: 'low'
    },
    scopeImpact: {
      type: String,
      enum: ['none', 'low', 'medium', 'high', 'severe'],
      default: 'low'
    }
  },
  
  // Violation tracking
  violations: [{
    type: {
      type: String,
      enum: ['timing', 'constraint', 'circular', 'resource']
    },
    description: String,
    detectedAt: {
      type: Date,
      default: Date.now
    },
    resolvedAt: Date,
    severity: {
      type: String,
      enum: Object.values(criticality)
    }
  }],
  
  // Resolution and mitigation
  mitigation: {
    strategy: {
      type: String,
      enum: ['ignore', 'workaround', 'reschedule', 'resource_adjustment', 'scope_change']
    },
    description: String,
    implementedAt: Date,
    implementedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }
  },
  
  // Audit trail
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  verifiedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  verifiedAt: Date,
  
  // Auto-detection metadata
  autoDetected: {
    type: Boolean,
    default: false
  },
  detectionMethod: {
    type: String,
    enum: ['manual', 'task_analysis', 'timeline_analysis', 'resource_analysis', 'ai_suggestion']
  },
  confidence: {
    type: Number,
    min: 0,
    max: 1,
    default: 1.0
  },
  
  // Notes and comments
  notes: [{
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    content: String,
    createdAt: {
      type: Date,
      default: Date.now
    }
  }],
  
  // Tags for categorization
  tags: [String],
  
  // External references
  externalReferences: [{
    system: String,
    id: String,
    url: String
  }]
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for performance
dependencySchema.index({ 'source.itemId': 1, 'source.itemType': 1 });
dependencySchema.index({ 'target.itemId': 1, 'target.itemType': 1 });
dependencySchema.index({ 'source.project': 1 });
dependencySchema.index({ 'target.project': 1 });
dependencySchema.index({ status: 1 });
dependencySchema.index({ criticality: 1 });
dependencySchema.index({ type: 1 });
dependencySchema.index({ createdAt: -1 });
dependencySchema.index({ expectedStartDate: 1 });
dependencySchema.index({ expectedEndDate: 1 });

// Compound indexes for common queries
dependencySchema.index({ 'source.project': 1, status: 1, criticality: 1 });
dependencySchema.index({ 'target.project': 1, status: 1, criticality: 1 });

// Virtual properties
dependencySchema.virtual('isViolated').get(function() {
  return this.violations.some(v => !v.resolvedAt);
});

dependencySchema.virtual('isOverdue').get(function() {
  if (!this.expectedEndDate) return false;
  return new Date() > this.expectedEndDate && this.status === dependencyStatus.ACTIVE;
});

dependencySchema.virtual('riskScore').get(function() {
  let score = 0;
  
  // Base score from criticality
  const criticalityScores = { low: 1, medium: 2, high: 3, critical: 4 };
  score += criticalityScores[this.criticality] || 1;
  
  // Add violations impact
  score += this.violations.filter(v => !v.resolvedAt).length * 2;
  
  // Add overdue penalty
  if (this.isOverdue) score += 3;
  
  // Impact assessment
  const impactScores = { none: 0, low: 1, medium: 2, high: 3, severe: 4 };
  score += impactScores[this.impactAssessment.delayRisk] || 0;
  score += impactScores[this.impactAssessment.costImpact] || 0;
  
  return Math.min(score, 10); // Cap at 10
});

dependencySchema.virtual('healthStatus').get(function() {
  if (this.riskScore >= 7) return 'critical';
  if (this.riskScore >= 5) return 'warning';
  if (this.riskScore >= 3) return 'attention';
  return 'healthy';
});

// Pre-save middleware
dependencySchema.pre('save', function(next) {
  // Prevent self-dependencies
  if (this.source.itemId.equals(this.target.itemId) && this.source.itemType === this.target.itemType) {
    return next(new Error('Cannot create dependency from item to itself'));
  }
  
  // Update timestamps
  if (this.isModified() && !this.isNew) {
    this.updatedAt = new Date();
  }
  
  next();
});

// Instance methods
dependencySchema.methods.addViolation = function(type, description, severity = 'medium') {
  this.violations.push({
    type,
    description,
    severity,
    detectedAt: new Date()
  });
  return this.save();
};

dependencySchema.methods.resolveViolation = function(violationId, resolvedBy) {
  const violation = this.violations.id(violationId);
  if (violation) {
    violation.resolvedAt = new Date();
    return this.save();
  }
  throw new Error('Violation not found');
};

dependencySchema.methods.updateExpectedDates = function(startDate, endDate) {
  this.expectedStartDate = startDate;
  this.expectedEndDate = endDate;
  return this.save();
};

dependencySchema.methods.applyMitigation = function(strategy, description, implementedBy) {
  this.mitigation = {
    strategy,
    description,
    implementedAt: new Date(),
    implementedBy
  };
  return this.save();
};

dependencySchema.methods.verify = function(verifiedBy) {
  this.verifiedBy = verifiedBy;
  this.verifiedAt = new Date();
  return this.save();
};

// Static methods
dependencySchema.statics.findByWorkItem = function(itemType, itemId) {
  return this.find({
    $or: [
      { 'source.itemType': itemType, 'source.itemId': itemId },
      { 'target.itemType': itemType, 'target.itemId': itemId }
    ]
  });
};

dependencySchema.statics.findByProject = function(projectId, options = {}) {
  const query = {
    $or: [
      { 'source.project': projectId },
      { 'target.project': projectId }
    ]
  };
  
  if (options.status) query.status = options.status;
  if (options.criticality) query.criticality = options.criticality;
  if (options.type) query.type = options.type;
  
  return this.find(query);
};

dependencySchema.statics.detectCircularDependencies = async function(projectId) {
  const dependencies = await this.findByProject(projectId, { status: dependencyStatus.ACTIVE });
  const graph = new Map();
  
  // Build adjacency list
  dependencies.forEach(dep => {
    const sourceKey = `${dep.source.itemType}:${dep.source.itemId}`;
    const targetKey = `${dep.target.itemType}:${dep.target.itemId}`;
    
    if (!graph.has(sourceKey)) graph.set(sourceKey, []);
    graph.get(sourceKey).push(targetKey);
  });
  
  // DFS to detect cycles
  const visited = new Set();
  const recursionStack = new Set();
  const cycles = [];
  
  function dfs(node, path = []) {
    if (recursionStack.has(node)) {
      const cycleStart = path.indexOf(node);
      cycles.push(path.slice(cycleStart).concat(node));
      return;
    }
    
    if (visited.has(node)) return;
    
    visited.add(node);
    recursionStack.add(node);
    path.push(node);
    
    const neighbors = graph.get(node) || [];
    neighbors.forEach(neighbor => dfs(neighbor, [...path]));
    
    recursionStack.delete(node);
  }
  
  // Check all nodes
  graph.forEach((_, node) => {
    if (!visited.has(node)) {
      dfs(node);
    }
  });
  
  return cycles;
};

dependencySchema.statics.getCriticalPath = async function(projectId, startItemType, startItemId, endItemType, endItemId) {
  const dependencies = await this.findByProject(projectId, { status: dependencyStatus.ACTIVE });
  const graph = new Map();
  const durations = new Map();
  
  // Build graph with durations
  dependencies.forEach(dep => {
    const sourceKey = `${dep.source.itemType}:${dep.source.itemId}`;
    const targetKey = `${dep.target.itemType}:${dep.target.itemId}`;
    
    if (!graph.has(sourceKey)) graph.set(sourceKey, []);
    graph.get(sourceKey).push({
      target: targetKey,
      duration: dep.lag || 0,
      dependency: dep
    });
  });
  
  // Implement critical path algorithm (simplified)
  const startKey = `${startItemType}:${startItemId}`;
  const endKey = `${endItemType}:${endItemId}`;
  
  const distances = new Map();
  const paths = new Map();
  
  distances.set(startKey, 0);
  paths.set(startKey, [startKey]);
  
  // Topological sort and longest path
  const queue = [startKey];
  const visited = new Set();
  
  while (queue.length > 0) {
    const current = queue.shift();
    if (visited.has(current)) continue;
    visited.add(current);
    
    const neighbors = graph.get(current) || [];
    neighbors.forEach(({ target, duration, dependency }) => {
      const newDistance = (distances.get(current) || 0) + duration;
      if (!distances.has(target) || newDistance > distances.get(target)) {
        distances.set(target, newDistance);
        paths.set(target, [...(paths.get(current) || []), target]);
      }
      
      if (!visited.has(target)) {
        queue.push(target);
      }
    });
  }
  
  return {
    totalDuration: distances.get(endKey) || 0,
    path: paths.get(endKey) || [],
    dependencies: dependencies.filter(dep => {
      const sourceKey = `${dep.source.itemType}:${dep.source.itemId}`;
      const targetKey = `${dep.target.itemType}:${dep.target.itemId}`;
      const path = paths.get(endKey) || [];
      return path.includes(sourceKey) && path.includes(targetKey);
    })
  };
};

dependencySchema.statics.getImpactAnalysis = async function(itemType, itemId, changeType = 'delay') {
  const dependencies = await this.findByWorkItem(itemType, itemId);
  
  const impactedItems = new Set();
  const impactChain = [];
  
  // Find all dependent items (downstream impact)
  const findDownstreamImpact = async (currentType, currentId, depth = 0) => {
    if (depth > 10) return; // Prevent infinite recursion
    
    const downstreamDeps = await this.find({
      'source.itemType': currentType,
      'source.itemId': currentId,
      status: dependencyStatus.ACTIVE
    });
    
    downstreamDeps.forEach(dep => {
      const targetKey = `${dep.target.itemType}:${dep.target.itemId}`;
      if (!impactedItems.has(targetKey)) {
        impactedItems.add(targetKey);
        impactChain.push({
          dependency: dep,
          depth,
          impactType: 'downstream'
        });
        
        // Recursively find further downstream items
        findDownstreamImpact(dep.target.itemType, dep.target.itemId, depth + 1);
      }
    });
  };
  
  await findDownstreamImpact(itemType, itemId);
  
  return {
    totalImpactedItems: impactedItems.size,
    impactChain,
    criticalImpacts: impactChain.filter(item => 
      item.dependency.criticality === 'critical' || item.dependency.criticality === 'high'
    ),
    estimatedDelay: impactChain.reduce((total, item) => 
      total + (item.dependency.lag || 0), 0
    )
  };
};

dependencySchema.statics.getDependencyHealth = async function(projectId) {
  const dependencies = await this.findByProject(projectId);
  
  const health = {
    total: dependencies.length,
    active: 0,
    violated: 0,
    overdue: 0,
    critical: 0,
    averageRiskScore: 0,
    healthDistribution: {
      healthy: 0,
      attention: 0,
      warning: 0,
      critical: 0
    }
  };
  
  let totalRiskScore = 0;
  
  dependencies.forEach(dep => {
    if (dep.status === dependencyStatus.ACTIVE) health.active++;
    if (dep.isViolated) health.violated++;
    if (dep.isOverdue) health.overdue++;
    if (dep.criticality === 'critical') health.critical++;
    
    totalRiskScore += dep.riskScore;
    health.healthDistribution[dep.healthStatus]++;
  });
  
  health.averageRiskScore = dependencies.length > 0 ? totalRiskScore / dependencies.length : 0;
  
  return health;
};

// Export model
const Dependency = mongoose.model('Dependency', dependencySchema);

module.exports = {
  Dependency,
  dependencyTypes,
  dependencyStatus,
  criticality,
  workItemTypes
};