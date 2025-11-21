const mongoose = require('mongoose');

/**
 * Sprint Metrics Model
 * Tracks comprehensive SCRUM metrics including velocity, burndown, cycle time, and predictive analytics
 */

// Velocity Metric Schema
const velocityMetricSchema = new mongoose.Schema({
  sprint: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Sprint',
    required: true
  },
  plannedStoryPoints: {
    type: Number,
    required: true,
    min: 0
  },
  completedStoryPoints: {
    type: Number,
    required: true,
    min: 0
  },
  commitmentVariance: {
    type: Number, // Percentage variance from planned
    default: 0
  },
  velocityTrend: {
    type: String,
    enum: ['increasing', 'stable', 'decreasing'],
    default: 'stable'
  },
  calculatedAt: {
    type: Date,
    default: Date.now
  }
});

// Burndown Data Point Schema
const burndownDataPointSchema = new mongoose.Schema({
  date: {
    type: Date,
    required: true
  },
  remainingWork: {
    type: Number,
    required: true,
    min: 0
  },
  idealBurndown: {
    type: Number,
    required: true,
    min: 0
  },
  actualBurndown: {
    type: Number,
    required: true,
    min: 0
  },
  scope: {
    added: {
      type: Number,
      default: 0
    },
    removed: {
      type: Number,
      default: 0
    }
  }
});

// Cycle Time Metric Schema
const cycleTimeMetricSchema = new mongoose.Schema({
  userStory: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ProductBacklog',
    required: true
  },
  stages: {
    inProgress: {
      startTime: Date,
      endTime: Date,
      duration: Number // in hours
    },
    inReview: {
      startTime: Date,
      endTime: Date,
      duration: Number
    },
    testing: {
      startTime: Date,
      endTime: Date,
      duration: Number
    },
    done: {
      startTime: Date,
      endTime: Date,
      duration: Number
    }
  },
  totalCycleTime: {
    type: Number, // in hours
    required: true
  },
  leadTime: {
    type: Number, // from creation to completion
    required: true
  },
  waitTime: {
    type: Number, // time spent waiting between stages
    default: 0
  },
  blockedTime: {
    type: Number, // time spent blocked
    default: 0
  }
});

// Team Performance Metrics Schema
const teamPerformanceSchema = new mongoose.Schema({
  sprint: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Sprint',
    required: true
  },
  teamMember: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  tasksCompleted: {
    type: Number,
    default: 0
  },
  storyPointsCompleted: {
    type: Number,
    default: 0
  },
  codeReviewsCompleted: {
    type: Number,
    default: 0
  },
  blockedDays: {
    type: Number,
    default: 0
  },
  utilizationRate: {
    type: Number, // percentage
    min: 0,
    max: 100
  },
  qualityMetrics: {
    defectRate: {
      type: Number,
      default: 0
    },
    reworkRate: {
      type: Number,
      default: 0
    }
  }
});

// Predictive Analytics Schema
const predictiveAnalyticsSchema = new mongoose.Schema({
  project: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Project',
    required: true
  },
  predictions: {
    nextSprintVelocity: {
      predicted: Number,
      confidence: {
        type: Number,
        min: 0,
        max: 100
      },
      basedOnSprints: Number
    },
    releaseCompletion: {
      estimatedDate: Date,
      confidence: {
        type: Number,
        min: 0,
        max: 100
      },
      remainingWork: Number
    },
    teamCapacity: {
      utilizationForecast: Number,
      bottleneckRisk: {
        type: String,
        enum: ['low', 'medium', 'high']
      }
    },
    qualityTrends: {
      defectTrend: {
        type: String,
        enum: ['improving', 'stable', 'declining']
      },
      velocityImpact: Number
    }
  },
  modelAccuracy: {
    type: Number,
    min: 0,
    max: 100
  },
  lastUpdated: {
    type: Date,
    default: Date.now
  }
});

