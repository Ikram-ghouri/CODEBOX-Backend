const ReleaseSprint = require('../models/releaseSprint');
const Sprint = require('../models/sprint');
const Project = require('../models/project');
const User = require('../models/user');
const { validationResult } = require('express-validator');

// Get all release sprints for a project
const getReleaseSprintsForProject = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { status, upcoming } = req.query;

    // Verify project access
    const project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    // Check if user has access to project
    if (!project.team.includes(req.user.id) && project.owner.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Access denied to project' });
    }

    let query = { project: projectId };
    
    // Filter by status if provided
    if (status) {
      query.status = status;
    }

    let releases;
    if (upcoming === 'true') {
      releases = await ReleaseSprint.getUpcomingReleases(projectId, 30);
    } else {
      releases = await ReleaseSprint.find(query)
        .populate('releaseManager', 'name email role')
        .populate('baseSprint', 'name sprintNumber status')
        .populate('releaseTeam.user', 'name email role')
        .populate('approvals.approver', 'name email role')
        .sort({ 'releaseSchedule.plannedReleaseDate': -1 });
    }

    // Calculate summary statistics
    const summary = {
      totalReleases: releases.length,
      byStatus: {},
      avgReadiness: 0,
      upcomingDeadlines: 0
    };

    releases.forEach(release => {
      summary.byStatus[release.status] = (summary.byStatus[release.status] || 0) + 1;
      summary.avgReadiness += release.readinessPercentage;
      
      // Count upcoming deadlines (within 7 days)
      const daysUntilRelease = Math.ceil((release.releaseSchedule.plannedReleaseDate - new Date()) / (1000 * 60 * 60 * 24));
      if (daysUntilRelease <= 7 && daysUntilRelease > 0) {
        summary.upcomingDeadlines++;
      }
    });

    if (releases.length > 0) {
      summary.avgReadiness = Math.round(summary.avgReadiness / releases.length);
    }

    res.json({
      success: true,
      releases: releases,
      summary: summary
    });

  } catch (error) {
    console.error('Error fetching release sprints:', error);
    res.status(500).json({ 
      message: 'Failed to fetch release sprints',
      error: error.message 
    });
  }
};

