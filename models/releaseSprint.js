const mongoose = require('mongoose');

// Release Sprint Schema
const releaseSprintSchema = new mongoose.Schema({
  project: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Project',
    required: true
    // index: true - Removed to avoid duplicate index warning (compound index defined below)
  },
  
  // Basic Release Sprint Information
  releaseName: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100
  },
  releaseVersion: {
    type: String,
    required: true,
    trim: true,
    maxlength: 20,
    validate: {
      validator: function(v) {
        return /^v?\d+\.\d+\.\d+(-[a-zA-Z0-9]+)?$/.test(v);
      },
      message: 'Release version must follow semantic versioning (e.g., v1.2.3 or 1.2.3-beta)'
    }
  },
  releaseType: {
    type: String,
    enum: ['major', 'minor', 'patch', 'hotfix', 'beta', 'rc'],
    required: true,
    default: 'minor'
  },
  
  // Sprint Association
  baseSprint: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Sprint',
    required: true
  },
  
  // Release Timeline
  releaseSchedule: {
    plannedReleaseDate: {
      type: Date,
      required: true
    },
    actualReleaseDate: {
      type: Date
    },
    releaseDeadline: {
      type: Date,
      required: true
    },
    preparationStartDate: {
      type: Date,
      required: true,
      default: function() {
        // Start preparation 1 week before planned release
        return new Date(this.releaseSchedule.plannedReleaseDate.getTime() - (7 * 24 * 60 * 60 * 1000));
      }
    }
  },
  
  // Release Readiness Validation
  readinessChecklist: {
    codeComplete: {
      status: {
        type: String,
        enum: ['pending', 'in-progress', 'completed', 'failed'],
        default: 'pending'
      },
      completedAt: Date,
      completedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      notes: String
    },
    testingComplete: {
      status: {
        type: String,
        enum: ['pending', 'in-progress', 'completed', 'failed'],
        default: 'pending'
      },
      completedAt: Date,
      completedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      testCoverage: {
        type: Number,
        min: 0,
        max: 100
      },
      notes: String
    },
    documentationComplete: {
      status: {
        type: String,
        enum: ['pending', 'in-progress', 'completed', 'failed'],
        default: 'pending'
      },
      completedAt: Date,
      completedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      notes: String
    },
    securityReview: {
      status: {
        type: String,
        enum: ['pending', 'in-progress', 'completed', 'failed'],
        default: 'pending'
      },
      completedAt: Date,
      completedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      vulnerabilitiesFound: {
        type: Number,
        default: 0
      },
      criticalIssues: {
        type: Number,
        default: 0
      },
      notes: String
    },
    performanceValidation: {
      status: {
        type: String,
        enum: ['pending', 'in-progress', 'completed', 'failed'],
        default: 'pending'
      },
      completedAt: Date,
      completedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      performanceScore: {
        type: Number,
        min: 0,
        max: 100
      },
      notes: String
    },
    deploymentReady: {
      status: {
        type: String,
        enum: ['pending', 'in-progress', 'completed', 'failed'],
        default: 'pending'
      },
      completedAt: Date,
      completedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      environmentsValidated: [{
        environment: {
          type: String,
          enum: ['development', 'staging', 'production'],
          required: true
        },
        validated: {
          type: Boolean,
          default: false
        },
        validatedAt: Date,
        validatedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        }
      }],
      notes: String
    }
  },
  
  // Deployment Tracking
  deploymentPipeline: {
    buildNumber: {
      type: String,
      trim: true
    },
    buildStatus: {
      type: String,
      enum: ['pending', 'building', 'success', 'failed'],
      default: 'pending'
    },
    buildUrl: {
      type: String,
      trim: true
    },
    deploymentStages: [{
      stage: {
        type: String,
        enum: ['build', 'test', 'staging', 'production'],
        required: true
      },
      status: {
        type: String,
        enum: ['pending', 'in-progress', 'completed', 'failed', 'skipped'],
        default: 'pending'
      },
      startedAt: Date,
      completedAt: Date,
      duration: Number, // in seconds
      logs: [{
        timestamp: {
          type: Date,
          default: Date.now
        },
        level: {
          type: String,
          enum: ['info', 'warning', 'error', 'debug'],
          default: 'info'
        },
        message: {
          type: String,
          required: true
        }
      }],
      deploymentErrors: [{
        error: String,
        timestamp: {
          type: Date,
          default: Date.now
        },
        resolved: {
          type: Boolean,
          default: false
        }
      }]
    }],
    rollbackPlan: {
      hasRollbackPlan: {
        type: Boolean,
        default: false
      },
      rollbackProcedure: String,
      rollbackTested: {
        type: Boolean,
        default: false
      },
      rollbackTimeEstimate: Number // in minutes
    }
  },
  
  // Integration Testing
  integrationTesting: {
    testSuites: [{
      suiteName: {
        type: String,
        required: true
      },
      testType: {
        type: String,
        enum: ['unit', 'integration', 'e2e', 'performance', 'security', 'compatibility'],
        required: true
      },
      status: {
        type: String,
        enum: ['pending', 'running', 'passed', 'failed', 'skipped'],
        default: 'pending'
      },
      totalTests: {
        type: Number,
        default: 0
      },
      passedTests: {
        type: Number,
        default: 0
      },
      failedTests: {
        type: Number,
        default: 0
      },
      skippedTests: {
        type: Number,
        default: 0
      },
      executionTime: Number, // in seconds
      lastRun: Date,
      coverage: {
        type: Number,
        min: 0,
        max: 100
      },
      reportUrl: String
    }],
    overallStatus: {
      type: String,
      enum: ['pending', 'running', 'passed', 'failed'],
      default: 'pending'
    },
    passRate: {
      type: Number,
      min: 0,
      max: 100,
      default: 0
    },
    minimumPassRate: {
      type: Number,
      min: 0,
      max: 100,
      default: 90
    }
  },
  
  // Production Environment Validation
  productionValidation: {
    environmentChecks: [{
      checkName: {
        type: String,
        required: true
      },
      checkType: {
        type: String,
        enum: ['infrastructure', 'database', 'api', 'ui', 'performance', 'security'],
        required: true
      },
      status: {
        type: String,
        enum: ['pending', 'running', 'passed', 'failed'],
        default: 'pending'
      },
      lastChecked: Date,
      result: String,
      details: String
    }],
    healthScore: {
      type: Number,
      min: 0,
      max: 100,
      default: 0
    },
    criticalIssues: [{
      issue: {
        type: String,
        required: true
      },
      severity: {
        type: String,
        enum: ['low', 'medium', 'high', 'critical'],
        default: 'medium'
      },
      resolved: {
        type: Boolean,
        default: false
      },
      resolvedAt: Date,
      resolvedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    }]
  },
  
  // Release Management
  releaseManager: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  releaseTeam: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    role: {
      type: String,
      enum: ['developer', 'tester', 'devops', 'product-owner', 'scrum-master'],
      required: true
    }
  }],
  
  // Release Status and Approval
  status: {
    type: String,
    enum: ['planning', 'preparation', 'testing', 'ready', 'deploying', 'deployed', 'failed', 'cancelled'],
    default: 'planning'
  },
  approvals: [{
    approver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    role: {
      type: String,
      enum: ['product-owner', 'scrum-master', 'tech-lead', 'qa-lead', 'devops-lead'],
      required: true
    },
    approved: {
      type: Boolean,
      default: false
    },
    approvedAt: Date,
    comments: String
  }],
  
  // Risk Assessment
  riskAssessment: {
    riskLevel: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium'
    },
    identifiedRisks: [{
      risk: {
        type: String,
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
      mitigation: String,
      owner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      status: {
        type: String,
        enum: ['identified', 'mitigating', 'mitigated', 'accepted'],
        default: 'identified'
      }
    }],
    overallScore: {
      type: Number,
      min: 0,
      max: 100,
      default: 50
    }
  },
  
  // Release Notes and Communication
  releaseNotes: {
    features: [String],
    bugFixes: [String],
    improvements: [String],
    breakingChanges: [String],
    knownIssues: [String],
    migrationNotes: String,
    rollbackInstructions: String
  },
  
  // Stakeholder Communication
  communications: [{
    type: {
      type: String,
      enum: ['announcement', 'update', 'warning', 'completion'],
      required: true
    },
    audience: {
      type: String,
      enum: ['team', 'stakeholders', 'customers', 'all'],
      required: true
    },
    message: {
      type: String,
      required: true
    },
    sentAt: {
      type: Date,
      default: Date.now
    },
    sentBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    }
  }],
  
  // Post-Release Monitoring
  postReleaseMonitoring: {
    monitoringPeriod: {
      type: Number,
      default: 24 // hours
    },
    metricsToTrack: [{
      metric: {
        type: String,
        required: true
      },
      target: Number,
      actual: Number,
      status: {
        type: String,
        enum: ['monitoring', 'met', 'missed', 'critical'],
        default: 'monitoring'
      }
    }],
    incidentsReported: [{
      incident: String,
      severity: {
        type: String,
        enum: ['low', 'medium', 'high', 'critical'],
        required: true
      },
      reportedAt: {
        type: Date,
        default: Date.now
      },
      resolved: {
        type: Boolean,
        default: false
      },
      resolutionTime: Number // in minutes
    }]
  }
}, {
  timestamps: true,
  collection: 'release_sprints',
  suppressReservedKeysWarning: true
});

