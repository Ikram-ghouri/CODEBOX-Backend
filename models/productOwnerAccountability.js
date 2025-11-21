const mongoose = require('mongoose');

// SCRUM Product Owner Accountability Model
// Implements Product Owner role-specific features for SCRUM compliance

const productOwnerAccountabilitySchema = new mongoose.Schema({
  // Core Product Owner Information
  productOwner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  project: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Project',
    required: true,
    index: true
  },
  sprint: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Sprint',
    index: true
  },
  
  // Product Backlog Ownership and Management
  backlogOwnership: {
    backlogItems: [{
      itemId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'ProductBacklog',
        required: true
      },
      priority: {
        type: Number,
        required: true,
        min: 1
      },
      businessValue: {
        type: Number,
        required: true,
        min: 1,
        max: 100
      },
      userValue: {
        type: Number,
        required: true,
        min: 1,
        max: 100
      },
      effortEstimate: {
        type: Number,
        required: true,
        min: 1
      },
      valueToEffortRatio: {
        type: Number,
        default: 0
      },
      lastUpdated: {
        type: Date,
        default: Date.now
      },
      updatedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      dependencies: [{
        dependentItemId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'ProductBacklog'
        },
        dependencyType: {
          type: String,
          enum: ['blocks', 'blocked-by', 'related', 'prerequisite'],
          required: true
        },
        impact: {
          type: String,
          enum: ['critical', 'high', 'medium', 'low'],
          default: 'medium'
        }
      }],
      acceptanceCriteria: [{
        criterion: {
          type: String,
          required: true,
          maxlength: 500
        },
        verified: {
          type: Boolean,
          default: false
        },
        verifiedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        },
        verificationDate: Date,
        testable: {
          type: Boolean,
          default: true
        }
      }],
      definitionOfReady: {
        isReady: {
          type: Boolean,
          default: false
        },
        readinessScore: {
          type: Number,
          min: 0,
          max: 100,
          default: 0
        },
        missingCriteria: [String],
        lastAssessment: {
          type: Date,
          default: Date.now
        }
      }
    }],
    
    backlogMetrics: {
      totalItems: {
        type: Number,
        default: 0
      },
      readyItems: {
        type: Number,
        default: 0
      },
      highPriorityItems: {
        type: Number,
        default: 0
      },
      averageBusinessValue: {
        type: Number,
        default: 0
      },
      averageUserValue: {
        type: Number,
        default: 0
      },
      totalEstimatedEffort: {
        type: Number,
        default: 0
      },
      backlogHealthScore: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      },
      lastRefinementDate: Date,
      refinementFrequency: {
        type: Number,
        default: 7 // days
      }
    },
    
    prioritizationDecisions: [{
      decisionId: {
        type: String,
        required: true,
        unique: true
      },
      itemsAffected: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'ProductBacklog'
      }],
      decisionType: {
        type: String,
        enum: ['prioritization', 'deprioritization', 'removal', 'addition', 'modification'],
        required: true
      },
      rationale: {
        type: String,
        required: true,
        maxlength: 1000
      },
      businessJustification: {
        type: String,
        required: true,
        maxlength: 1000
      },
      stakeholderInput: [{
        stakeholderId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        },
        feedback: String,
        weight: {
          type: Number,
          min: 1,
          max: 10,
          default: 5
        }
      }],
      impactAssessment: {
        businessImpact: {
          type: String,
          enum: ['high', 'medium', 'low'],
          required: true
        },
        userImpact: {
          type: String,
          enum: ['high', 'medium', 'low'],
          required: true
        },
        technicalImpact: {
          type: String,
          enum: ['high', 'medium', 'low'],
          required: true
        },
        riskLevel: {
          type: String,
          enum: ['high', 'medium', 'low'],
          default: 'medium'
        }
      },
      decisionDate: {
        type: Date,
        default: Date.now
      },
      implementationSprint: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Sprint'
      },
      outcome: {
        actualBusinessValue: Number,
        actualUserValue: Number,
        lessonsLearned: String,
        success: {
          type: Boolean,
          default: null
        }
      }
    }]
  },

  // Stakeholder Communication and Management
  stakeholderCommunication: {
    stakeholders: [{
      stakeholderId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
      },
      role: {
        type: String,
        enum: ['customer', 'end-user', 'business-sponsor', 'domain-expert', 'compliance-officer', 'executive'],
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
        enum: ['email', 'meetings', 'dashboard', 'reports', 'demos'],
        default: 'meetings'
      },
      frequency: {
        type: String,
        enum: ['daily', 'weekly', 'sprint', 'release', 'as-needed'],
        default: 'sprint'
      },
      lastContact: Date,
      satisfactionScore: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      }
    }],
    
    communicationActivities: [{
      activityId: {
        type: String,
        required: true
      },
      type: {
        type: String,
        enum: ['sprint-review', 'backlog-review', 'requirement-gathering', 'feedback-session', 'status-update', 'demo'],
        required: true
      },
      participants: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }],
      date: {
        type: Date,
        default: Date.now
      },
      duration: {
        type: Number,
        required: true // minutes
      },
      agenda: [String],
      outcomes: [String],
      actionItems: [{
        item: {
          type: String,
          required: true
        },
        assignedTo: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        },
        dueDate: Date,
        status: {
          type: String,
          enum: ['open', 'in-progress', 'completed', 'cancelled'],
          default: 'open'
        }
      }],
      feedbackReceived: [{
        feedback: {
          type: String,
          required: true
        },
        priority: {
          type: String,
          enum: ['high', 'medium', 'low'],
          default: 'medium'
        },
        actionable: {
          type: Boolean,
          default: true
        },
        implementationPlan: String
      }],
      effectiveness: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      }
    }],
    
    communicationMetrics: {
      totalStakeholders: {
        type: Number,
        default: 0
      },
      activeStakeholders: {
        type: Number,
        default: 0
      },
      averageSatisfaction: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      communicationFrequency: {
        type: Number,
        default: 0 // activities per week
      },
      feedbackResponseTime: {
        type: Number,
        default: 0 // hours
      },
      stakeholderEngagement: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      }
    }
  },

  // Value Maximization and Business Outcome Tracking
  valueMaximization: {
    businessMetrics: [{
      metricId: {
        type: String,
        required: true
      },
      name: {
        type: String,
        required: true
      },
      description: {
        type: String,
        maxlength: 500
      },
      category: {
        type: String,
        enum: ['revenue', 'cost-reduction', 'efficiency', 'customer-satisfaction', 'market-share', 'compliance'],
        required: true
      },
      baseline: {
        type: Number,
        required: true
      },
      target: {
        type: Number,
        required: true
      },
      current: {
        type: Number,
        default: 0
      },
      trend: {
        type: String,
        enum: ['improving', 'stable', 'declining'],
        default: 'stable'
      },
      measurementFrequency: {
        type: String,
        enum: ['daily', 'weekly', 'sprint', 'monthly', 'quarterly'],
        default: 'sprint'
      },
      lastMeasurement: Date,
      historicalData: [{
        date: {
          type: Date,
          required: true
        },
        value: {
          type: Number,
          required: true
        },
        context: String
      }],
      riskFactors: [String],
      improvementActions: [String]
    }],
    
    featureValueTracking: [{
      featureId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'ProductBacklog',
        required: true
      },
      expectedValue: {
        businessValue: {
          type: Number,
          required: true
        },
        userValue: {
          type: Number,
          required: true
        },
        strategicValue: {
          type: Number,
          required: true
        }
      },
      actualValue: {
        businessValue: Number,
        userValue: Number,
        strategicValue: Number,
        measuredDate: Date
      },
      valueRealization: {
        timeToValue: Number, // days from delivery to value realization
        adoptionRate: {
          type: Number,
          min: 0,
          max: 100,
          default: 0
        },
        userFeedbackScore: {
          type: Number,
          min: 1,
          max: 10,
          default: 5
        },
        businessImpact: {
          type: String,
          enum: ['exceeded', 'met', 'partially-met', 'not-met'],
          default: 'not-met'
        }
      },
      lessonsLearned: String,
      improvementOpportunities: [String]
    }],
    
    valueMetrics: {
      totalDeliveredValue: {
        type: Number,
        default: 0
      },
      averageFeatureValue: {
        type: Number,
        default: 0
      },
      valueRealizationRate: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      },
      returnOnInvestment: {
        type: Number,
        default: 0
      },
      customerSatisfactionIndex: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      },
      marketResponseTime: {
        type: Number,
        default: 0 // days
      }
    }
  },

  // Development Team Support and Collaboration
  developmentTeamSupport: {
    clarificationRequests: [{
      requestId: {
        type: String,
        required: true
      },
      fromTeamMember: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
      },
      relatedItem: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'ProductBacklog'
      },
      question: {
        type: String,
        required: true,
        maxlength: 1000
      },
      urgency: {
        type: String,
        enum: ['critical', 'high', 'medium', 'low'],
        default: 'medium'
      },
      requestDate: {
        type: Date,
        default: Date.now
      },
      response: {
        type: String,
        maxlength: 2000
      },
      responseDate: Date,
      responseTime: Number, // hours
      resolution: {
        type: String,
        enum: ['answered', 'escalated', 'deferred', 'requires-refinement'],
        default: 'answered'
      },
      followUpRequired: {
        type: Boolean,
        default: false
      },
      teamSatisfaction: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      }
    }],
    
    availabilityTracking: {
      scheduledAvailability: [{
        dayOfWeek: {
          type: String,
          enum: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'],
          required: true
        },
        startTime: {
          type: String,
          required: true // format: "HH:MM"
        },
        endTime: {
          type: String,
          required: true // format: "HH:MM"
        },
        timeZone: {
          type: String,
          default: 'UTC'
        }
      }],
      exceptions: [{
        date: {
          type: Date,
          required: true
        },
        reason: {
          type: String,
          enum: ['vacation', 'sick-leave', 'conference', 'meeting', 'other'],
          required: true
        },
        description: String,
        alternateContact: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        }
      }],
      responseTimeCommitment: {
        critical: {
          type: Number,
          default: 2 // hours
        },
        high: {
          type: Number,
          default: 4 // hours
        },
        medium: {
          type: Number,
          default: 24 // hours
        },
        low: {
          type: Number,
          default: 48 // hours
        }
      }
    },
    
    decisionSupport: [{
      decisionId: {
        type: String,
        required: true
      },
      requestingTeamMember: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
      },
      decisionType: {
        type: String,
        enum: ['scope-change', 'acceptance-criteria', 'priority-conflict', 'technical-approach', 'user-story-split'],
        required: true
      },
      context: {
        type: String,
        required: true,
        maxlength: 1000
      },
      options: [{
        option: {
          type: String,
          required: true
        },
        pros: [String],
        cons: [String],
        impact: {
          type: String,
          enum: ['high', 'medium', 'low'],
          default: 'medium'
        },
        effort: {
          type: String,
          enum: ['high', 'medium', 'low'],
          default: 'medium'
        }
      }],
      decision: {
        selectedOption: String,
        rationale: String,
        stakeholdersConsulted: [{
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        }],
        decisionDate: Date,
        effectiveDate: Date
      },
      outcome: {
        success: {
          type: Boolean,
          default: null
        },
        actualImpact: String,
        lessonsLearned: String
      }
    }],
    
    supportMetrics: {
      averageResponseTime: {
        type: Number,
        default: 0 // hours
      },
      clarificationRate: {
        type: Number,
        default: 0 // requests per sprint
      },
      teamSatisfaction: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      availabilityScore: {
        type: Number,
        min: 0,
        max: 100,
        default: 100
      },
      decisionSpeed: {
        type: Number,
        default: 0 // hours average decision time
      }
    }
  },

  // Product Vision and Strategy Alignment
  visionAlignment: {
    productVision: {
      statement: {
        type: String,
        required: true,
        maxlength: 500
      },
      lastUpdated: {
        type: Date,
        default: Date.now
      },
      stakeholderBuyIn: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      },
      clarityScore: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      }
    },
    
    strategicAlignment: [{
      initiative: {
        type: String,
        required: true
      },
      alignmentScore: {
        type: Number,
        min: 1,
        max: 10,
        required: true
      },
      contribution: {
        type: String,
        enum: ['direct', 'indirect', 'supporting', 'neutral'],
        default: 'supporting'
      },
      metrics: [String],
      reviewDate: {
        type: Date,
        default: Date.now
      }
    }],
    
    roadmapAlignment: {
      currentQuarterFocus: [String],
      nextQuarterPlanning: [String],
      longTermGoals: [String],
      alignmentWithBacklog: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      },
      strategicDebtRatio: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      }
    }
  },

  // Product Owner Performance Metrics
  performanceMetrics: {
    backlogManagement: {
      backlogHealthScore: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      },
      prioritizationAccuracy: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      },
      refinementEffectiveness: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      }
    },
    
    stakeholderManagement: {
      stakeholderSatisfaction: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      communicationEffectiveness: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      },
      feedbackIntegrationRate: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      }
    },
    
    valueDelivery: {
      valueRealizationRate: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      },
      businessOutcomeAchievement: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      },
      returnOnInvestment: {
        type: Number,
        default: 0
      }
    },
    
    teamSupport: {
      teamSatisfactionScore: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      averageResponseTime: {
        type: Number,
        default: 0
      },
      clarityProvided: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      }
    }
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for performance
productOwnerAccountabilitySchema.index({ productOwner: 1, project: 1 });
productOwnerAccountabilitySchema.index({ project: 1, sprint: 1 });
productOwnerAccountabilitySchema.index({ 'backlogOwnership.backlogItems.priority': 1 });
productOwnerAccountabilitySchema.index({ createdAt: -1 });

