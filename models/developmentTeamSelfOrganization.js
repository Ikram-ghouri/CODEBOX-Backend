const mongoose = require('mongoose');

// SCRUM Development Team Self-Organization Model
// Implements Development Team role-specific features for SCRUM compliance

const developmentTeamSelfOrganizationSchema = new mongoose.Schema({
  // Core Development Team Information
  team: {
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
  teamMembers: [{
    memberId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    role: {
      type: String,
      enum: ['developer', 'tester', 'designer', 'analyst', 'architect', 'devops'],
      required: true
    },
    skills: [{
      skill: {
        type: String,
        required: true
      },
      proficiency: {
        type: String,
        enum: ['beginner', 'intermediate', 'advanced', 'expert'],
        required: true
      },
      yearsExperience: {
        type: Number,
        min: 0,
        default: 0
      },
      certified: {
        type: Boolean,
        default: false
      },
      willingToTeach: {
        type: Boolean,
        default: true
      },
      learningGoals: [String]
    }],
    availability: {
      hoursPerSprint: {
        type: Number,
        required: true,
        min: 1
      },
      capacity: {
        type: Number,
        min: 0,
        max: 100,
        default: 100 // percentage
      },
      timeZone: {
        type: String,
        default: 'UTC'
      },
      workingHours: {
        start: String, // format: "HH:MM"
        end: String    // format: "HH:MM"
      }
    },
    selfOrganizationMetrics: {
      autonomyLevel: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      collaborationScore: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      initiativeLevel: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      problemSolvingAbility: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      knowledgeSharingFrequency: {
        type: Number,
        min: 0,
        max: 10,
        default: 5
      }
    },
    joinDate: {
      type: Date,
      default: Date.now
    }
  }],

  // Cross-Functional Collaboration
  crossFunctionalCollaboration: {
    skillMatrix: [{
      skill: {
        type: String,
        required: true
      },
      requiredForProject: {
        type: Boolean,
        default: true
      },
      currentCoverage: [{
        memberId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        },
        proficiency: {
          type: String,
          enum: ['beginner', 'intermediate', 'advanced', 'expert'],
          required: true
        },
        primary: {
          type: Boolean,
          default: false
        },
        backup: {
          type: Boolean,
          default: false
        }
      }],
      gapAnalysis: {
        hasGap: {
          type: Boolean,
          default: false
        },
        severity: {
          type: String,
          enum: ['critical', 'high', 'medium', 'low'],
          default: 'medium'
        },
        mitigationPlan: String,
        learningPlan: [{
          memberId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User'
          },
          targetProficiency: {
            type: String,
            enum: ['beginner', 'intermediate', 'advanced', 'expert']
          },
          estimatedTimeframe: String,
          mentor: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User'
          }
        }]
      }
    }],
    
    pairProgrammingSessions: [{
      sessionId: {
        type: String,
        required: true,
        unique: true
      },
      participants: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
      }],
      task: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Task'
      },
      date: {
        type: Date,
        default: Date.now
      },
      duration: {
        type: Number,
        required: true // minutes
      },
      objectives: [String],
      outcomes: [String],
      knowledgeTransferred: [{
        from: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        },
        to: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        },
        topic: String,
        effectiveness: {
          type: Number,
          min: 1,
          max: 10,
          default: 5
        }
      }],
      satisfaction: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      followUpRequired: {
        type: Boolean,
        default: false
      }
    }],
    
    knowledgeSharingActivities: [{
      activityId: {
        type: String,
        required: true
      },
      type: {
        type: String,
        enum: ['tech-talk', 'code-review', 'demo', 'workshop', 'documentation', 'mentoring'],
        required: true
      },
      presenter: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
      },
      attendees: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }],
      topic: {
        type: String,
        required: true
      },
      description: {
        type: String,
        maxlength: 1000
      },
      date: {
        type: Date,
        default: Date.now
      },
      duration: {
        type: Number,
        required: true // minutes
      },
      materials: [String], // URLs or file references
      learningObjectives: [String],
      feedback: [{
        fromMember: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        },
        rating: {
          type: Number,
          min: 1,
          max: 10,
          required: true
        },
        comments: String,
        applicability: {
          type: Number,
          min: 1,
          max: 10,
          default: 5
        }
      }],
      impact: {
        knowledgeGained: {
          type: Number,
          min: 1,
          max: 10,
          default: 5
        },
        practiceAdopted: {
          type: Boolean,
          default: false
        },
        teamEfficiencyImprovement: {
          type: Number,
          min: -10,
          max: 10,
          default: 0
        }
      }
    }],
    
    collaborationMetrics: {
      pairProgrammingFrequency: {
        type: Number,
        default: 0 // sessions per sprint
      },
      knowledgeSharingFrequency: {
        type: Number,
        default: 0 // activities per sprint
      },
      crossFunctionalWorkPercentage: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      },
      skillGapCoverage: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      },
      teamCohesionScore: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      }
    }
  },

  // Collective Ownership
  collectiveOwnership: {
    codeOwnership: [{
      component: {
        type: String,
        required: true
      },
      repository: String,
      primaryContributors: [{
        memberId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        },
        contributionPercentage: {
          type: Number,
          min: 0,
          max: 100,
          required: true
        },
        expertiseLevel: {
          type: String,
          enum: ['beginner', 'intermediate', 'advanced', 'expert'],
          required: true
        },
        lastContribution: Date
      }],
      backupContributors: [{
        memberId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        },
        familiarityLevel: {
          type: String,
          enum: ['none', 'basic', 'moderate', 'good'],
          default: 'basic'
        },
        lastReview: Date,
        canModify: {
          type: Boolean,
          default: true
        }
      }],
      ownershipHealth: {
        busFactor: {
          type: Number,
          min: 1,
          default: 1
        },
        knowledgeDistribution: {
          type: Number,
          min: 0,
          max: 100,
          default: 0
        },
        documentationQuality: {
          type: Number,
          min: 1,
          max: 10,
          default: 5
        },
        testCoverage: {
          type: Number,
          min: 0,
          max: 100,
          default: 0
        }
      },
      riskFactors: [{
        risk: {
          type: String,
          enum: ['single-point-of-failure', 'outdated-documentation', 'low-test-coverage', 'complex-architecture'],
          required: true
        },
        severity: {
          type: String,
          enum: ['critical', 'high', 'medium', 'low'],
          default: 'medium'
        },
        mitigationPlan: String,
        status: {
          type: String,
          enum: ['identified', 'planning', 'mitigating', 'resolved'],
          default: 'identified'
        }
      }]
    }],
    
    qualityResponsibility: {
      codeReviewPractices: {
        reviewCoverage: {
          type: Number,
          min: 0,
          max: 100,
          default: 0
        },
        averageReviewTime: {
          type: Number,
          default: 0 // hours
        },
        reviewQualityScore: {
          type: Number,
          min: 1,
          max: 10,
          default: 5
        },
        participationRate: {
          type: Number,
          min: 0,
          max: 100,
          default: 0
        }
      },
      testingPractices: {
        unitTestCoverage: {
          type: Number,
          min: 0,
          max: 100,
          default: 0
        },
        integrationTestCoverage: {
          type: Number,
          min: 0,
          max: 100,
          default: 0
        },
        automatedTestingLevel: {
          type: Number,
          min: 1,
          max: 10,
          default: 5
        },
        defectRate: {
          type: Number,
          default: 0 // defects per story point
        }
      },
      qualityMetrics: {
        codeQualityScore: {
          type: Number,
          min: 1,
          max: 10,
          default: 5
        },
        technicalDebtLevel: {
          type: String,
          enum: ['low', 'moderate', 'high', 'critical'],
          default: 'moderate'
        },
        refactoringFrequency: {
          type: Number,
          default: 0 // refactoring tasks per sprint
        }
      }
    },
    
    ownershipMetrics: {
      codeOwnershipDistribution: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      },
      collectiveResponsibilityScore: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      knowledgeSpreadIndex: {
        type: Number,
        min: 0,
        max: 1,
        default: 0.5
      },
      busFactor: {
        type: Number,
        min: 1,
        default: 1
      }
    }
  },

  // Technical Decision-Making Autonomy
  technicalDecisionMaking: {
    decisionCategories: [{
      category: {
        type: String,
        enum: ['architecture', 'technology-choice', 'implementation-approach', 'tool-selection', 'process-improvement'],
        required: true
      },
      autonomyLevel: {
        type: String,
        enum: ['full-autonomy', 'guided-autonomy', 'consultation-required', 'approval-required'],
        default: 'guided-autonomy'
      },
      escalationThreshold: {
        impact: {
          type: String,
          enum: ['low', 'medium', 'high', 'critical'],
          default: 'high'
        },
        cost: {
          type: Number,
          default: 1000 // currency units
        },
        timeframe: {
          type: String,
          enum: ['immediate', 'sprint', 'release', 'long-term'],
          default: 'sprint'
        }
      },
      decisionMakers: [{
        memberId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        },
        weight: {
          type: Number,
          min: 1,
          max: 10,
          default: 5
        },
        expertise: {
          type: String,
          enum: ['beginner', 'intermediate', 'advanced', 'expert'],
          required: true
        }
      }]
    }],
    
    technicalDecisions: [{
      decisionId: {
        type: String,
        required: true,
        unique: true
      },
      title: {
        type: String,
        required: true,
        maxlength: 200
      },
      description: {
        type: String,
        required: true,
        maxlength: 2000
      },
      category: {
        type: String,
        enum: ['architecture', 'technology-choice', 'implementation-approach', 'tool-selection', 'process-improvement'],
        required: true
      },
      initiatedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
      },
      participants: [{
        memberId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        },
        role: {
          type: String,
          enum: ['decision-maker', 'advisor', 'implementer', 'stakeholder'],
          required: true
        },
        contribution: String
      }],
      options: [{
        option: {
          type: String,
          required: true
        },
        pros: [String],
        cons: [String],
        costs: {
          development: Number,
          maintenance: Number,
          learning: Number
        },
        risks: [{
          risk: String,
          probability: {
            type: String,
            enum: ['low', 'medium', 'high'],
            default: 'medium'
          },
          impact: {
            type: String,
            enum: ['low', 'medium', 'high'],
            default: 'medium'
          },
          mitigation: String
        }],
        votes: [{
          memberId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User'
          },
          preference: {
            type: Number,
            min: 1,
            max: 10,
            required: true
          },
          rationale: String
        }]
      }],
      decisionProcess: {
        method: {
          type: String,
          enum: ['consensus', 'majority-vote', 'weighted-vote', 'expert-decision', 'scrum-master-facilitated'],
          default: 'consensus'
        },
        timeboxed: {
          type: Boolean,
          default: true
        },
        duration: {
          type: Number,
          default: 60 // minutes
        },
        documentation: {
          type: Boolean,
          default: true
        }
      },
      outcome: {
        selectedOption: String,
        rationale: {
          type: String,
          maxlength: 1000
        },
        decisionDate: Date,
        implementationDate: Date,
        consensusLevel: {
          type: String,
          enum: ['unanimous', 'strong-consensus', 'majority', 'disputed'],
          default: 'majority'
        },
        dissent: [{
          memberId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User'
          },
          concern: String,
          severity: {
            type: String,
            enum: ['minor', 'moderate', 'major'],
            default: 'moderate'
          }
        }]
      },
      review: {
        reviewDate: Date,
        outcome: {
          type: String,
          enum: ['successful', 'partially-successful', 'unsuccessful', 'too-early'],
          default: 'too-early'
        },
        lessonsLearned: String,
        adjustments: String,
        futureConsiderations: [String]
      }
    }],
    
    decisionMakingMetrics: {
      averageDecisionTime: {
        type: Number,
        default: 0 // hours
      },
      consensusRate: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      },
      implementationSuccessRate: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      },
      teamSatisfactionWithProcess: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      escalationRate: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      }
    }
  },

  // Self-Organization Assessment
  selfOrganizationAssessment: {
    maturityIndicators: {
      autonomy: {
        taskSelection: {
          type: Number,
          min: 1,
          max: 5,
          default: 3
        },
        problemSolving: {
          type: Number,
          min: 1,
          max: 5,
          default: 3
        },
        processImprovement: {
          type: Number,
          min: 1,
          max: 5,
          default: 3
        },
        conflictResolution: {
          type: Number,
          min: 1,
          max: 5,
          default: 3
        }
      },
      collaboration: {
        knowledgeSharing: {
          type: Number,
          min: 1,
          max: 5,
          default: 3
        },
        crossFunctionalWork: {
          type: Number,
          min: 1,
          max: 5,
          default: 3
        },
        collectiveDecisionMaking: {
          type: Number,
          min: 1,
          max: 5,
          default: 3
        },
        mutualSupport: {
          type: Number,
          min: 1,
          max: 5,
          default: 3
        }
      },
      accountability: {
        commitmentAdherence: {
          type: Number,
          min: 1,
          max: 5,
          default: 3
        },
        qualityOwnership: {
          type: Number,
          min: 1,
          max: 5,
          default: 3
        },
        transparentCommunication: {
          type: Number,
          min: 1,
          max: 5,
          default: 3
        },
        continuousImprovement: {
          type: Number,
          min: 1,
          max: 5,
          default: 3
        }
      }
    },
    
    overallMaturityLevel: {
      type: Number,
      min: 1,
      max: 5,
      default: 3
    },
    
    maturityProgression: [{
      assessmentDate: {
        type: Date,
        default: Date.now
      },
      autonomyScore: {
        type: Number,
        min: 1,
        max: 5,
        required: true
      },
      collaborationScore: {
        type: Number,
        min: 1,
        max: 5,
        required: true
      },
      accountabilityScore: {
        type: Number,
        min: 1,
        max: 5,
        required: true
      },
      overallScore: {
        type: Number,
        min: 1,
        max: 5,
        required: true
      },
      improvementAreas: [String],
      actionPlan: [String],
      assessedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    }],
    
    improvementInitiatives: [{
      initiativeId: {
        type: String,
        required: true
      },
      title: {
        type: String,
        required: true
      },
      description: {
        type: String,
        maxlength: 1000
      },
      targetArea: {
        type: String,
        enum: ['autonomy', 'collaboration', 'accountability', 'technical-skills', 'process'],
        required: true
      },
      owner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      participants: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }],
      startDate: {
        type: Date,
        default: Date.now
      },
      targetDate: Date,
      status: {
        type: String,
        enum: ['planned', 'in-progress', 'completed', 'cancelled'],
        default: 'planned'
      },
      successMetrics: [String],
      progress: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
      },
      outcomes: String,
      lessonsLearned: String
    }]
  },

  // Team Performance Metrics
  performanceMetrics: {
    velocityTrends: [{
      sprint: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Sprint'
      },
      plannedVelocity: {
        type: Number,
        required: true
      },
      actualVelocity: {
        type: Number,
        required: true
      },
      selfOrganizationFactors: [{
        factor: {
          type: String,
          enum: ['skill-distribution', 'collaboration-quality', 'decision-speed', 'impediment-resolution'],
          required: true
        },
        impact: {
          type: String,
          enum: ['positive', 'neutral', 'negative'],
          required: true
        },
        description: String
      }]
    }],
    
    teamEffectiveness: {
      currentLevel: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
      },
      trend: {
        type: String,
        enum: ['improving', 'stable', 'declining'],
        default: 'stable'
      },
      factorsInfluencing: [String],
      measurementDate: {
        type: Date,
        default: Date.now
      }
    },
    
    selfOrganizationMetrics: {
      autonomyIndex: {
        type: Number,
        min: 0,
        max: 100,
        default: 50
      },
      collaborationIndex: {
        type: Number,
        min: 0,
        max: 100,
        default: 50
      },
      ownershipIndex: {
        type: Number,
        min: 0,
        max: 100,
        default: 50
      },
      innovationIndex: {
        type: Number,
        min: 0,
        max: 100,
        default: 50
      },
      learningIndex: {
        type: Number,
        min: 0,
        max: 100,
        default: 50
      }
    }
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for performance
developmentTeamSelfOrganizationSchema.index({ team: 1, sprint: 1 });
developmentTeamSelfOrganizationSchema.index({ 'teamMembers.memberId': 1 });
developmentTeamSelfOrganizationSchema.index({ createdAt: -1 });

