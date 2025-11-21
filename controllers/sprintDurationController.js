const SprintDurationControl = require('../models/sprintDurationControl');
const Sprint = require('../models/sprint');
const Project = require('../models/project');
const User = require('../models/user');
const { validationResult } = require('express-validator');

// Get Sprint Duration Control Settings
const getDurationControlSettings = async (req, res) => {
  try {
    const { projectId } = req.params;
    
    // Verify project access
    const project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    // Check if user has access to project
    if (!project.team.includes(req.user.id) && project.owner.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Access denied to project' });
    }

    let durationControl = await SprintDurationControl.findOne({ project: projectId })
      .populate('project', 'name')
      .populate('sprintHistory.sprintId', 'name sprintNumber status');

    // Create default settings if none exist
    if (!durationControl) {
      durationControl = SprintDurationControl.createDefaultSettings(projectId);
      await durationControl.save();
      await durationControl.populate('project', 'name');
    }

    res.json({
      success: true,
      durationControl: durationControl,
      compliancePercentage: durationControl.compliancePercentage,
      cadenceHealth: durationControl.cadenceHealth,
      scrumComplianceStatus: durationControl.scrumComplianceStatus
    });

  } catch (error) {
    console.error('Error fetching duration control settings:', error);
    res.status(500).json({ 
      message: 'Failed to fetch duration control settings',
      error: error.message 
    });
  }
};

// Update Duration Control Settings
const updateDurationControlSettings = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { projectId } = req.params;
    const updates = req.body;

    // Verify project access and role
    const project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    // Only Product Owner and Scrum Master can update settings
    const userRole = req.user.role;
    if (!['product-owner', 'scrum-master'].includes(userRole) && project.owner.toString() !== req.user.id) {
      return res.status(403).json({ 
        message: 'Only Product Owner or Scrum Master can update duration control settings' 
      });
    }

    // Validate SCRUM compliance
    if (updates.sprintConfiguration?.maxDurationWeeks > 4) {
      return res.status(400).json({
        message: 'Maximum Sprint duration cannot exceed 4 weeks per SCRUM guidelines',
        scrumViolation: true
      });
    }

    let durationControl = await SprintDurationControl.findOne({ project: projectId });
    
    if (!durationControl) {
      durationControl = SprintDurationControl.createDefaultSettings(projectId);
    }

    // Update settings
    if (updates.sprintConfiguration) {
      Object.assign(durationControl.sprintConfiguration, updates.sprintConfiguration);
    }
    if (updates.sprintRhythm) {
      Object.assign(durationControl.sprintRhythm, updates.sprintRhythm);
    }
    if (updates.extensionRules) {
      Object.assign(durationControl.extensionRules, updates.extensionRules);
    }
    if (updates.alertSettings) {
      Object.assign(durationControl.alertSettings, updates.alertSettings);
    }
    if (updates.autoCorrection) {
      Object.assign(durationControl.autoCorrection, updates.autoCorrection);
    }

    await durationControl.save();

    res.json({
      success: true,
      message: 'Duration control settings updated successfully',
      durationControl: durationControl,
      scrumCompliance: {
        maxDurationCompliant: durationControl.sprintConfiguration.maxDurationWeeks <= 4,
        fixedCadenceEnabled: durationControl.sprintConfiguration.fixedCadence,
        extensionsDisabled: !durationControl.extensionRules.allowExtensions
      }
    });

  } catch (error) {
    console.error('Error updating duration control settings:', error);
    res.status(500).json({ 
      message: 'Failed to update duration control settings',
      error: error.message 
    });
  }
};

