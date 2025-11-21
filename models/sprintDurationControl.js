const mongoose = require('mongoose');

// Sprint Duration Control Schema
const sprintDurationControlSchema = new mongoose.Schema({
  project: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Project',
    required: true
    // index: true - Removed to avoid duplicate index warning (compound index defined below)
  },
  
  // SCRUM Sprint Duration Rules
  sprintConfiguration: {
    maxDurationWeeks: {
      type: Number,
      default: 4,
      min: 1,
      max: 4,
      required: true,
      validate: {
        validator: function(value) {
          return value <= 4; // SCRUM: Max 1 month (4 weeks)
        },
        message: 'Sprint duration cannot exceed 4 weeks per SCRUM guidelines'
      }
    },
    standardDurationWeeks: {
      type: Number,
      default: 2,
      min: 1,
      max: 4,
      required: true
    },
    fixedCadence: {
      type: Boolean,
      default: true,
      required: true
    },
    allowDurationChanges: {
      type: Boolean,
      default: false, // SCRUM: Fixed Sprint rhythm
      required: true
    }
  },

  // Sprint Rhythm & Cadence Management
  sprintRhythm: {
    startDayOfWeek: {
      type: Number,
      default: 1, // Monday = 1, Sunday = 7
      min: 1,
      max: 7,
      required: true
    },
    startTimeHour: {
      type: Number,
      default: 9, // 9 AM
      min: 0,
      max: 23,
      required: true
    },
    timezone: {
      type: String,
      default: 'UTC',
      required: true
    },
    consistentCadence: {
      type: Boolean,
      default: true,
      required: true
    }
  },

  // Sprint Extension Prevention
  extensionRules: {
    allowExtensions: {
      type: Boolean,
      default: false, // SCRUM: No Sprint extensions
      required: true
    },
    maxExtensionDays: {
      type: Number,
      default: 0,
      min: 0,
      max: 0,
      required: true
    },
    emergencyExtensionApproval: {
      type: Boolean,
      default: false,
      required: true
    },
    extensionApprovalRoles: [{
      type: String,
      enum: ['product-owner', 'scrum-master', 'team-lead']
    }]
  },

  // Historical Sprint Tracking
  sprintHistory: [{
    sprintId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Sprint',
      required: true
    },
    plannedDurationWeeks: {
      type: Number,
      required: true
    },
    actualDurationWeeks: {
      type: Number
    },
    startDate: {
      type: Date,
      required: true
    },
    plannedEndDate: {
      type: Date,
      required: true
    },
    actualEndDate: {
      type: Date
    },
    durationCompliance: {
      type: Boolean,
      default: true
    },
    extensionRequests: [{
      requestedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
      },
      requestDate: {
        type: Date,
        default: Date.now
      },
      reason: {
        type: String,
        required: true,
        maxlength: 500
      },
      daysRequested: {
        type: Number,
        required: true,
        min: 1
      },
      approved: {
        type: Boolean,
        default: false
      },
      approvedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      approvalDate: {
        type: Date
      },
      rejectionReason: {
        type: String,
        maxlength: 500
      }
    }],
    violations: [{
      violationType: {
        type: String,
        enum: ['duration-exceeded', 'rhythm-broken', 'unauthorized-extension', 'cadence-violation'],
        required: true
      },
      description: {
        type: String,
        required: true,
        maxlength: 500
      },
      detectedDate: {
        type: Date,
        default: Date.now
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
      resolutionDate: {
        type: Date
      },
      resolutionNotes: {
        type: String,
        maxlength: 500
      }
    }]
  }],

  // Compliance Metrics
  complianceMetrics: {
    totalSprints: {
      type: Number,
      default: 0
    },
    compliantSprints: {
      type: Number,
      default: 0
    },
    averageDurationWeeks: {
      type: Number,
      default: 0
    },
    cadenceConsistencyScore: {
      type: Number,
      default: 100,
      min: 0,
      max: 100
    },
    lastCadenceViolation: {
      type: Date
    },
    consecutiveCompliantSprints: {
      type: Number,
      default: 0
    },
    scrumComplianceScore: {
      type: Number,
      default: 100,
      min: 0,
      max: 100
    }
  },

  // Alerts and Notifications
  alertSettings: {
    cadenceViolationAlerts: {
      type: Boolean,
      default: true
    },
    durationExceededAlerts: {
      type: Boolean,
      default: true
    },
    extensionRequestAlerts: {
      type: Boolean,
      default: true
    },
    notificationRoles: [{
      type: String,
      enum: ['product-owner', 'scrum-master', 'team-lead', 'development-team'],
      default: ['scrum-master']
    }]
  },

  // Auto-correction Settings
  autoCorrection: {
    enableAutoScheduling: {
      type: Boolean,
      default: true
    },
    preventOverlappingSprints: {
      type: Boolean,
      default: true
    },
    enforceFixedDuration: {
      type: Boolean,
      default: true
    },
    autoRejectExtensions: {
      type: Boolean,
      default: true
    }
  }
}, {
  timestamps: true,
  collection: 'sprint_duration_controls'
});