// Virtual for overall self-organization score
developmentTeamSelfOrganizationSchema.virtual('overallSelfOrganizationScore').get(function() {
  const metrics = this.performanceMetrics?.selfOrganizationMetrics;
  if (!metrics) return 0;
  
  const scores = [
    metrics.autonomyIndex || 0,
    metrics.collaborationIndex || 0,
    metrics.ownershipIndex || 0,
    metrics.innovationIndex || 0,
    metrics.learningIndex || 0
  ];
  
  return (scores.reduce((sum, score) => sum + score, 0) / scores.length).toFixed(1);
});

// Virtual for team skill coverage
developmentTeamSelfOrganizationSchema.virtual('teamSkillCoverage').get(function() {
  if (!this.crossFunctionalCollaboration?.skillMatrix) return { total: 0 };
  
  const skillMatrix = this.crossFunctionalCollaboration.skillMatrix;
  const coverage = {
    total: skillMatrix.length,
    adequatelyCovered: skillMatrix.filter(skill => 
      skill.currentCoverage?.length >= 2 && 
      skill.currentCoverage.some(c => ['advanced', 'expert'].includes(c.proficiency))
    ).length,
    atRisk: skillMatrix.filter(skill => 
      skill.gapAnalysis?.hasGap && 
      ['critical', 'high'].includes(skill.gapAnalysis.severity)
    ).length,
    coveragePercentage: 0
  };
  
  if (coverage.total > 0) {
    coverage.coveragePercentage = ((coverage.adequatelyCovered / coverage.total) * 100).toFixed(1);
  }
  
  return coverage;
});