// Validate Sprint Duration
const validateSprintDuration = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { durationWeeks, startDate } = req.body;

    const durationControl = await SprintDurationControl.findOne({ project: projectId });
    if (!durationControl) {
      return res.status(404).json({ message: 'Duration control settings not found' });
    }

    // Validate duration
    const durationValidation = durationControl.validateSprintDuration(durationWeeks);
    
    // Validate cadence if start date provided
    let cadenceValidation = { compliant: true };
    if (startDate) {
      cadenceValidation = durationControl.checkCadenceCompliance(new Date(startDate));
    }

    const isValid = durationValidation.valid && cadenceValidation.compliant;

    res.json({
      success: true,
      valid: isValid,
      durationValidation: durationValidation,
      cadenceValidation: cadenceValidation,
      scrumCompliant: isValid,
      recommendations: isValid ? [] : [
        {
          type: 'duration',
          message: durationValidation.valid ? null : durationValidation.message,
          action: durationValidation.valid ? null : `Use ${durationControl.sprintConfiguration.standardDurationWeeks} weeks`
        },
        {
          type: 'cadence',
          message: cadenceValidation.compliant ? null : cadenceValidation.message,
          action: cadenceValidation.compliant ? null : `Schedule Sprint to start on ${durationControl.getDayName(durationControl.sprintRhythm.startDayOfWeek)}`
        }
      ].filter(r => r.message)
    });

  } catch (error) {
    console.error('Error validating Sprint duration:', error);
    res.status(500).json({ 
      message: 'Failed to validate Sprint duration',
      error: error.message 
    });
  }
};

// Request Sprint Extension
const requestSprintExtension = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { projectId, sprintId } = req.params;
    const { reason, daysRequested } = req.body;

    const durationControl = await SprintDurationControl.findOne({ project: projectId });
    if (!durationControl) {
      return res.status(404).json({ message: 'Duration control settings not found' });
    }

    // Verify Sprint exists and is active
    const sprint = await Sprint.findById(sprintId);
    if (!sprint) {
      return res.status(404).json({ message: 'Sprint not found' });
    }

    if (sprint.status !== 'active') {
      return res.status(400).json({ 
        message: 'Can only request extensions for active Sprints',
        currentStatus: sprint.status 
      });
    }

    // Process extension request
    const extensionResult = durationControl.processExtensionRequest(sprintId, {
      requestedBy: req.user.id,
      reason: reason,
      daysRequested: daysRequested
    });

    await durationControl.save();

    // If auto-rejected, record violation
    if (extensionResult.autoRejected) {
      const sprintRecord = durationControl.sprintHistory.find(h => h.sprintId.toString() === sprintId);
      if (sprintRecord) {
        sprintRecord.violations.push({
          violationType: 'unauthorized-extension',
          description: `Extension request auto-rejected: ${extensionResult.reason}`,
          severity: 'medium'
        });
        await durationControl.save();
      }
    }

    res.json({
      success: true,
      extensionRequest: extensionResult,
      message: extensionResult.autoRejected 
        ? 'Extension request automatically rejected per SCRUM guidelines'
        : 'Extension request submitted for approval',
      scrumCompliant: extensionResult.autoRejected, // Auto-rejection is SCRUM compliant
      nextSteps: extensionResult.requiresApproval 
        ? 'Extension requires approval from authorized roles'
        : 'Consider Sprint termination and planning new Sprint instead'
    });

  } catch (error) {
    console.error('Error requesting Sprint extension:', error);
    res.status(500).json({ 
      message: 'Failed to process extension request',
      error: error.message 
    });
  }
};

// Generate Sprint Schedule
const generateSprintSchedule = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { startDate, numberOfSprints = 6 } = req.body;

    const durationControl = await SprintDurationControl.findOne({ project: projectId });
    if (!durationControl) {
      return res.status(404).json({ message: 'Duration control settings not found' });
    }

    const schedule = durationControl.generateSprintSchedule(new Date(startDate), numberOfSprints);

    // Calculate schedule health metrics
    const cadenceCompliantSprints = schedule.filter(s => s.cadenceCompliant).length;
    const cadenceComplianceRate = (cadenceCompliantSprints / numberOfSprints) * 100;

    res.json({
      success: true,
      schedule: schedule,
      scheduleMetrics: {
        totalSprints: numberOfSprints,
        cadenceCompliantSprints: cadenceCompliantSprints,
        cadenceComplianceRate: cadenceComplianceRate,
        standardDuration: durationControl.sprintConfiguration.standardDurationWeeks,
        fixedCadence: durationControl.sprintRhythm.consistentCadence,
        scrumCompliant: cadenceComplianceRate === 100
      },
      scrumGuidelines: {
        maxDuration: '4 weeks maximum per Sprint',
        fixedRhythm: 'Consistent Sprint cadence recommended',
        noExtensions: 'Sprint extensions should be avoided'
      }
    });

  } catch (error) {
    console.error('Error generating Sprint schedule:', error);
    res.status(500).json({ 
      message: 'Failed to generate Sprint schedule',
      error: error.message 
    });
  }
};