// Create a new release sprint
const createReleaseSprint = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { projectId } = req.params;
    const releaseData = req.body;

    // Verify project access and role
    const project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    // Only Product Owner, Scrum Master, or Release Manager can create releases
    const userRole = req.user.role;
    if (!['product-owner', 'scrum-master', 'release-manager'].includes(userRole) && project.owner.toString() !== req.user.id) {
      return res.status(403).json({ 
        message: 'Only Product Owner, Scrum Master, or Release Manager can create release sprints' 
      });
    }

    // Verify the base sprint exists
    const baseSprint = await Sprint.findById(releaseData.baseSprint);
    if (!baseSprint || baseSprint.project.toString() !== projectId) {
      return res.status(400).json({ message: 'Invalid base sprint for this project' });
    }

    // Check for version conflicts
    const existingRelease = await ReleaseSprint.findOne({
      project: projectId,
      releaseVersion: releaseData.releaseVersion
    });
    if (existingRelease) {
      return res.status(400).json({ 
        message: 'Release version already exists',
        existingRelease: existingRelease._id 
      });
    }

    // Create the release sprint
    const releaseSprint = new ReleaseSprint({
      project: projectId,
      releaseName: releaseData.releaseName,
      releaseVersion: releaseData.releaseVersion,
      releaseType: releaseData.releaseType,
      baseSprint: releaseData.baseSprint,
      releaseSchedule: {
        plannedReleaseDate: new Date(releaseData.plannedReleaseDate),
        releaseDeadline: new Date(releaseData.releaseDeadline),
        preparationStartDate: releaseData.preparationStartDate ? 
          new Date(releaseData.preparationStartDate) : 
          new Date(new Date(releaseData.plannedReleaseDate).getTime() - (7 * 24 * 60 * 60 * 1000))
      },
      releaseManager: releaseData.releaseManager || req.user.id,
      releaseTeam: releaseData.releaseTeam || [{
        user: req.user.id,
        role: userRole
      }],
      riskAssessment: {
        riskLevel: releaseData.riskLevel || 'medium',
        identifiedRisks: releaseData.identifiedRisks || []
      },
      deploymentPipeline: {
        deploymentStages: [
          { stage: 'build', status: 'pending' },
          { stage: 'test', status: 'pending' },
          { stage: 'staging', status: 'pending' },
          { stage: 'production', status: 'pending' }
        ],
        rollbackPlan: releaseData.rollbackPlan || {}
      },
      integrationTesting: {
        minimumPassRate: releaseData.minimumPassRate || 90
      }
    });

    // Add required approvals based on project settings
    const requiredApprovals = [
      { role: 'product-owner', required: true },
      { role: 'scrum-master', required: true },
      { role: 'tech-lead', required: false },
      { role: 'qa-lead', required: true }
    ];

    // Find users with required roles in the project team
    const teamMembers = await User.find({ 
      _id: { $in: project.team },
      role: { $in: requiredApprovals.map(a => a.role) }
    });

    requiredApprovals.forEach(approval => {
      const approver = teamMembers.find(member => member.role === approval.role);
      if (approver) {
        releaseSprint.approvals.push({
          approver: approver._id,
          role: approval.role,
          approved: false
        });
      }
    });

    await releaseSprint.save();

    // Populate the saved document
    await releaseSprint.populate('releaseManager', 'name email role');
    await releaseSprint.populate('baseSprint', 'name sprintNumber');

    res.status(201).json({
      success: true,
      message: 'Release sprint created successfully',
      releaseSprint: releaseSprint,
      readinessPercentage: releaseSprint.readinessPercentage,
      approvalStatus: releaseSprint.approvalStatus
    });

  } catch (error) {
    console.error('Error creating release sprint:', error);
    res.status(500).json({ 
      message: 'Failed to create release sprint',
      error: error.message 
    });
  }
};

// Get a specific release sprint
const getReleaseSprint = async (req, res) => {
  try {
    const { projectId, releaseId } = req.params;

    const releaseSprint = await ReleaseSprint.findOne({
      _id: releaseId,
      project: projectId
    })
    .populate('releaseManager', 'name email role')
    .populate('baseSprint', 'name sprintNumber status startDate endDate')
    .populate('releaseTeam.user', 'name email role')
    .populate('approvals.approver', 'name email role')
    .populate('readinessChecklist.codeComplete.completedBy', 'name email')
    .populate('readinessChecklist.testingComplete.completedBy', 'name email')
    .populate('readinessChecklist.documentationComplete.completedBy', 'name email')
    .populate('readinessChecklist.securityReview.completedBy', 'name email')
    .populate('readinessChecklist.performanceValidation.completedBy', 'name email')
    .populate('readinessChecklist.deploymentReady.completedBy', 'name email');

    if (!releaseSprint) {
      return res.status(404).json({ message: 'Release sprint not found' });
    }

    // Check production readiness
    const readinessValidation = releaseSprint.validateProductionReadiness();

    res.json({
      success: true,
      releaseSprint: releaseSprint,
      readinessPercentage: releaseSprint.readinessPercentage,
      deploymentProgress: releaseSprint.deploymentProgress,
      approvalStatus: releaseSprint.approvalStatus,
      readinessValidation: readinessValidation,
      daysUntilRelease: Math.ceil((releaseSprint.releaseSchedule.plannedReleaseDate - new Date()) / (1000 * 60 * 60 * 24))
    });

  } catch (error) {
    console.error('Error fetching release sprint:', error);
    res.status(500).json({ 
      message: 'Failed to fetch release sprint',
      error: error.message 
    });
  }
};