// Virtual for overall accountability score
productOwnerAccountabilitySchema.virtual('overallAccountabilityScore').get(function() {
  const metrics = this.performanceMetrics;
  
  const scores = [
    metrics.backlogManagement?.backlogHealthScore || 0,
    metrics.stakeholderManagement?.stakeholderSatisfaction * 10 || 50,
    metrics.valueDelivery?.valueRealizationRate || 0,
    metrics.teamSupport?.teamSatisfactionScore * 10 || 50
  ];
  
  return (scores.reduce((sum, score) => sum + score, 0) / scores.length).toFixed(1);
});

// Virtual for backlog readiness percentage
productOwnerAccountabilitySchema.virtual('backlogReadinessPercentage').get(function() {
  if (!this.backlogOwnership?.backlogItems?.length) return 0;
  
  const readyItems = this.backlogOwnership.backlogItems.filter(item => 
    item.definitionOfReady?.isReady
  ).length;
  
  return ((readyItems / this.backlogOwnership.backlogItems.length) * 100).toFixed(1);
});

// Virtual for stakeholder engagement summary
productOwnerAccountabilitySchema.virtual('stakeholderEngagementSummary').get(function() {
  if (!this.stakeholderCommunication?.stakeholders) return { total: 0 };
  
  const stakeholders = this.stakeholderCommunication.stakeholders;
  return {
    total: stakeholders.length,
    highInfluence: stakeholders.filter(s => s.influence === 'high').length,
    satisfied: stakeholders.filter(s => s.satisfactionScore >= 7).length,
    recentContact: stakeholders.filter(s => {
      if (!s.lastContact) return false;
      const daysSinceContact = (Date.now() - s.lastContact.getTime()) / (1000 * 60 * 60 * 24);
      return daysSinceContact <= 7;
    }).length
  };
});