// Get Sprint Duration Metrics
const getSprintDurationMetrics = async (req, res) => {
  try {
    const { projectId } = req.params;

    const durationControl = await SprintDurationControl.findOne({ project: projectId })
      .populate('sprintHistory.sprintId', 'name sprintNumber status startDate endDate');

    if (!durationControl) {
      return res.status(404).json({ message: 'Duration control settings not found' });
    }

    // Update metrics before returning
    durationControl.updateComplianceMetrics();
    await durationControl.save();

    const metrics = durationControl.complianceMetrics;
    const recentSprints = durationControl.sprintHistory
      .slice(-10) // Last 10 sprints
      .map(sprint => ({
        sprintId: sprint.sprintId._id,
        sprintName: sprint.sprintId.name,
        sprintNumber: sprint.sprintId.sprintNumber,
        plannedDuration: sprint.plannedDurationWeeks,
        actualDuration: sprint.actualDurationWeeks,
        compliant: sprint.durationCompliance,
        violations: sprint.violations.length,
        extensionRequests: sprint.extensionRequests.length
      }));

    // Calculate trends
    const last5Sprints = durationControl.sprintHistory.slice(-5);
    const trend = last5Sprints.length >= 2 ? {
      improving: last5Sprints.slice(-3).every(s => s.durationCompliance),
      stable: last5Sprints.filter(s => s.durationCompliance).length >= 4,
      declining: last5Sprints.slice(-3).some(s => !s.durationCompliance)
    } : null;

    res.json({
      success: true,
      metrics: {
        ...metrics,
        compliancePercentage: durationControl.compliancePercentage,
        cadenceHealth: durationControl.cadenceHealth,
        scrumComplianceStatus: durationControl.scrumComplianceStatus
      },
      recentSprints: recentSprints,
      trends: trend,
      recommendations: generateMetricsRecommendations(durationControl),
      scrumBenchmarks: {
        targetCompliance: 100,
        maxDurationWeeks: 4,
        idealCadenceScore: 100,
        minimumConsecutiveCompliant: 3
      }
    });

  } catch (error) {
    console.error('Error fetching Sprint duration metrics:', error);
    res.status(500).json({ 
      message: 'Failed to fetch Sprint duration metrics',
      error: error.message 
    });
  }
};

// Record Sprint Start
const recordSprintStart = async (req, res) => {
  try {
    const { projectId, sprintId } = req.params;
    const { startDate, plannedDurationWeeks } = req.body;

    const durationControl = await SprintDurationControl.findOne({ project: projectId });
    if (!durationControl) {
      return res.status(404).json({ message: 'Duration control settings not found' });
    }

    // Validate Sprint duration
    const durationValidation = durationControl.validateSprintDuration(plannedDurationWeeks);
    if (!durationValidation.valid) {
      return res.status(400).json({
        message: 'Invalid Sprint duration',
        validation: durationValidation,
        scrumViolation: true
      });
    }

    // Calculate planned end date
    const startDateObj = new Date(startDate);
    const plannedEndDate = new Date(startDateObj.getTime() + (plannedDurationWeeks * 7 * 24 * 60 * 60 * 1000) - (24 * 60 * 60 * 1000));

    // Check cadence compliance
    const cadenceValidation = durationControl.checkCadenceCompliance(startDateObj);

    // Record Sprint in history
    const sprintRecord = {
      sprintId: sprintId,
      plannedDurationWeeks: plannedDurationWeeks,
      startDate: startDateObj,
      plannedEndDate: plannedEndDate,
      durationCompliance: true, // Will be updated on completion
      extensionRequests: [],
      violations: []
    };

    // Add cadence violation if any
    if (!cadenceValidation.compliant) {
      sprintRecord.violations.push({
        violationType: 'cadence-violation',
        description: cadenceValidation.message,
        severity: 'medium'
      });
    }

    durationControl.sprintHistory.push(sprintRecord);
    durationControl.updateComplianceMetrics();
    await durationControl.save();

    res.json({
      success: true,
      message: 'Sprint start recorded successfully',
      sprintRecord: sprintRecord,
      validation: {
        durationValid: durationValidation.valid,
        cadenceCompliant: cadenceValidation.compliant
      },
      scrumCompliant: durationValidation.valid && cadenceValidation.compliant
    });

  } catch (error) {
    console.error('Error recording Sprint start:', error);
    res.status(500).json({ 
      message: 'Failed to record Sprint start',
      error: error.message 
    });
  }
};