// Indexes for performance
releaseSprintSchema.index({ project: 1, status: 1 });
releaseSprintSchema.index({ 'releaseSchedule.plannedReleaseDate': 1 });
releaseSprintSchema.index({ releaseManager: 1 });
releaseSprintSchema.index({ status: 1, createdAt: -1 });

// Virtual for overall readiness percentage
releaseSprintSchema.virtual('readinessPercentage').get(function() {
  const checklist = this.readinessChecklist;
  const checkItems = ['codeComplete', 'testingComplete', 'documentationComplete', 'securityReview', 'performanceValidation', 'deploymentReady'];
  const completedItems = checkItems.filter(item => checklist[item].status === 'completed').length;
  return Math.round((completedItems / checkItems.length) * 100);
});

// Virtual for deployment progress
releaseSprintSchema.virtual('deploymentProgress').get(function() {
  const stages = this.deploymentPipeline.deploymentStages;
  if (stages.length === 0) return 0;
  const completedStages = stages.filter(stage => stage.status === 'completed').length;
  return Math.round((completedStages / stages.length) * 100);
});

// Virtual for approval status
releaseSprintSchema.virtual('approvalStatus').get(function() {
  const approvals = this.approvals;
  if (approvals.length === 0) return 'pending';
  const approvedCount = approvals.filter(approval => approval.approved).length;
  if (approvedCount === approvals.length) return 'approved';
  if (approvedCount > 0) return 'partial';
  return 'pending';
});