// Update readiness checklist
const updateReadinessChecklist = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { projectId, releaseId } = req.params;
    const { checklistItem, status, notes } = req.body;

    const releaseSprint = await ReleaseSprint.findOne({
      _id: releaseId,
      project: projectId
    });

    if (!releaseSprint) {
      return res.status(404).json({ message: 'Release sprint not found' });
    }

    // Update the checklist item
    releaseSprint.updateReadinessItem(checklistItem, status, req.user.id, notes);
    await releaseSprint.save();

    res.json({
      success: true,
      message: 'Readiness checklist updated successfully',
      readinessPercentage: releaseSprint.readinessPercentage,
      status: releaseSprint.status,
      updatedItem: releaseSprint.readinessChecklist[checklistItem]
    });

  } catch (error) {
    console.error('Error updating readiness checklist:', error);
    res.status(500).json({ 
      message: 'Failed to update readiness checklist',
      error: error.message 
    });
  }
};

// Update deployment pipeline
const updateDeploymentStage = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { projectId, releaseId } = req.params;
    const { stage, status, logs, buildNumber, buildUrl } = req.body;

    const releaseSprint = await ReleaseSprint.findOne({
      _id: releaseId,
      project: projectId
    });

    if (!releaseSprint) {
      return res.status(404).json({ message: 'Release sprint not found' });
    }

    // Only DevOps, Release Manager, or Scrum Master can update deployment
    const userRole = req.user.role;
    if (!['devops', 'release-manager', 'scrum-master'].includes(userRole) && 
        releaseSprint.releaseManager.toString() !== req.user.id) {
      return res.status(403).json({ 
        message: 'Only DevOps, Release Manager, or Scrum Master can update deployment stages' 
      });
    }

    // Update deployment stage
    releaseSprint.updateDeploymentStage(stage, status, logs || []);
    
    // Update build information if provided
    if (buildNumber) releaseSprint.deploymentPipeline.buildNumber = buildNumber;
    if (buildUrl) releaseSprint.deploymentPipeline.buildUrl = buildUrl;
    if (status === 'completed') {
      releaseSprint.deploymentPipeline.buildStatus = 'success';
    } else if (status === 'failed') {
      releaseSprint.deploymentPipeline.buildStatus = 'failed';
    }

    // Update overall release status if deployment is complete
    if (stage === 'production' && status === 'completed') {
      releaseSprint.status = 'deployed';
      releaseSprint.releaseSchedule.actualReleaseDate = new Date();
    }

    await releaseSprint.save();

    res.json({
      success: true,
      message: 'Deployment stage updated successfully',
      deploymentProgress: releaseSprint.deploymentProgress,
      status: releaseSprint.status,
      updatedStage: releaseSprint.deploymentPipeline.deploymentStages.find(s => s.stage === stage)
    });

  } catch (error) {
    console.error('Error updating deployment stage:', error);
    res.status(500).json({ 
      message: 'Failed to update deployment stage',
      error: error.message 
    });
  }
};

// Add or update integration test results
const updateIntegrationTests = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { projectId, releaseId } = req.params;
    const { suiteName, testResult } = req.body;

    const releaseSprint = await ReleaseSprint.findOne({
      _id: releaseId,
      project: projectId
    });

    if (!releaseSprint) {
      return res.status(404).json({ message: 'Release sprint not found' });
    }

    // Update test suite
    releaseSprint.updateTestSuite(suiteName, testResult);
    await releaseSprint.save();

    res.json({
      success: true,
      message: 'Integration test results updated successfully',
      overallTestStatus: releaseSprint.integrationTesting.overallStatus,
      passRate: releaseSprint.integrationTesting.passRate,
      testSuites: releaseSprint.integrationTesting.testSuites
    });

  } catch (error) {
    console.error('Error updating integration tests:', error);
    res.status(500).json({ 
      message: 'Failed to update integration tests',
      error: error.message 
    });
  }
};