// Pre-save middleware to calculate metrics
productOwnerAccountabilitySchema.pre('save', function(next) {
  // Calculate backlog metrics
  if (this.backlogOwnership?.backlogItems) {
    const items = this.backlogOwnership.backlogItems;
    const metrics = this.backlogOwnership.backlogMetrics;
    
    metrics.totalItems = items.length;
    metrics.readyItems = items.filter(item => item.definitionOfReady?.isReady).length;
    metrics.highPriorityItems = items.filter(item => item.priority <= 10).length;
    
    if (items.length > 0) {
      metrics.averageBusinessValue = items.reduce((sum, item) => sum + item.businessValue, 0) / items.length;
      metrics.averageUserValue = items.reduce((sum, item) => sum + item.userValue, 0) / items.length;
      metrics.totalEstimatedEffort = items.reduce((sum, item) => sum + item.effortEstimate, 0);
      
      // Calculate backlog health score
      const readinessScore = (metrics.readyItems / metrics.totalItems) * 100;
      const priorityScore = items.filter(item => item.valueToEffortRatio > 0).length / items.length * 100;
      metrics.backlogHealthScore = (readinessScore + priorityScore) / 2;
    }
    
    // Calculate value-to-effort ratios
    items.forEach(item => {
      if (item.effortEstimate > 0) {
        item.valueToEffortRatio = (item.businessValue + item.userValue) / item.effortEstimate;
      }
    });
  }
  
  // Calculate stakeholder communication metrics
  if (this.stakeholderCommunication?.stakeholders) {
    const stakeholders = this.stakeholderCommunication.stakeholders;
    const metrics = this.stakeholderCommunication.communicationMetrics;
    
    metrics.totalStakeholders = stakeholders.length;
    metrics.activeStakeholders = stakeholders.filter(s => {
      if (!s.lastContact) return false;
      const daysSinceContact = (Date.now() - s.lastContact.getTime()) / (1000 * 60 * 60 * 24);
      return daysSinceContact <= 30;
    }).length;
    
    if (stakeholders.length > 0) {
      metrics.averageSatisfaction = stakeholders.reduce((sum, s) => sum + s.satisfactionScore, 0) / stakeholders.length;
      metrics.stakeholderEngagement = (metrics.activeStakeholders / metrics.totalStakeholders) * 100;
    }
  }
  
  next();
});