// Virtual for risk level color
releaseSprintSchema.virtual('riskColor').get(function() {
  const riskMap = {
    'low': 'green',
    'medium': 'yellow',
    'high': 'orange',
    'critical': 'red'
  };
  return riskMap[this.riskAssessment.riskLevel] || 'gray';
});

// Instance Methods

// Update readiness checklist item
releaseSprintSchema.methods.updateReadinessItem = function(itemName, status, userId, notes = '') {
  if (this.readinessChecklist[itemName]) {
    this.readinessChecklist[itemName].status = status;
    this.readinessChecklist[itemName].completedBy = status === 'completed' ? userId : null;
    this.readinessChecklist[itemName].completedAt = status === 'completed' ? new Date() : null;
    this.readinessChecklist[itemName].notes = notes;
    
    // Auto-update status based on readiness
    this.updateReleaseStatus();
  }
};

// Update deployment stage
releaseSprintSchema.methods.updateDeploymentStage = function(stageName, status, logs = []) {
  const stage = this.deploymentPipeline.deploymentStages.find(s => s.stage === stageName);
  if (stage) {
    stage.status = status;
    if (status === 'in-progress' && !stage.startedAt) {
      stage.startedAt = new Date();
    }
    if (status === 'completed' || status === 'failed') {
      stage.completedAt = new Date();
      if (stage.startedAt) {
        stage.duration = Math.round((stage.completedAt - stage.startedAt) / 1000);
      }
    }
    
    // Add logs
    logs.forEach(log => {
      stage.logs.push(log);
    });
  }
};

// Add integration test result
releaseSprintSchema.methods.updateTestSuite = function(suiteName, testResult) {
  let suite = this.integrationTesting.testSuites.find(s => s.suiteName === suiteName);
  if (!suite) {
    suite = {
      suiteName: suiteName,
      testType: testResult.testType || 'integration'
    };
    this.integrationTesting.testSuites.push(suite);
  }
  
  Object.assign(suite, testResult);
  suite.lastRun = new Date();
  
  // Update overall testing status
  this.updateOverallTestStatus();
};