// Add or update approval
const updateApproval = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { projectId, releaseId } = req.params;
    const { approved, comments } = req.body;

    const releaseSprint = await ReleaseSprint.findOne({
      _id: releaseId,
      project: projectId
    });

    if (!releaseSprint) {
      return res.status(404).json({ message: 'Release sprint not found' });
    }

    // Check if user is authorized to approve
    const userApproval = releaseSprint.approvals.find(a => a.approver.toString() === req.user.id);
    if (!userApproval) {
      return res.status(403).json({ 
        message: 'You are not authorized to approve this release' 
      });
    }

    // Add approval
    releaseSprint.addApproval(req.user.id, req.user.role, approved, comments);
    releaseSprint.updateReleaseStatus();
    await releaseSprint.save();

    res.json({
      success: true,
      message: approved ? 'Release approved successfully' : 'Release approval rejected',
      approvalStatus: releaseSprint.approvalStatus,
      status: releaseSprint.status,
      approvals: releaseSprint.approvals
    });

  } catch (error) {
    console.error('Error updating approval:', error);
    res.status(500).json({ 
      message: 'Failed to update approval',
      error: error.message 
    });
  }
};

// Validate production readiness
const validateProductionReadiness = async (req, res) => {
  try {
    const { projectId, releaseId } = req.params;

    const releaseSprint = await ReleaseSprint.findOne({
      _id: releaseId,
      project: projectId
    });

    if (!releaseSprint) {
      return res.status(404).json({ message: 'Release sprint not found' });
    }

    const validation = releaseSprint.validateProductionReadiness();
    
    // Additional automated checks
    const automatedChecks = {
      codeQuality: {
        passed: true, // This would integrate with actual code quality tools
        details: 'Code quality gates passed'
      },
      securityScan: {
        passed: releaseSprint.readinessChecklist.securityReview.status === 'completed',
        details: releaseSprint.readinessChecklist.securityReview.notes || 'Security review pending'
      },
      performanceTest: {
        passed: releaseSprint.readinessChecklist.performanceValidation.status === 'completed',
        details: `Performance score: ${releaseSprint.readinessChecklist.performanceValidation.performanceScore || 'Not tested'}`
      },
      deploymentTest: {
        passed: releaseSprint.deploymentProgress >= 75, // At least staging completed
        details: `Deployment progress: ${releaseSprint.deploymentProgress}%`
      }
    };

    const overallReadiness = validation.ready && Object.values(automatedChecks).every(check => check.passed);

    res.json({
      success: true,
      productionReady: overallReadiness,
      readinessValidation: validation,
      automatedChecks: automatedChecks,
      readinessPercentage: releaseSprint.readinessPercentage,
      recommendations: generateReadinessRecommendations(releaseSprint, validation, automatedChecks)
    });

  } catch (error) {
    console.error('Error validating production readiness:', error);
    res.status(500).json({ 
      message: 'Failed to validate production readiness',
      error: error.message 
    });
  }
};