// Instance methods
productOwnerAccountabilitySchema.methods.addBacklogItem = function(itemData) {
  this.backlogOwnership.backlogItems.push({
    ...itemData,
    priority: itemData.priority || this.backlogOwnership.backlogItems.length + 1,
    lastUpdated: new Date(),
    updatedBy: itemData.updatedBy || this.productOwner
  });
  
  return this.save();
};

productOwnerAccountabilitySchema.methods.updateItemPriority = function(itemId, newPriority) {
  const item = this.backlogOwnership.backlogItems.find(item => 
    item.itemId.toString() === itemId.toString()
  );
  
  if (!item) throw new Error('Backlog item not found');
  
  item.priority = newPriority;
  item.lastUpdated = new Date();
  
  return this.save();
};

productOwnerAccountabilitySchema.methods.addStakeholder = function(stakeholderData) {
  // Check if stakeholder already exists
  const existingIndex = this.stakeholderCommunication.stakeholders
    .findIndex(s => s.stakeholderId.toString() === stakeholderData.stakeholderId.toString());
  
  if (existingIndex >= 0) {
    this.stakeholderCommunication.stakeholders[existingIndex] = {
      ...this.stakeholderCommunication.stakeholders[existingIndex],
      ...stakeholderData
    };
  } else {
    this.stakeholderCommunication.stakeholders.push(stakeholderData);
  }
  
  return this.save();
};