// Update overall test status
releaseSprintSchema.methods.updateOverallTestStatus = function() {
  const suites = this.integrationTesting.testSuites;
  if (suites.length === 0) {
    this.integrationTesting.overallStatus = 'pending';
    return;
  }
  
  const totalTests = suites.reduce((sum, suite) => sum + suite.totalTests, 0);
  const passedTests = suites.reduce((sum, suite) => sum + suite.passedTests, 0);
  
  this.integrationTesting.passRate = totalTests > 0 ? Math.round((passedTests / totalTests) * 100) : 0;
  
  if (suites.every(suite => suite.status === 'passed')) {
    this.integrationTesting.overallStatus = 'passed';
  } else if (suites.some(suite => suite.status === 'failed')) {
    this.integrationTesting.overallStatus = 'failed';
  } else if (suites.some(suite => suite.status === 'running')) {
    this.integrationTesting.overallStatus = 'running';
  } else {
    this.integrationTesting.overallStatus = 'pending';
  }
};

// Add approval
releaseSprintSchema.methods.addApproval = function(userId, role, approved, comments = '') {
  const existingApproval = this.approvals.find(a => a.approver.toString() === userId.toString());
  if (existingApproval) {
    existingApproval.approved = approved;
    existingApproval.approvedAt = approved ? new Date() : null;
    existingApproval.comments = comments;
  } else {
    this.approvals.push({
      approver: userId,
      role: role,
      approved: approved,
      approvedAt: approved ? new Date() : null,
      comments: comments
    });
  }
};

// Update release status based on readiness and approvals
releaseSprintSchema.methods.updateReleaseStatus = function() {
  const readiness = this.readinessPercentage;
  const approvalStatus = this.approvalStatus;
  
  if (this.status === 'planning') {
    if (readiness >= 100) {
      this.status = 'preparation';
    }
  } else if (this.status === 'preparation') {
    if (this.integrationTesting.overallStatus === 'passed') {
      this.status = 'testing';
    }
  } else if (this.status === 'testing') {
    if (readiness >= 100 && approvalStatus === 'approved') {
      this.status = 'ready';
    }
  }
};

// Validate production readiness
releaseSprintSchema.methods.validateProductionReadiness = function() {
  const issues = [];
  
  // Check readiness checklist
  if (this.readinessPercentage < 100) {
    issues.push('Readiness checklist not complete');
  }
  
  // Check test coverage
  if (this.integrationTesting.passRate < this.integrationTesting.minimumPassRate) {
    issues.push(`Test pass rate (${this.integrationTesting.passRate}%) below minimum (${this.integrationTesting.minimumPassRate}%)`);
  }
  
  // Check critical issues
  const criticalIssues = this.productionValidation.criticalIssues.filter(issue => !issue.resolved && issue.severity === 'critical');
  if (criticalIssues.length > 0) {
    issues.push(`${criticalIssues.length} unresolved critical issues`);
  }
  
  // Check approvals
  if (this.approvalStatus !== 'approved') {
    issues.push('Missing required approvals');
  }
  
  return {
    ready: issues.length === 0,
    issues: issues
  };
};

// Add communication
releaseSprintSchema.methods.addCommunication = function(type, audience, message, userId) {
  this.communications.push({
    type: type,
    audience: audience,
    message: message,
    sentBy: userId
  });
};

// Static Methods

// Get releases by status
releaseSprintSchema.statics.getByStatus = function(projectId, status) {
  return this.find({ project: projectId, status: status })
    .populate('releaseManager', 'name email')
    .populate('baseSprint', 'name sprintNumber')
    .sort({ 'releaseSchedule.plannedReleaseDate': 1 });
};

// Get upcoming releases
releaseSprintSchema.statics.getUpcomingReleases = function(projectId, days = 30) {
  const futureDate = new Date();
  futureDate.setDate(futureDate.getDate() + days);
  
  return this.find({
    project: projectId,
    'releaseSchedule.plannedReleaseDate': {
      $gte: new Date(),
      $lte: futureDate
    },
    status: { $nin: ['deployed', 'cancelled', 'failed'] }
  })
  .populate('releaseManager', 'name email')
  .sort({ 'releaseSchedule.plannedReleaseDate': 1 });
};

module.exports = mongoose.model('ReleaseSprint', releaseSprintSchema);