// Indexes for performance
sprintDurationControlSchema.index({ project: 1 });
sprintDurationControlSchema.index({ 'sprintHistory.sprintId': 1 });
sprintDurationControlSchema.index({ createdAt: -1 });

// Virtual for compliance percentage
sprintDurationControlSchema.virtual('compliancePercentage').get(function() {
  if (this.complianceMetrics.totalSprints === 0) return 100;
  return Math.round((this.complianceMetrics.compliantSprints / this.complianceMetrics.totalSprints) * 100);
});

// Virtual for current cadence health
sprintDurationControlSchema.virtual('cadenceHealth').get(function() {
  const score = this.complianceMetrics.cadenceConsistencyScore;
  if (score >= 90) return 'excellent';
  if (score >= 75) return 'good';
  if (score >= 60) return 'fair';
  return 'poor';
});

// Virtual for SCRUM compliance status
sprintDurationControlSchema.virtual('scrumComplianceStatus').get(function() {
  const score = this.complianceMetrics.scrumComplianceScore;
  if (score >= 95) return 'fully-compliant';
  if (score >= 85) return 'mostly-compliant';
  if (score >= 70) return 'partially-compliant';
  return 'non-compliant';
});

// Instance Methods

// Validate Sprint Duration
sprintDurationControlSchema.methods.validateSprintDuration = function(durationWeeks) {
  const maxWeeks = this.sprintConfiguration.maxDurationWeeks;
  
  if (durationWeeks > maxWeeks) {
    return {
      valid: false,
      violation: 'duration-exceeded',
      message: `Sprint duration of ${durationWeeks} weeks exceeds SCRUM maximum of ${maxWeeks} weeks`,
      maxAllowed: maxWeeks
    };
  }

  if (!this.sprintConfiguration.allowDurationChanges && 
      durationWeeks !== this.sprintConfiguration.standardDurationWeeks) {
    return {
      valid: false,
      violation: 'duration-change-not-allowed',
      message: `Fixed cadence is enabled. Sprint duration must be ${this.sprintConfiguration.standardDurationWeeks} weeks`,
      requiredDuration: this.sprintConfiguration.standardDurationWeeks
    };
  }

  return {
    valid: true,
    message: 'Sprint duration is SCRUM compliant'
  };
};