// Main Sprint Metrics Schema
const sprintMetricsSchema = new mongoose.Schema({
  project: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Project',
    required: true,
    index: true
  },
  sprint: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Sprint',
    required: true,
    index: true
  },
  team: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Team'
  },
  metricsDate: {
    type: Date,
    default: Date.now,
    index: true
  },
  
  // Velocity Metrics
  velocity: velocityMetricSchema,
  
  // Burndown Data
  burndownChart: [burndownDataPointSchema],
  
  // Cycle Time Analytics
  cycleTimeMetrics: [cycleTimeMetricSchema],
  
  // Team Performance
  teamPerformance: [teamPerformanceSchema],
  
  // Sprint Summary Metrics
  sprintSummary: {
    sprintGoalAchieved: {
      type: Boolean,
      default: false
    },
    commitmentAccuracy: {
      type: Number, // percentage
      min: 0,
      max: 100
    },
    scopeChange: {
      added: {
        type: Number,
        default: 0
      },
      removed: {
        type: Number,
        default: 0
      },
      changeReason: {
        type: String,
        enum: ['requirement-change', 'technical-blocker', 'priority-shift', 'capacity-issue', 'other']
      }
    },
    impediments: [{
      description: String,
      impact: {
        type: String,
        enum: ['low', 'medium', 'high', 'critical']
      },
      duration: Number, // in hours
      resolved: {
        type: Boolean,
        default: false
      }
    }],
    retrospectiveActions: [{
      action: String,
      category: {
        type: String,
        enum: ['process', 'tool', 'communication', 'skill', 'environment']
      },
      priority: {
        type: String,
        enum: ['low', 'medium', 'high']
      },
      implemented: {
        type: Boolean,
        default: false
      }
    }]
  },
  
  // Quality Metrics
  qualityMetrics: {
    codeQuality: {
      coverage: {
        type: Number,
        min: 0,
        max: 100
      },
      complexity: {
        type: Number,
        min: 0
      },
      maintainabilityIndex: {
        type: Number,
        min: 0,
        max: 100
      }
    },
    defects: {
      found: {
        type: Number,
        default: 0
      },
      escaped: {
        type: Number,
        default: 0
      },
      resolved: {
        type: Number,
        default: 0
      },
      severity: {
        critical: { type: Number, default: 0 },
        major: { type: Number, default: 0 },
        minor: { type: Number, default: 0 },
        trivial: { type: Number, default: 0 }
      }
    },
    technicalDebt: {
      hoursIdentified: {
        type: Number,
        default: 0
      },
      hoursResolved: {
        type: Number,
        default: 0
      },
      priorityLevel: {
        type: String,
        enum: ['low', 'medium', 'high', 'critical']
      }
    }
  },
  
  // Flow Metrics
  flowMetrics: {
    throughput: {
      type: Number, // items completed per sprint
      default: 0
    },
    workInProgress: {
      type: Number, // average WIP
      default: 0
    },
    flowEfficiency: {
      type: Number, // percentage of time value-adding
      min: 0,
      max: 100
    },
    blockerMetrics: {
      totalBlocked: {
        type: Number,
        default: 0
      },
      averageBlockedTime: {
        type: Number, // in hours
        default: 0
      },
      blockerTypes: [{
        type: {
          type: String,
          enum: ['dependency', 'technical', 'resource', 'approval', 'external']
        },
        count: Number,
        totalDuration: Number
      }]
    }
  },
  
  // Calculated Insights
  insights: {
    velocityStability: {
      type: String,
      enum: ['stable', 'volatile', 'trending-up', 'trending-down']
    },
    capacityUtilization: {
      type: Number,
      min: 0,
      max: 100
    },
    riskFactors: [{
      factor: String,
      severity: {
        type: String,
        enum: ['low', 'medium', 'high', 'critical']
      },
      impact: String,
      mitigation: String
    }],
    recommendations: [{
      category: {
        type: String,
        enum: ['process', 'capacity', 'quality', 'velocity', 'collaboration']
      },
      recommendation: String,
      priority: {
        type: String,
        enum: ['low', 'medium', 'high']
      },
      effort: String
    }]
  },
  
  // Comparison Metrics
  comparison: {
    previousSprint: {
      velocityChange: Number,
      qualityChange: Number,
      efficiencyChange: Number
    },
    teamAverage: {
      velocityComparison: Number,
      qualityComparison: Number
    },
    historicalTrend: {
      last3Sprints: Number,
      last6Sprints: Number,
      last12Sprints: Number
    }
  }
}, {
  timestamps: true,
  collection: 'sprintmetrics'
});

// Indexes for performance
sprintMetricsSchema.index({ project: 1, sprint: 1 }, { unique: true });
sprintMetricsSchema.index({ project: 1, metricsDate: -1 });
sprintMetricsSchema.index({ 'velocity.calculatedAt': -1 });
sprintMetricsSchema.index({ 'teamPerformance.teamMember': 1 });

// Virtual for velocity trend calculation
sprintMetricsSchema.virtual('velocityTrendAnalysis').get(function() {
  if (!this.comparison?.historicalTrend) return 'insufficient-data';
  
  const recent = this.comparison.historicalTrend.last3Sprints;
  const longTerm = this.comparison.historicalTrend.last6Sprints;
  
  if (recent > 10) return 'strong-upward';
  if (recent > 5) return 'upward';
  if (recent < -10) return 'strong-downward';
  if (recent < -5) return 'downward';
  return 'stable';
});

// Method to calculate sprint health score
sprintMetricsSchema.methods.calculateHealthScore = function() {
  let score = 100;
  
  // Velocity achievement (30% weight)
  const velocityScore = this.velocity?.completedStoryPoints / this.velocity?.plannedStoryPoints || 0;
  score -= (1 - Math.min(velocityScore, 1)) * 30;
  
  // Quality metrics (25% weight)
  const defectRate = this.qualityMetrics?.defects?.found || 0;
  if (defectRate > 5) score -= 25;
  else if (defectRate > 2) score -= 15;
  else if (defectRate > 0) score -= 5;
  
  // Sprint goal achievement (20% weight)
  if (!this.sprintSummary?.sprintGoalAchieved) score -= 20;
  
  // Flow efficiency (15% weight)
  const flowEfficiency = this.flowMetrics?.flowEfficiency || 50;
  score -= (100 - flowEfficiency) * 0.15;
  
  // Impediment impact (10% weight)
  const impediments = this.sprintSummary?.impediments || [];
  const criticalImpediments = impediments.filter(i => i.impact === 'critical').length;
  score -= criticalImpediments * 10;
  
  return Math.max(0, Math.round(score));
};

// Static method to get velocity trends
sprintMetricsSchema.statics.getVelocityTrends = async function(projectId, sprintCount = 6) {
  return this.aggregate([
    { $match: { project: mongoose.Types.ObjectId(projectId) } },
    { $sort: { 'velocity.calculatedAt': -1 } },
    { $limit: sprintCount },
    {
      $project: {
        sprintName: '$sprint.name',
        plannedVelocity: '$velocity.plannedStoryPoints',
        actualVelocity: '$velocity.completedStoryPoints',
        date: '$velocity.calculatedAt'
      }
    },
    { $sort: { date: 1 } }
  ]);
};

module.exports = mongoose.model('SprintMetrics', sprintMetricsSchema);