// Virtual for decision-making effectiveness
developmentTeamSelfOrganizationSchema.virtual('decisionMakingEffectiveness').get(function() {
  if (!this.technicalDecisionMaking?.technicalDecisions) return { total: 0 };
  
  const decisions = this.technicalDecisionMaking.technicalDecisions;
  const effectiveness = {
    total: decisions.length,
    completed: decisions.filter(d => d.outcome?.selectedOption).length,
    successful: decisions.filter(d => 
      d.review?.outcome === 'successful' || d.review?.outcome === 'partially-successful'
    ).length,
    consensual: decisions.filter(d => 
      ['unanimous', 'strong-consensus'].includes(d.outcome?.consensusLevel)
    ).length,
    successRate: 0,
    consensusRate: 0
  };
  
  if (effectiveness.completed > 0) {
    effectiveness.successRate = ((effectiveness.successful / effectiveness.completed) * 100).toFixed(1);
    effectiveness.consensusRate = ((effectiveness.consensual / effectiveness.completed) * 100).toFixed(1);
  }
  
  return effectiveness;
});

// Pre-save middleware to calculate metrics
developmentTeamSelfOrganizationSchema.pre('save', function(next) {
  // Calculate collaboration metrics
  if (this.crossFunctionalCollaboration) {
    const collab = this.crossFunctionalCollaboration;
    const metrics = collab.collaborationMetrics;
    
    if (collab.pairProgrammingSessions) {
      metrics.pairProgrammingFrequency = collab.pairProgrammingSessions.length;
    }
    
    if (collab.knowledgeSharingActivities) {
      metrics.knowledgeSharingFrequency = collab.knowledgeSharingActivities.length;
    }
    
    if (collab.skillMatrix) {
      const adequatelyCovered = collab.skillMatrix.filter(skill => 
        skill.currentCoverage?.length >= 2
      ).length;
      metrics.skillGapCoverage = collab.skillMatrix.length > 0 ? 
        (adequatelyCovered / collab.skillMatrix.length) * 100 : 0;
    }
  }
  
  // Calculate collective ownership metrics
  if (this.collectiveOwnership?.codeOwnership) {
    const ownership = this.collectiveOwnership;
    const components = ownership.codeOwnership;
    
    if (components.length > 0) {
      const totalBusFactor = components.reduce((sum, comp) => 
        sum + (comp.ownershipHealth?.busFactor || 1), 0
      );
      ownership.ownershipMetrics.busFactor = totalBusFactor / components.length;
      
      const distributedComponents = components.filter(comp => 
        comp.primaryContributors?.length > 1 || comp.backupContributors?.length > 0
      ).length;
      ownership.ownershipMetrics.codeOwnershipDistribution = 
        (distributedComponents / components.length) * 100;
    }
  }
  
  // Calculate overall self-organization assessment
  if (this.selfOrganizationAssessment?.maturityIndicators) {
    const indicators = this.selfOrganizationAssessment.maturityIndicators;
    
    const autonomyScores = Object.values(indicators.autonomy || {});
    const collaborationScores = Object.values(indicators.collaboration || {});
    const accountabilityScores = Object.values(indicators.accountability || {});
    
    const autonomyAvg = autonomyScores.length > 0 ? 
      autonomyScores.reduce((sum, score) => sum + score, 0) / autonomyScores.length : 3;
    const collaborationAvg = collaborationScores.length > 0 ? 
      collaborationScores.reduce((sum, score) => sum + score, 0) / collaborationScores.length : 3;
    const accountabilityAvg = accountabilityScores.length > 0 ? 
      accountabilityScores.reduce((sum, score) => sum + score, 0) / accountabilityScores.length : 3;
    
    this.selfOrganizationAssessment.overallMaturityLevel = 
      (autonomyAvg + collaborationAvg + accountabilityAvg) / 3;
  }
  
  next();
});