// Check Cadence Compliance
sprintDurationControlSchema.methods.checkCadenceCompliance = function(startDate) {
  if (!this.sprintRhythm.consistentCadence) return { compliant: true };

  const expectedDay = this.sprintRhythm.startDayOfWeek;
  const actualDay = startDate.getDay() === 0 ? 7 : startDate.getDay(); // Convert Sunday from 0 to 7

  if (actualDay !== expectedDay) {
    return {
      compliant: false,
      violation: 'cadence-violation',
      message: `Sprint should start on ${this.getDayName(expectedDay)}, but starts on ${this.getDayName(actualDay)}`,
      expectedDay: expectedDay,
      actualDay: actualDay
    };
  }

  return {
    compliant: true,
    message: 'Sprint cadence is compliant'
  };
};

// Process Extension Request
sprintDurationControlSchema.methods.processExtensionRequest = function(sprintId, requestData) {
  if (!this.extensionRules.allowExtensions) {
    return {
      approved: false,
      reason: 'Sprint extensions are not allowed per SCRUM guidelines',
      autoRejected: true
    };
  }

  if (requestData.daysRequested > this.extensionRules.maxExtensionDays) {
    return {
      approved: false,
      reason: `Requested ${requestData.daysRequested} days exceeds maximum of ${this.extensionRules.maxExtensionDays} days`,
      autoRejected: true
    };
  }

  // Find sprint in history
  const sprintRecord = this.sprintHistory.find(h => h.sprintId.toString() === sprintId.toString());
  if (sprintRecord) {
    sprintRecord.extensionRequests.push({
      requestedBy: requestData.requestedBy,
      reason: requestData.reason,
      daysRequested: requestData.daysRequested,
      approved: false // Requires manual approval
    });
  }

  return {
    approved: false,
    reason: 'Extension request submitted for approval',
    requiresApproval: true
  };
};

// Update Compliance Metrics
sprintDurationControlSchema.methods.updateComplianceMetrics = function() {
  const totalSprints = this.sprintHistory.length;
  const compliantSprints = this.sprintHistory.filter(sprint => sprint.durationCompliance).length;
  
  this.complianceMetrics.totalSprints = totalSprints;
  this.complianceMetrics.compliantSprints = compliantSprints;
  
  if (totalSprints > 0) {
    // Calculate average duration
    const totalDuration = this.sprintHistory.reduce((sum, sprint) => 
      sum + (sprint.actualDurationWeeks || sprint.plannedDurationWeeks), 0);
    this.complianceMetrics.averageDurationWeeks = totalDuration / totalSprints;
    
    // Calculate cadence consistency
    const cadenceViolations = this.sprintHistory.reduce((sum, sprint) => 
      sum + sprint.violations.filter(v => v.violationType === 'cadence-violation').length, 0);
    this.complianceMetrics.cadenceConsistencyScore = Math.max(0, 100 - (cadenceViolations * 10));
    
    // Calculate SCRUM compliance score
    const totalViolations = this.sprintHistory.reduce((sum, sprint) => sum + sprint.violations.length, 0);
    this.complianceMetrics.scrumComplianceScore = Math.max(0, 100 - (totalViolations * 5));
    
    // Update consecutive compliant sprints
    let consecutive = 0;
    for (let i = this.sprintHistory.length - 1; i >= 0; i--) {
      if (this.sprintHistory[i].durationCompliance && this.sprintHistory[i].violations.length === 0) {
        consecutive++;
      } else {
        break;
      }
    }
    this.complianceMetrics.consecutiveCompliantSprints = consecutive;
  }
};