// Record Sprint Completion
const recordSprintCompletion = async (req, res) => {
  try {
    const { projectId, sprintId } = req.params;
    const { actualEndDate } = req.body;

    const durationControl = await SprintDurationControl.findOne({ project: projectId });
    if (!durationControl) {
      return res.status(404).json({ message: 'Duration control settings not found' });
    }

    // Record completion
    durationControl.recordSprintCompletion(sprintId, new Date(actualEndDate));
    await durationControl.save();

    const sprintRecord = durationControl.sprintHistory.find(h => h.sprintId.toString() === sprintId);

    res.json({
      success: true,
      message: 'Sprint completion recorded successfully',
      sprintRecord: {
        plannedDuration: sprintRecord.plannedDurationWeeks,
        actualDuration: sprintRecord.actualDurationWeeks,
        durationCompliance: sprintRecord.durationCompliance,
        violations: sprintRecord.violations.length
      },
      updatedMetrics: {
        compliancePercentage: durationControl.compliancePercentage,
        consecutiveCompliantSprints: durationControl.complianceMetrics.consecutiveCompliantSprints,
        scrumComplianceStatus: durationControl.scrumComplianceStatus
      }
    });

  } catch (error) {
    console.error('Error recording Sprint completion:', error);
    res.status(500).json({ 
      message: 'Failed to record Sprint completion',
      error: error.message 
    });
  }
};

// Helper function to generate recommendations
function generateMetricsRecommendations(durationControl) {
  const recommendations = [];
  const metrics = durationControl.complianceMetrics;

  if (metrics.scrumComplianceScore < 90) {
    recommendations.push({
      type: 'compliance',
      priority: 'high',
      message: 'SCRUM compliance score is below 90%',
      action: 'Review and address Sprint duration violations to improve compliance'
    });
  }

  if (metrics.cadenceConsistencyScore < 80) {
    recommendations.push({
      type: 'cadence',
      priority: 'medium',
      message: 'Sprint cadence consistency is below 80%',
      action: 'Establish fixed Sprint start days and maintain consistent rhythm'
    });
  }

  if (metrics.consecutiveCompliantSprints < 3) {
    recommendations.push({
      type: 'stability',
      priority: 'medium',
      message: 'Less than 3 consecutive compliant Sprints',
      action: 'Focus on maintaining Sprint duration discipline and fixed timeboxes'
    });
  }

  if (metrics.averageDurationWeeks > durationControl.sprintConfiguration.maxDurationWeeks) {
    recommendations.push({
      type: 'duration',
      priority: 'high',
      message: 'Average Sprint duration exceeds SCRUM maximum',
      action: 'Reduce Sprint duration to maximum 4 weeks per SCRUM guidelines'
    });
  }

  if (durationControl.extensionRules.allowExtensions) {
    recommendations.push({
      type: 'scrum-adherence',
      priority: 'high',
      message: 'Sprint extensions are currently allowed',
      action: 'Disable Sprint extensions to maintain SCRUM discipline and fixed timeboxes'
    });
  }

  return recommendations;
}

module.exports = {
  getDurationControlSettings,
  updateDurationControlSettings,
  validateSprintDuration,
  requestSprintExtension,
  generateSprintSchedule,
  getSprintDurationMetrics,
  recordSprintStart,
  recordSprintCompletion
};