// Instance methods
developmentTeamSelfOrganizationSchema.methods.addTeamMember = function(memberData) {
  // Check if member already exists
  const existingIndex = this.teamMembers.findIndex(member => 
    member.memberId.toString() === memberData.memberId.toString()
  );
  
  if (existingIndex >= 0) {
    this.teamMembers[existingIndex] = { ...this.teamMembers[existingIndex], ...memberData };
  } else {
    this.teamMembers.push(memberData);
  }
  
  return this.save();
};

developmentTeamSelfOrganizationSchema.methods.recordPairProgrammingSession = function(sessionData) {
  const sessionId = `pair_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  
  this.crossFunctionalCollaboration.pairProgrammingSessions.push({
    sessionId,
    ...sessionData
  });
  
  return this.save();
};

developmentTeamSelfOrganizationSchema.methods.addKnowledgeSharingActivity = function(activityData) {
  const activityId = `knowledge_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  
  this.crossFunctionalCollaboration.knowledgeSharingActivities.push({
    activityId,
    ...activityData
  });
  
  return this.save();
};

developmentTeamSelfOrganizationSchema.methods.makeTechnicalDecision = function(decisionData) {
  const decisionId = `decision_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  
  this.technicalDecisionMaking.technicalDecisions.push({
    decisionId,
    ...decisionData
  });
  
  return this.save();
};

developmentTeamSelfOrganizationSchema.methods.updateMaturityAssessment = function(assessmentData) {
  this.selfOrganizationAssessment.maturityProgression.push({
    ...assessmentData,
    assessmentDate: new Date()
  });
  
  return this.save();
};

// Static methods
developmentTeamSelfOrganizationSchema.statics.getTeamMetrics = function(teamId, sprintId) {
  const match = { team: teamId };
  if (sprintId) match.sprint = sprintId;
  
  return this.aggregate([
    { $match: match },
    {
      $group: {
        _id: null,
        avgMaturityLevel: { $avg: '$selfOrganizationAssessment.overallMaturityLevel' },
        avgCollaborationScore: { $avg: '$crossFunctionalCollaboration.collaborationMetrics.teamCohesionScore' },
        avgAutonomyIndex: { $avg: '$performanceMetrics.selfOrganizationMetrics.autonomyIndex' },
        totalPairSessions: { $sum: '$crossFunctionalCollaboration.collaborationMetrics.pairProgrammingFrequency' },
        totalKnowledgeSharing: { $sum: '$crossFunctionalCollaboration.collaborationMetrics.knowledgeSharingFrequency' },
        avgDecisionTime: { $avg: '$technicalDecisionMaking.decisionMakingMetrics.averageDecisionTime' }
      }
    }
  ]);
};

developmentTeamSelfOrganizationSchema.statics.getSkillGapAnalysis = function(teamId) {
  return this.aggregate([
    { $match: { team: teamId } },
    { $unwind: '$crossFunctionalCollaboration.skillMatrix' },
    {
      $group: {
        _id: '$crossFunctionalCollaboration.skillMatrix.skill',
        requiredForProject: { $first: '$crossFunctionalCollaboration.skillMatrix.requiredForProject' },
        coverageCount: { $sum: { $size: '$crossFunctionalCollaboration.skillMatrix.currentCoverage' } },
        hasGap: { $first: '$crossFunctionalCollaboration.skillMatrix.gapAnalysis.hasGap' },
        severity: { $first: '$crossFunctionalCollaboration.skillMatrix.gapAnalysis.severity' }
      }
    },
    { $sort: { severity: 1, hasGap: -1 } }
  ]);
};

module.exports = mongoose.model('DevelopmentTeamSelfOrganization', developmentTeamSelfOrganizationSchema);