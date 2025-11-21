const mongoose = require('mongoose');

// Sprint Commitment Schema - SCRUM-compliant team-based commitment validation
const sprintCommitmentSchema = new mongoose.Schema({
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
  
  // Development Team Composition
  developmentTeam: {
    members: [{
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
      specializations: [{
        type: String,
        enum: ['frontend', 'backend', 'fullstack', 'mobile', 'devops', 'testing', 'ui-ux', 'database', 'api', 'security']
      }],
      experienceLevel: {
        type: String,
        enum: ['junior', 'mid', 'senior', 'expert'],
        required: true
      },
      availabilityPercentage: {
        type: Number,
        min: 0,
        max: 100,
        required: true,
        default: 100
      },
      plannedVacationDays: {
        type: Number,
        min: 0,
        default: 0
      },
      otherCommitments: [{
        description: String,
        timePercentage: Number
      }]
    }],
    totalCapacity: {
      totalHours: {
        type: Number,
        required: true,
        min: 0
      },
      availableHours: {
        type: Number,
        required: true,
        min: 0
      },
      commitmentPercentage: {
        type: Number,
        min: 70,
        max: 90,
        default: 80
      }
    }
  },

  // Velocity Analysis
  velocityAnalysis: {
    historicalVelocity: {
      lastThreeSprints: [Number],
      averageVelocity: Number,
      velocityTrend: {
        type: String,
        enum: ['increasing', 'stable', 'decreasing', 'insufficient-data']
      },
      confidenceLevel: {
        type: String,
        enum: ['high', 'medium', 'low'],
        default: 'medium'
      }
    },
    forecastedVelocity: {
      optimistic: Number,
      realistic: Number,
      pessimistic: Number,
      recommended: Number
    },
    velocityFactors: [{
      factor: {
        type: String,
        enum: ['team-changes', 'technology-change', 'domain-complexity', 'external-dependencies', 'holidays', 'training', 'bugs-from-previous-sprint']
      },
      impact: {
        type: String,
        enum: ['positive', 'negative', 'neutral']
      },
      adjustmentPercentage: Number,
      description: String
    }]
  },

  // Product Backlog Items for Commitment
  candidateItems: [{
    backlogItemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProductBacklog',
      required: true
    },
    title: String,
    description: String,
    priority: Number,
    estimatedStoryPoints: Number,
    estimatedHours: Number,
    complexity: {
      type: String,
      enum: ['simple', 'medium', 'complex', 'very-complex']
    },
    dependencies: [{
      itemId: mongoose.Schema.Types.ObjectId,
      description: String,
      type: {
        type: String,
        enum: ['blocks', 'blocked-by', 'related-to']
      }
    }],
    acceptanceCriteria: [{
      criterion: String,
      testable: Boolean,
      priority: {
        type: String,
        enum: ['must-have', 'should-have', 'could-have']
      }
    }],
    technicalConsiderations: [{
      aspect: String,
      complexity: String,
      riskLevel: {
        type: String,
        enum: ['low', 'medium', 'high']
      },
      mitigation: String
    }],
    teamAssessment: {
      understandingLevel: {
        type: String,
        enum: ['well-understood', 'mostly-understood', 'partially-understood', 'unclear'],
        default: 'partially-understood'
      },
      readinessForDevelopment: {
        type: String,
        enum: ['ready', 'mostly-ready', 'needs-clarification', 'not-ready'],
        default: 'needs-clarification'
      },
      riskFactors: [String],
      requiredExpertise: [String]
    }
  }],

  // Commitment Decision Process
  commitmentProcess: {
    planningMeetings: [{
      sessionNumber: Number,
      duration: Number, // minutes
      participants: [mongoose.Schema.Types.ObjectId],
      discussions: [{
        topic: String,
        concerns: [String],
        decisions: [String],
        timestamp: {
          type: Date,
          default: Date.now
        }
      }],
      consensusLevel: {
        type: String,
        enum: ['full-consensus', 'majority-agreement', 'partial-agreement', 'no-consensus']
      }
    }],
    
    teamVoting: {
      votingRounds: [{
        roundNumber: Number,
        proposedCommitment: [{
          itemId: mongoose.Schema.Types.ObjectId,
          storyPoints: Number
        }],
        votes: [{
          memberId: mongoose.Schema.Types.ObjectId,
          vote: {
            type: String,
            enum: ['commit', 'stretch-goal', 'too-ambitious', 'needs-discussion']
          },
          confidence: {
            type: Number,
            min: 1,
            max: 10
          },
          comments: String,
          timestamp: {
            type: Date,
            default: Date.now
          }
        }],
        outcome: {
          type: String,
          enum: ['accepted', 'rejected', 'modified', 'needs-revision']
        }
      }],
      
      finalVote: {
        totalVotes: Number,
        commitVotes: Number,
        concernVotes: Number,
        consensusAchieved: Boolean,
        decisionTimestamp: Date
      }
    },

    riskAssessment: {
      identifiedRisks: [{
        category: {
          type: String,
          enum: ['technical', 'resource', 'dependency', 'complexity', 'external', 'knowledge']
        },
        description: String,
        probability: {
          type: String,
          enum: ['very-low', 'low', 'medium', 'high', 'very-high']
        },
        impact: {
          type: String,
          enum: ['minimal', 'minor', 'moderate', 'major', 'critical']
        },
        mitigationStrategy: String,
        owner: mongoose.Schema.Types.ObjectId,
        contingencyPlan: String
      }],
      
      overallRiskLevel: {
        type: String,
        enum: ['low', 'medium', 'high', 'very-high']
      },
      
      riskMitigationActions: [{
        action: String,
        assignee: mongoose.Schema.Types.ObjectId,
        dueDate: Date,
        status: {
          type: String,
          enum: ['planned', 'in-progress', 'completed', 'blocked'],
          default: 'planned'
        }
      }]
    }
  },

  // Final Commitment
  finalCommitment: {
    committedItems: [{
      backlogItemId: mongoose.Schema.Types.ObjectId,
      storyPoints: Number,
      estimatedHours: Number,
      assignedMembers: [mongoose.Schema.Types.ObjectId],
      priority: Number,
      commitmentType: {
        type: String,
        enum: ['firm-commitment', 'stretch-goal'],
        default: 'firm-commitment'
      }
    }],
    
    totalCommittedStoryPoints: {
      type: Number,
      required: true,
      min: 0
    },
    
    totalEstimatedHours: {
      type: Number,
      required: true,
      min: 0
    },
    
    capacityUtilization: {
      plannedUtilization: Number, // percentage
      buffer: Number, // percentage for unexpected work
      contingencyTime: Number // hours reserved for blockers
    },
    
    sprintGoal: {
      primary: {
        type: String,
        required: true,
        maxlength: 200
      },
      success_criteria: [String],
      businessValue: String,
      stakeholderValue: String
    },
    
    assumptions: [String],
    constraints: [String],
    dependencies: [String]
  },

  // Commitment Tracking
  commitmentTracking: {
    dailyProgress: [{
      date: Date,
      completedStoryPoints: Number,
      remainingStoryPoints: Number,
      burndownRate: Number,
      impediments: [String],
      newRisks: [String],
      adjustments: [{
        reason: String,
        action: String,
        impact: String
      }]
    }],
    
    midSprintReview: {
      conducted: Boolean,
      conductedDate: Date,
      onTrackToMeetCommitment: Boolean,
      currentVelocity: Number,
      projectedCompletion: Number,
      necessaryAdjustments: [String],
      teamConfidence: {
        type: String,
        enum: ['very-confident', 'confident', 'somewhat-confident', 'concerned', 'very-concerned']
      },
      escalationNeeded: Boolean,
      escalationReasons: [String]
    },
    
    commitmentAdjustments: [{
      adjustmentDate: Date,
      reason: {
        type: String,
        enum: ['scope-change', 'impediment', 'resource-change', 'external-dependency', 'technical-challenge', 'requirement-clarification']
      },
      adjustmentType: {
        type: String,
        enum: ['scope-reduction', 'scope-addition', 'timeline-adjustment', 'resource-reallocation']
      },
      itemsAffected: [mongoose.Schema.Types.ObjectId],
      teamConsensus: Boolean,
      productOwnerApproval: Boolean,
      impact: String,
      justification: String
    }]
  },

  // Commitment Validation
  validation: {
    capacityValidation: {
      validated: Boolean,
      validatedBy: mongoose.Schema.Types.ObjectId,
      validationDate: Date,
      capacityChecks: [{
        check: String,
        passed: Boolean,
        details: String
      }],
      warnings: [String],
      recommendations: [String]
    },
    
    dependencyValidation: {
      validated: Boolean,
      validatedBy: mongoose.Schema.Types.ObjectId,
      validationDate: Date,
      externalDependencies: [{
        dependency: String,
        status: {
          type: String,
          enum: ['confirmed', 'pending', 'at-risk', 'blocked']
        },
        expectedResolution: Date,
        contactPerson: String,
        impact: String
      }],
      internalDependencies: [{
        dependency: String,
        dependentTeam: String,
        status: {
          type: String,
          enum: ['confirmed', 'pending', 'at-risk', 'blocked']
        },
        expectedCompletion: Date
      }]
    },
    
    skillsValidation: {
      validated: Boolean,
      validatedBy: mongoose.Schema.Types.ObjectId,
      validationDate: Date,
      requiredSkills: [{
        skill: String,
        requiredLevel: {
          type: String,
          enum: ['basic', 'intermediate', 'advanced', 'expert']
        },
        availableInTeam: Boolean,
        teamMembers: [mongoose.Schema.Types.ObjectId],
        gapAnalysis: String,
        mitigationPlan: String
      }],
      trainingNeeds: [{
        skill: String,
        teamMember: mongoose.Schema.Types.ObjectId,
        urgency: {
          type: String,
          enum: ['critical', 'high', 'medium', 'low']
        },
        plannedTraining: String
      }]
    }
  },

  // Retrospective Data
  retrospectiveData: {
    commitmentRetrospective: {
      commitmentMet: Boolean,
      actualVelocity: Number,
      velocityVariance: Number, // percentage difference from planned
      
      whatWorkedWell: [String],
      whatDidntWork: [String],
      impedimentsEncountered: [String],
      lessonsLearned: [String],
      
      estimationAccuracy: {
        overestimated: [mongoose.Schema.Types.ObjectId],
        underestimated: [mongoose.Schema.Types.ObjectId],
        accurateEstimates: [mongoose.Schema.Types.ObjectId],
        overallAccuracy: {
          type: String,
          enum: ['excellent', 'good', 'fair', 'poor']
        }
      },
      
      teamDynamics: {
        collaboration: {
          type: String,
          enum: ['excellent', 'good', 'fair', 'needs-improvement']
        },
        communication: {
          type: String,
          enum: ['excellent', 'good', 'fair', 'needs-improvement']
        },
        commitmentOwnership: {
          type: String,
          enum: ['excellent', 'good', 'fair', 'needs-improvement']
        },
        decisionMaking: {
          type: String,
          enum: ['excellent', 'good', 'fair', 'needs-improvement']
        }
      },
      
      improvementActions: [{
        action: String,
        category: {
          type: String,
          enum: ['estimation', 'planning', 'communication', 'process', 'technical', 'team-dynamics']
        },
        priority: {
          type: String,
          enum: ['high', 'medium', 'low']
        },
        assignee: mongoose.Schema.Types.ObjectId,
        targetDate: Date,
        measurableOutcome: String
      }]
    }
  },

  // Meta Information
  status: {
    type: String,
    enum: ['planning', 'draft', 'under-review', 'committed', 'in-progress', 'completed', 'retrospective-done'],
    default: 'planning'
  },
  
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  
  facilitator: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true // Usually Scrum Master
  },
  
  productOwner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },

  timestamps: {
    planningStarted: Date,
    planningCompleted: Date,
    commitmentFinalized: Date,
    sprintStarted: Date,
    sprintCompleted: Date,
    retrospectiveCompleted: Date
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
sprintCommitmentSchema.index({ sprint: 1, project: 1 });
sprintCommitmentSchema.index({ project: 1, status: 1 });
sprintCommitmentSchema.index({ 'developmentTeam.members.userId': 1 });
sprintCommitmentSchema.index({ createdBy: 1 });
sprintCommitmentSchema.index({ facilitator: 1 });
sprintCommitmentSchema.index({ productOwner: 1 });
sprintCommitmentSchema.index({ createdAt: -1 });

// Virtual for commitment health score
sprintCommitmentSchema.virtual('commitmentHealth').get(function() {
  if (!this.commitmentTracking || !this.finalCommitment) return 'unknown';
  
  const totalCommitted = this.finalCommitment.totalCommittedStoryPoints;
  const latestProgress = this.commitmentTracking.dailyProgress[this.commitmentTracking.dailyProgress.length - 1];
  
  if (!latestProgress) return 'no-data';
  
  const completed = latestProgress.completedStoryPoints;
  const remaining = latestProgress.remainingStoryPoints;
  const completionRate = totalCommitted > 0 ? (completed / totalCommitted) * 100 : 0;
  
  if (completionRate >= 90) return 'excellent';
  if (completionRate >= 75) return 'good';
  if (completionRate >= 50) return 'fair';
  if (completionRate >= 25) return 'at-risk';
  return 'critical';
});

// Virtual for velocity accuracy
sprintCommitmentSchema.virtual('velocityAccuracy').get(function() {
  if (!this.retrospectiveData || !this.retrospectiveData.commitmentRetrospective) return null;
  
  const retrospective = this.retrospectiveData.commitmentRetrospective;
  const plannedVelocity = this.velocityAnalysis?.forecastedVelocity?.recommended || 0;
  const actualVelocity = retrospective.actualVelocity || 0;
  
  if (plannedVelocity === 0) return null;
  
  const accuracy = 100 - Math.abs((actualVelocity - plannedVelocity) / plannedVelocity * 100);
  return Math.max(0, Math.min(100, accuracy));
});

// Virtual for team consensus score
sprintCommitmentSchema.virtual('teamConsensusScore').get(function() {
  if (!this.commitmentProcess || !this.commitmentProcess.teamVoting) return 0;
  
  const finalVote = this.commitmentProcess.teamVoting.finalVote;
  if (!finalVote || finalVote.totalVotes === 0) return 0;
  
  return (finalVote.commitVotes / finalVote.totalVotes) * 100;
});

// Methods
sprintCommitmentSchema.methods.calculateCapacityUtilization = function() {
  const totalCapacity = this.developmentTeam.totalCapacity.availableHours;
  const estimatedHours = this.finalCommitment.totalEstimatedHours;
  
  if (totalCapacity === 0) return 0;
  return (estimatedHours / totalCapacity) * 100;
};

sprintCommitmentSchema.methods.validateCommitmentFeasibility = function() {
  const issues = [];
  const warnings = [];
  
  // Check capacity utilization
  const utilization = this.calculateCapacityUtilization();
  if (utilization > 95) {
    issues.push('Capacity utilization exceeds 95% - high risk of overcommitment');
  } else if (utilization > 85) {
    warnings.push('Capacity utilization above 85% - monitor closely');
  }
  
  // Check velocity alignment
  const recommendedVelocity = this.velocityAnalysis?.forecastedVelocity?.recommended || 0;
  const committedPoints = this.finalCommitment.totalCommittedStoryPoints;
  
  if (committedPoints > recommendedVelocity * 1.2) {
    issues.push('Committed story points exceed recommended velocity by more than 20%');
  } else if (committedPoints > recommendedVelocity * 1.1) {
    warnings.push('Committed story points exceed recommended velocity by 10-20%');
  }
  
  // Check team consensus
  const consensusScore = this.teamConsensusScore;
  if (consensusScore < 70) {
    issues.push('Low team consensus on commitment - consider revisiting planning');
  } else if (consensusScore < 85) {
    warnings.push('Moderate team consensus - ensure continued alignment');
  }
  
  // Check dependency risks
  const dependencyValidation = this.validation?.dependencyValidation;
  if (dependencyValidation) {
    const blockedDependencies = dependencyValidation.externalDependencies?.filter(dep => dep.status === 'blocked').length || 0;
    const atRiskDependencies = dependencyValidation.externalDependencies?.filter(dep => dep.status === 'at-risk').length || 0;
    
    if (blockedDependencies > 0) {
      issues.push(`${blockedDependencies} external dependencies are blocked`);
    }
    if (atRiskDependencies > 0) {
      warnings.push(`${atRiskDependencies} external dependencies are at risk`);
    }
  }
  
  return {
    feasible: issues.length === 0,
    issues,
    warnings,
    riskLevel: issues.length > 0 ? 'high' : warnings.length > 2 ? 'medium' : 'low'
  };
};

sprintCommitmentSchema.methods.updateProgress = function(completedStoryPoints, impediments = [], newRisks = []) {
  const today = new Date();
  const existingEntry = this.commitmentTracking.dailyProgress.find(
    entry => entry.date.toDateString() === today.toDateString()
  );
  
  const remainingStoryPoints = this.finalCommitment.totalCommittedStoryPoints - completedStoryPoints;
  const burndownRate = completedStoryPoints / this.finalCommitment.totalCommittedStoryPoints;
  
  if (existingEntry) {
    existingEntry.completedStoryPoints = completedStoryPoints;
    existingEntry.remainingStoryPoints = remainingStoryPoints;
    existingEntry.burndownRate = burndownRate;
    existingEntry.impediments = impediments;
    existingEntry.newRisks = newRisks;
  } else {
    this.commitmentTracking.dailyProgress.push({
      date: today,
      completedStoryPoints,
      remainingStoryPoints,
      burndownRate,
      impediments,
      newRisks
    });
  }
  
  return this.save();
};

sprintCommitmentSchema.methods.adjustCommitment = function(adjustmentData) {
  this.commitmentTracking.commitmentAdjustments.push({
    adjustmentDate: new Date(),
    ...adjustmentData
  });
  
  // Update version and change log
  this.version += 1;
  this.changeLog.push({
    version: this.version,
    changes: `Commitment adjusted: ${adjustmentData.reason}`,
    changedBy: adjustmentData.changedBy || this.facilitator,
    timestamp: new Date()
  });
  
  return this.save();
};

// Static methods
sprintCommitmentSchema.statics.getTeamVelocityHistory = async function(teamMembers, projectId, lookbackSprints = 6) {
  const memberIds = teamMembers.map(member => member.userId);
  
  const commitments = await this.find({
    project: projectId,
    'developmentTeam.members.userId': { $in: memberIds },
    status: 'completed',
    'retrospectiveData.commitmentRetrospective.actualVelocity': { $exists: true }
  })
  .sort({ createdAt: -1 })
  .limit(lookbackSprints)
  .populate('sprint', 'sprintNumber startDate endDate');
  
  return commitments.map(commitment => ({
    sprintNumber: commitment.sprint.sprintNumber,
    actualVelocity: commitment.retrospectiveData.commitmentRetrospective.actualVelocity,
    plannedVelocity: commitment.velocityAnalysis?.forecastedVelocity?.recommended,
    startDate: commitment.sprint.startDate,
    endDate: commitment.sprint.endDate
  }));
};

sprintCommitmentSchema.statics.calculateTeamCapacity = function(teamMembers, sprintDurationWeeks) {
  const workingDaysPerWeek = 5;
  const hoursPerDay = 8;
  const totalSprintHours = sprintDurationWeeks * workingDaysPerWeek * hoursPerDay;
  
  let totalCapacity = 0;
  let availableCapacity = 0;
  
  teamMembers.forEach(member => {
    const memberCapacity = totalSprintHours * (member.availabilityPercentage / 100);
    const vacationHours = member.plannedVacationDays * hoursPerDay;
    const otherCommitmentHours = member.otherCommitments.reduce((total, commitment) => {
      return total + (memberCapacity * (commitment.timePercentage / 100));
    }, 0);
    
    const memberAvailableCapacity = memberCapacity - vacationHours - otherCommitmentHours;
    
    totalCapacity += memberCapacity;
    availableCapacity += Math.max(0, memberAvailableCapacity);
  });
  
  return {
    totalHours: totalCapacity,
    availableHours: availableCapacity,
    utilizationRate: totalCapacity > 0 ? (availableCapacity / totalCapacity) * 100 : 0
  };
};

sprintCommitmentSchema.statics.generateVelocityForecast = function(historicalVelocities, adjustmentFactors = []) {
  if (historicalVelocities.length === 0) {
    return {
      optimistic: 0,
      realistic: 0,
      pessimistic: 0,
      recommended: 0
    };
  }
  
  const average = historicalVelocities.reduce((sum, vel) => sum + vel, 0) / historicalVelocities.length;
  const standardDeviation = Math.sqrt(
    historicalVelocities.reduce((sum, vel) => sum + Math.pow(vel - average, 2), 0) / historicalVelocities.length
  );
  
  // Base forecasts
  let optimistic = average + standardDeviation;
  let realistic = average;
  let pessimistic = Math.max(0, average - standardDeviation);
  
  // Apply adjustment factors
  adjustmentFactors.forEach(factor => {
    const adjustment = factor.adjustmentPercentage / 100;
    if (factor.impact === 'positive') {
      optimistic *= (1 + adjustment);
      realistic *= (1 + adjustment * 0.7);
      pessimistic *= (1 + adjustment * 0.3);
    } else if (factor.impact === 'negative') {
      optimistic *= (1 - adjustment * 0.3);
      realistic *= (1 - adjustment * 0.7);
      pessimistic *= (1 - adjustment);
    }
  });
  
  // Ensure non-negative values
  optimistic = Math.max(0, optimistic);
  realistic = Math.max(0, realistic);
  pessimistic = Math.max(0, pessimistic);
  
  // Recommended velocity (conservative approach)
  const recommended = realistic * 0.85;
  
  return {
    optimistic: Math.round(optimistic),
    realistic: Math.round(realistic),
    pessimistic: Math.round(pessimistic),
    recommended: Math.round(recommended)
  };
};

module.exports = mongoose.model('SprintCommitment', sprintCommitmentSchema);