// Record Sprint Completion
sprintDurationControlSchema.methods.recordSprintCompletion = function(sprintId, actualEndDate) {
  const sprintRecord = this.sprintHistory.find(h => h.sprintId.toString() === sprintId.toString());
  
  if (sprintRecord) {
    sprintRecord.actualEndDate = actualEndDate;
    
    // Calculate actual duration
    const actualDurationMs = actualEndDate - sprintRecord.startDate;
    const actualDurationWeeks = actualDurationMs / (1000 * 60 * 60 * 24 * 7);
    sprintRecord.actualDurationWeeks = Math.round(actualDurationWeeks * 10) / 10;
    
    // Check duration compliance
    const plannedDuration = sprintRecord.plannedDurationWeeks;
    const tolerance = 0.1; // 10% tolerance for slight variations
    
    sprintRecord.durationCompliance = Math.abs(actualDurationWeeks - plannedDuration) <= tolerance;
    
    // Record violations if any
    if (!sprintRecord.durationCompliance) {
      sprintRecord.violations.push({
        violationType: 'duration-exceeded',
        description: `Sprint lasted ${actualDurationWeeks.toFixed(1)} weeks instead of planned ${plannedDuration} weeks`,
        severity: actualDurationWeeks > (plannedDuration * 1.2) ? 'high' : 'medium'
      });
    }
    
    // Update metrics
    this.updateComplianceMetrics();
  }
};

// Get Next Sprint Start Date
sprintDurationControlSchema.methods.getNextSprintStartDate = function(lastSprintEndDate) {
  if (!this.sprintRhythm.consistentCadence) {
    return new Date(lastSprintEndDate.getTime() + (24 * 60 * 60 * 1000)); // Next day
  }

  const nextDate = new Date(lastSprintEndDate);
  const targetDay = this.sprintRhythm.startDayOfWeek;
  const currentDay = nextDate.getDay() === 0 ? 7 : nextDate.getDay();
  
  // Calculate days to add to reach target day
  let daysToAdd = (targetDay - currentDay + 7) % 7;
  if (daysToAdd === 0) daysToAdd = 7; // If it's the same day, go to next week
  
  nextDate.setDate(nextDate.getDate() + daysToAdd);
  nextDate.setHours(this.sprintRhythm.startTimeHour, 0, 0, 0);
  
  return nextDate;
};

// Helper method to get day name
sprintDurationControlSchema.methods.getDayName = function(dayNumber) {
  const days = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  return days[dayNumber] || 'Unknown';
};

// Generate Sprint Schedule
sprintDurationControlSchema.methods.generateSprintSchedule = function(startDate, numberOfSprints) {
  const schedule = [];
  const durationWeeks = this.sprintConfiguration.standardDurationWeeks;
  const durationMs = durationWeeks * 7 * 24 * 60 * 60 * 1000;
  
  let currentStartDate = new Date(startDate);
  
  for (let i = 0; i < numberOfSprints; i++) {
    const endDate = new Date(currentStartDate.getTime() + durationMs - (24 * 60 * 60 * 1000)); // Subtract 1 day
    
    schedule.push({
      sprintNumber: i + 1,
      startDate: new Date(currentStartDate),
      endDate: new Date(endDate),
      durationWeeks: durationWeeks,
      cadenceCompliant: this.checkCadenceCompliance(currentStartDate).compliant
    });
    
    currentStartDate = this.getNextSprintStartDate(endDate);
  }
  
  return schedule;
};

// Static Methods

// Create Default Control Settings
sprintDurationControlSchema.statics.createDefaultSettings = function(projectId) {
  return new this({
    project: projectId,
    sprintConfiguration: {
      maxDurationWeeks: 4,
      standardDurationWeeks: 2,
      fixedCadence: true,
      allowDurationChanges: false
    },
    sprintRhythm: {
      startDayOfWeek: 1, // Monday
      startTimeHour: 9,
      timezone: 'UTC',
      consistentCadence: true
    },
    extensionRules: {
      allowExtensions: false,
      maxExtensionDays: 0,
      emergencyExtensionApproval: false
    },
    alertSettings: {
      cadenceViolationAlerts: true,
      durationExceededAlerts: true,
      extensionRequestAlerts: true,
      notificationRoles: ['scrum-master']
    },
    autoCorrection: {
      enableAutoScheduling: true,
      preventOverlappingSprints: true,
      enforceFixedDuration: true,
      autoRejectExtensions: true
    }
  });
};

module.exports = mongoose.model('SprintDurationControl', sprintDurationControlSchema);