productOwnerAccountabilitySchema.methods.recordCommunicationActivity = function(activityData) {
  const activityId = `comm_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  
  this.stakeholderCommunication.communicationActivities.push({
    activityId,
    ...activityData
  });
  
  return this.save();
};

productOwnerAccountabilitySchema.methods.addClarificationRequest = function(requestData) {
  const requestId = `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  
  this.developmentTeamSupport.clarificationRequests.push({
    requestId,
    ...requestData
  });
  
  return this.save();
};

productOwnerAccountabilitySchema.methods.respondToClarification = function(requestId, response) {
  const request = this.developmentTeamSupport.clarificationRequests
    .find(req => req.requestId === requestId);
  
  if (!request) throw new Error('Clarification request not found');
  
  request.response = response.response;
  request.responseDate = new Date();
  request.responseTime = (request.responseDate - request.requestDate) / (1000 * 60 * 60); // hours
  request.resolution = response.resolution || 'answered';
  request.followUpRequired = response.followUpRequired || false;
  
  return this.save();
};

// Static methods
productOwnerAccountabilitySchema.statics.getProductOwnerMetrics = function(productOwnerId, projectId) {
  const match = { productOwner: productOwnerId };
  if (projectId) match.project = projectId;
  
  return this.aggregate([
    { $match: match },
    {
      $group: {
        _id: null,
        avgBacklogHealth: { $avg: '$backlogOwnership.backlogMetrics.backlogHealthScore' },
        avgStakeholderSatisfaction: { $avg: '$stakeholderCommunication.communicationMetrics.averageSatisfaction' },
        avgResponseTime: { $avg: '$developmentTeamSupport.supportMetrics.averageResponseTime' },
        avgValueRealization: { $avg: '$valueMaximization.valueMetrics.valueRealizationRate' },
        totalClarifications: { $sum: { $size: '$developmentTeamSupport.clarificationRequests' } },
        totalStakeholders: { $sum: '$stakeholderCommunication.communicationMetrics.totalStakeholders' }
      }
    }
  ]);
};

productOwnerAccountabilitySchema.statics.getValueTrends = function(projectId, days = 30) {
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);
  
  return this.aggregate([
    { $match: { project: projectId, createdAt: { $gte: startDate } } },
    { $unwind: '$valueMaximization.featureValueTracking' },
    {
      $group: {
        _id: {
          $dateToString: {
            format: '%Y-%m-%d',
            date: '$valueMaximization.featureValueTracking.actualValue.measuredDate'
          }
        },
        totalBusinessValue: { $sum: '$valueMaximization.featureValueTracking.actualValue.businessValue' },
        totalUserValue: { $sum: '$valueMaximization.featureValueTracking.actualValue.userValue' },
        featuresDelivered: { $sum: 1 }
      }
    },
    { $sort: { _id: 1 } }
  ]);
};

module.exports = mongoose.model('ProductOwnerAccountability', productOwnerAccountabilitySchema);