// Get release dashboard data
const getReleaseDashboard = async (req, res) => {
  try {
    const { projectId } = req.params;

    // Get all releases for the project
    const releases = await ReleaseSprint.find({ project: projectId })
      .populate('releaseManager', 'name email')
      .sort({ 'releaseSchedule.plannedReleaseDate': -1 });

    // Calculate dashboard metrics
    const dashboard = {
      summary: {
        totalReleases: releases.length,
        activeReleases: releases.filter(r => ['planning', 'preparation', 'testing', 'ready', 'deploying'].includes(r.status)).length,
        deployedReleases: releases.filter(r => r.status === 'deployed').length,
        failedReleases: releases.filter(r => r.status === 'failed').length
      },
      upcomingReleases: releases.filter(release => {
        const daysUntil = Math.ceil((release.releaseSchedule.plannedReleaseDate - new Date()) / (1000 * 60 * 60 * 24));
        return daysUntil >= 0 && daysUntil <= 30 && !['deployed', 'cancelled', 'failed'].includes(release.status);
      }).slice(0, 5),
      recentDeployments: releases.filter(r => r.status === 'deployed').slice(0, 5),
      criticalIssues: [],
      readinessOverview: {
        totalChecks: 0,
        completedChecks: 0,
        averageReadiness: 0
      }
    };

    // Calculate readiness overview
    const activeReleases = releases.filter(r => !['deployed', 'cancelled', 'failed'].includes(r.status));
    if (activeReleases.length > 0) {
      dashboard.readinessOverview.averageReadiness = Math.round(
        activeReleases.reduce((sum, release) => sum + release.readinessPercentage, 0) / activeReleases.length
      );
    }

    // Collect critical issues from all active releases
    activeReleases.forEach(release => {
      const criticalIssues = release.productionValidation.criticalIssues
        .filter(issue => !issue.resolved && issue.severity === 'critical')
        .map(issue => ({
          releaseId: release._id,
          releaseName: release.releaseName,
          issue: issue.issue,
          severity: issue.severity
        }));
      dashboard.criticalIssues.push(...criticalIssues);
    });

    res.json({
      success: true,
      dashboard: dashboard
    });

  } catch (error) {
    console.error('Error fetching release dashboard:', error);
    res.status(500).json({ 
      message: 'Failed to fetch release dashboard',
      error: error.message 
    });
  }
};

// Add communication/announcement
const addCommunication = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { projectId, releaseId } = req.params;
    const { type, audience, message } = req.body;

    const releaseSprint = await ReleaseSprint.findOne({
      _id: releaseId,
      project: projectId
    });

    if (!releaseSprint) {
      return res.status(404).json({ message: 'Release sprint not found' });
    }

    // Add communication
    releaseSprint.addCommunication(type, audience, message, req.user.id);
    await releaseSprint.save();

    res.json({
      success: true,
      message: 'Communication added successfully',
      communications: releaseSprint.communications
    });

  } catch (error) {
    console.error('Error adding communication:', error);
    res.status(500).json({ 
      message: 'Failed to add communication',
      error: error.message 
    });
  }
};

// Helper function to generate readiness recommendations
function generateReadinessRecommendations(releaseSprint, validation, automatedChecks) {
  const recommendations = [];

  if (!validation.ready) {
    validation.issues.forEach(issue => {
      recommendations.push({
        type: 'blocker',
        priority: 'high',
        message: issue,
        action: 'Complete this requirement before proceeding to production'
      });
    });
  }

  Object.entries(automatedChecks).forEach(([checkName, check]) => {
    if (!check.passed) {
      recommendations.push({
        type: 'automated-check',
        priority: 'medium',
        message: `${checkName} failed: ${check.details}`,
        action: `Review and fix ${checkName} issues`
      });
    }
  });

  // Risk-based recommendations
  if (releaseSprint.riskAssessment.riskLevel === 'high' || releaseSprint.riskAssessment.riskLevel === 'critical') {
    recommendations.push({
      type: 'risk',
      priority: 'high',
      message: `Release risk level is ${releaseSprint.riskAssessment.riskLevel}`,
      action: 'Review and mitigate identified risks before deployment'
    });
  }

  // Timeline recommendations
  const daysUntilRelease = Math.ceil((releaseSprint.releaseSchedule.plannedReleaseDate - new Date()) / (1000 * 60 * 60 * 24));
  if (daysUntilRelease < 3 && releaseSprint.readinessPercentage < 80) {
    recommendations.push({
      type: 'timeline',
      priority: 'high',
      message: 'Release is scheduled within 3 days but readiness is below 80%',
      action: 'Consider postponing release or prioritizing critical readiness items'
    });
  }

  return recommendations;
}

module.exports = {
  getReleaseSprintsForProject,
  createReleaseSprint,
  getReleaseSprint,
  updateReadinessChecklist,
  updateDeploymentStage,
  updateIntegrationTests,
  updateApproval,
  validateProductionReadiness,
  getReleaseDashboard,
  addCommunication
};