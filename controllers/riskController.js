const Risk = require('../models/risk');
const Project = require('../models/project');
const Sprint = require('../models/sprint');
const User = require('../models/user');
const { validationResult } = require('express-validator');
const logger = require('../middleware/logger');

/**
 * Risk Management Controller
 * Handles risk identification, assessment, mitigation tracking, and escalation workflows
 */

class RiskController {

  // ============================================================================
  // RISK CRUD OPERATIONS
  // ============================================================================

  /**
   * Create a new risk
   */
  static async createRisk(req, res) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          message: 'Validation errors',
          errors: errors.array()
        });
      }

      const {
        title,
        description,
        category,
        type,
        project,
        sprint,
        epic,
        source,
        rootCause,
        assumptions,
        constraints,
        impacts,
        mitigationStrategy,
        phase,
        assignedTo,
        stakeholders,
        targetResolutionDate,
        monitoringFrequency,
        escalationThreshold,
        dependencies,
        tags,
        severity,
        urgency
      } = req.body;

      // Validate project exists
      const projectExists = await Project.findById(project);
      if (!projectExists) {
        return res.status(404).json({
          success: false,
          message: 'Project not found'
        });
      }

      // Create initial assessment
      const initialAssessment = {
        probability: req.body.assessment?.probability || 'medium',
        impact: req.body.assessment?.impact || 'moderate',
        assessedBy: req.user.id,
        methodology: req.body.assessment?.methodology || 'qualitative',
        confidence: req.body.assessment?.confidence || 'medium',
        rationale: req.body.assessment?.rationale || ''
      };

      const risk = new Risk({
        title,
        description,
        category,
        type,
        project,
        sprint,
        epic,
        source,
        rootCause,
        assumptions: assumptions || [],
        constraints: constraints || [],
        impacts: impacts || [],
        mitigationStrategy,
        phase,
        owner: req.user.id,
        assignedTo: assignedTo || req.user.id,
        stakeholders: stakeholders || [],
        targetResolutionDate,
        monitoringFrequency: monitoringFrequency || 'weekly',
        escalationThreshold: escalationThreshold || {},
        dependencies: dependencies || [],
        tags: tags || [],
        severity,
        urgency,
        initialAssessment,
        currentAssessment: initialAssessment,
        status: 'identified'
      });

      await risk.save();

      const populatedRisk = await Risk.findById(risk._id)
        .populate('project', 'name description')
        .populate('sprint', 'name startDate endDate')
        .populate('owner', 'name email role')
        .populate('assignedTo', 'name email role')
        .populate('stakeholders.user', 'name email role');

      logger.info(`Risk created: ${risk._id}`, {
        riskId: risk._id,
        project: project,
        severity: severity,
        userId: req.user.id
      });

      res.status(201).json({
        success: true,
        message: 'Risk created successfully',
        data: {
          risk: populatedRisk
        }
      });

    } catch (error) {
      logger.error('Error creating risk:', error);
      res.status(500).json({
        success: false,
        message: 'Error creating risk',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }

  /**
   * Get all risks with filtering and pagination
   */
  static async getRisks(req, res) {
    try {
      const {
        page = 1,
        limit = 10,
        project,
        sprint,
        status,
        severity,
        category,
        owner,
        assignedTo,
        phase,
        sortBy = 'identifiedDate',
        sortOrder = 'desc',
        search
      } = req.query;

      // Build filter criteria
      const filter = {};
      
      if (project) filter.project = project;
      if (sprint) filter.sprint = sprint;
      if (status) filter.status = status;
      if (severity) filter.severity = severity;
      if (category) filter.category = category;
      if (owner) filter.owner = owner;
      if (assignedTo) filter.assignedTo = assignedTo;
      if (phase) filter.phase = phase;

      // Add search functionality
      if (search) {
        filter.$or = [
          { title: { $regex: search, $options: 'i' } },
          { description: { $regex: search, $options: 'i' } },
          { rootCause: { $regex: search, $options: 'i' } },
          { tags: { $in: [new RegExp(search, 'i')] } }
        ];
      }

      // Calculate pagination
      const skip = (parseInt(page) - 1) * parseInt(limit);
      const sortOptions = { [sortBy]: sortOrder === 'desc' ? -1 : 1 };

      // Execute query with population
      const [risks, total] = await Promise.all([
        Risk.find(filter)
          .populate('project', 'name description status')
          .populate('sprint', 'name startDate endDate status')
          .populate('epic', 'title summary')
          .populate('owner', 'name email role')
          .populate('assignedTo', 'name email role')
          .populate('stakeholders.user', 'name email role')
          .sort(sortOptions)
          .skip(skip)
          .limit(parseInt(limit))
          .lean(),
        Risk.countDocuments(filter)
      ]);

      // Add computed fields
      const enrichedRisks = risks.map(risk => {
        const riskObj = new Risk(risk);
        return {
          ...risk,
          priority: riskObj.priority,
          daysSinceIdentification: riskObj.daysSinceIdentification,
          daysUntilResolution: riskObj.daysUntilResolution,
          isOverdue: riskObj.isOverdue,
          needsEscalation: riskObj.needsEscalation(),
          mitigationProgress: riskObj.getMitigationProgress()
        };
      });

      res.json({
        success: true,
        data: {
          risks: enrichedRisks,
          pagination: {
            total,
            page: parseInt(page),
            limit: parseInt(limit),
            pages: Math.ceil(total / parseInt(limit))
          }
        }
      });

    } catch (error) {
      logger.error('Error fetching risks:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching risks',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }

  /**
   * Get risk by ID with detailed information
   */
  static async getRiskById(req, res) {
    try {
      const { id } = req.params;

      const risk = await Risk.findById(id)
        .populate('project', 'name description status team')
        .populate('sprint', 'name startDate endDate status goals')
        .populate('epic', 'title summary status')
        .populate('owner', 'name email role avatar')
        .populate('assignedTo', 'name email role avatar')
        .populate('stakeholders.user', 'name email role avatar')
        .populate('mitigationActions.assignedTo', 'name email role')
        .populate('escalatedTo.user', 'name email role')
        .populate('dependencies.riskId', 'title status severity')
        .populate('history.performedBy', 'name email role');

      if (!risk) {
        return res.status(404).json({
          success: false,
          message: 'Risk not found'
        });
      }

      // Add computed fields
      const riskObj = new Risk(risk.toObject());
      const enrichedRisk = {
        ...risk.toObject(),
        priority: riskObj.priority,
        daysSinceIdentification: riskObj.daysSinceIdentification,
        daysUntilResolution: riskObj.daysUntilResolution,
        isOverdue: riskObj.isOverdue,
        needsEscalation: riskObj.needsEscalation(),
        activeMitigations: riskObj.getActiveMitigations(),
        mitigationProgress: riskObj.getMitigationProgress()
      };

      res.json({
        success: true,
        data: {
          risk: enrichedRisk
        }
      });

    } catch (error) {
      logger.error('Error fetching risk:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching risk',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }

  /**
   * Update risk
   */
  static async updateRisk(req, res) {
    try {
      const { id } = req.params;
      const updates = req.body;

      // Remove fields that shouldn't be directly updated
      delete updates._id;
      delete updates.createdAt;
      delete updates.updatedAt;
      delete updates.history;

      const risk = await Risk.findByIdAndUpdate(
        id,
        { $set: updates },
        { new: true, runValidators: true }
      ).populate('project', 'name description')
        .populate('owner', 'name email role')
        .populate('assignedTo', 'name email role');

      if (!risk) {
        return res.status(404).json({
          success: false,
          message: 'Risk not found'
        });
      }

      logger.info(`Risk updated: ${id}`, {
        riskId: id,
        updatedFields: Object.keys(updates),
        userId: req.user.id
      });

      res.json({
        success: true,
        message: 'Risk updated successfully',
        data: { risk }
      });

    } catch (error) {
      logger.error('Error updating risk:', error);
      res.status(500).json({
        success: false,
        message: 'Error updating risk',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }

  /**
   * Delete risk (soft delete by archiving)
   */
  static async deleteRisk(req, res) {
    try {
      const { id } = req.params;

      const risk = await Risk.findByIdAndUpdate(
        id,
        { 
          isArchived: true,
          status: 'closed'
        },
        { new: true }
      );

      if (!risk) {
        return res.status(404).json({
          success: false,
          message: 'Risk not found'
        });
      }

      logger.info(`Risk archived: ${id}`, {
        riskId: id,
        userId: req.user.id
      });

      res.json({
        success: true,
        message: 'Risk archived successfully'
      });

    } catch (error) {
      logger.error('Error archiving risk:', error);
      res.status(500).json({
        success: false,
        message: 'Error archiving risk',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }

  // ============================================================================
  // RISK ASSESSMENT
  // ============================================================================

  /**
   * Assess or reassess risk
   */
  static async assessRisk(req, res) {
    try {
      const { id } = req.params;
      const {
        probability,
        impact,
        methodology,
        confidence,
        rationale
      } = req.body;

      const risk = await Risk.findById(id);
      if (!risk) {
        return res.status(404).json({
          success: false,
          message: 'Risk not found'
        });
      }

      // Save current assessment to history
      if (risk.currentAssessment) {
        risk.assessmentHistory.push(risk.currentAssessment);
      }

      // Create new assessment
      const newAssessment = {
        probability,
        impact,
        assessedBy: req.user.id,
        methodology: methodology || 'qualitative',
        confidence: confidence || 'medium',
        rationale: rationale || ''
      };

      risk.currentAssessment = newAssessment;
      risk.status = 'assessed';
      
      await risk.save();

      const populatedRisk = await Risk.findById(id)
        .populate('owner', 'name email')
        .populate('assignedTo', 'name email')
        .populate('currentAssessment.assessedBy', 'name email');

      logger.info(`Risk assessed: ${id}`, {
        riskId: id,
        riskScore: risk.currentAssessment.riskScore,
        riskLevel: risk.currentAssessment.riskLevel,
        userId: req.user.id
      });

      res.json({
        success: true,
        message: 'Risk assessed successfully',
        data: { risk: populatedRisk }
      });

    } catch (error) {
      logger.error('Error assessing risk:', error);
      res.status(500).json({
        success: false,
        message: 'Error assessing risk',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }

  // ============================================================================
  // MITIGATION MANAGEMENT
  // ============================================================================

  /**
   * Add mitigation action
   */
  static async addMitigationAction(req, res) {
    try {
      const { id } = req.params;
      const {
        strategy,
        action,
        description,
        assignedTo,
        dueDate,
        priority,
        effort
      } = req.body;

      const risk = await Risk.findById(id);
      if (!risk) {
        return res.status(404).json({
          success: false,
          message: 'Risk not found'
        });
      }

      const mitigationAction = {
        strategy,
        action,
        description,
        assignedTo,
        dueDate,
        priority: priority || 'medium',
        effort: effort || {},
        progress: { percentage: 0, milestones: [] }
      };

      risk.mitigationActions.push(mitigationAction);
      risk.status = 'mitigating';

      await risk.save();

      const populatedRisk = await Risk.findById(id)
        .populate('mitigationActions.assignedTo', 'name email role');

      logger.info(`Mitigation action added to risk: ${id}`, {
        riskId: id,
        action: action,
        assignedTo: assignedTo,
        userId: req.user.id
      });

      res.json({
        success: true,
        message: 'Mitigation action added successfully',
        data: { risk: populatedRisk }
      });

    } catch (error) {
      logger.error('Error adding mitigation action:', error);
      res.status(500).json({
        success: false,
        message: 'Error adding mitigation action',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }

  /**
   * Update mitigation action progress
   */
  static async updateMitigationProgress(req, res) {
    try {
      const { id, actionId } = req.params;
      const {
        status,
        percentage,
        milestones,
        notes,
        effectiveness
      } = req.body;

      const risk = await Risk.findById(id);
      if (!risk) {
        return res.status(404).json({
          success: false,
          message: 'Risk not found'
        });
      }

      const action = risk.mitigationActions.id(actionId);
      if (!action) {
        return res.status(404).json({
          success: false,
          message: 'Mitigation action not found'
        });
      }

      // Update action
      if (status) action.status = status;
      if (percentage !== undefined) action.progress.percentage = percentage;
      if (milestones) action.progress.milestones = milestones;
      if (notes) action.progress.notes = notes;
      if (effectiveness) action.effectiveness = effectiveness;

      // Update overall risk status based on mitigation progress
      const allActions = risk.mitigationActions;
      const completedActions = allActions.filter(a => a.status === 'completed');
      
      if (completedActions.length === allActions.length && allActions.length > 0) {
        risk.status = 'monitoring';
      }

      await risk.save();

      logger.info(`Mitigation progress updated: ${id}/${actionId}`, {
        riskId: id,
        actionId: actionId,
        status: status,
        percentage: percentage,
        userId: req.user.id
      });

      res.json({
        success: true,
        message: 'Mitigation progress updated successfully',
        data: { 
          risk: await Risk.findById(id).populate('mitigationActions.assignedTo', 'name email')
        }
      });

    } catch (error) {
      logger.error('Error updating mitigation progress:', error);
      res.status(500).json({
        success: false,
        message: 'Error updating mitigation progress',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }

  // ============================================================================
  // ESCALATION MANAGEMENT
  // ============================================================================

  /**
   * Escalate risk
   */
  static async escalateRisk(req, res) {
    try {
      const { id } = req.params;
      const { escalateTo, reason, level } = req.body;

      const risk = await Risk.findById(id);
      if (!risk) {
        return res.status(404).json({
          success: false,
          message: 'Risk not found'
        });
      }

      // Add escalation record
      risk.escalatedTo.push({
        user: escalateTo,
        level: level || risk.escalationLevel + 1,
        escalatedAt: new Date(),
        resolved: false
      });

      risk.escalationLevel = level || risk.escalationLevel + 1;
      risk.status = 'escalated';

      // Add to history
      risk.history.push({
        action: 'escalated',
        performedBy: req.user.id,
        notes: reason || 'Risk escalated due to threshold breach'
      });

      await risk.save();

      logger.info(`Risk escalated: ${id}`, {
        riskId: id,
        escalatedTo: escalateTo,
        level: risk.escalationLevel,
        userId: req.user.id
      });

      res.json({
        success: true,
        message: 'Risk escalated successfully',
        data: { 
          risk: await Risk.findById(id)
            .populate('escalatedTo.user', 'name email role')
        }
      });

    } catch (error) {
      logger.error('Error escalating risk:', error);
      res.status(500).json({
        success: false,
        message: 'Error escalating risk',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }

  // ============================================================================
  // ANALYTICS AND REPORTING
  // ============================================================================

  /**
   * Get risk analytics
   */
  static async getRiskAnalytics(req, res) {
    try {
      const { projectId, timeframe = '30d' } = req.query;

      // Calculate date range
      const days = parseInt(timeframe.replace('d', ''));
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      // Get overall risk analytics
      const overallAnalytics = await Risk.getRiskAnalytics(projectId);

      // Get risks by category
      const risksByCategory = await Risk.getRisksByCategory(projectId);

      // Get risk trends
      const riskTrends = await Risk.aggregate([
        { 
          $match: {
            ...(projectId ? { project: mongoose.Types.ObjectId(projectId) } : {}),
            identifiedDate: { $gte: startDate }
          }
        },
        {
          $group: {
            _id: {
              $dateToString: { format: '%Y-%m-%d', date: '$identifiedDate' }
            },
            identified: { $sum: 1 },
            critical: {
              $sum: { $cond: [{ $eq: ['$severity', 'critical'] }, 1, 0] }
            },
            closed: {
              $sum: { $cond: [{ $eq: ['$status', 'closed'] }, 1, 0] }
            }
          }
        },
        { $sort: { _id: 1 } }
      ]);

      // Get mitigation effectiveness
      const mitigationEffectiveness = await Risk.aggregate([
        { 
          $match: {
            ...(projectId ? { project: mongoose.Types.ObjectId(projectId) } : {}),
            'mitigationActions.effectiveness.actualReduction': { $exists: true }
          }
        },
        {
          $unwind: '$mitigationActions'
        },
        {
          $group: {
            _id: '$mitigationActions.strategy',
            avgEffectiveness: { 
              $avg: '$mitigationActions.effectiveness.actualReduction' 
            },
            count: { $sum: 1 }
          }
        }
      ]);

      res.json({
        success: true,
        data: {
          overview: overallAnalytics,
          risksByCategory,
          riskTrends,
          mitigationEffectiveness,
          timeframe,
          generatedAt: new Date()
        }
      });

    } catch (error) {
      logger.error('Error generating risk analytics:', error);
      res.status(500).json({
        success: false,
        message: 'Error generating analytics',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }

  /**
   * Get risks requiring attention (overdue, high risk, etc.)
   */
  static async getRisksRequiringAttention(req, res) {
    try {
      const { projectId } = req.query;

      const filter = {
        ...(projectId ? { project: projectId } : {}),
        status: { $ne: 'closed' }
      };

      // Get overdue risks
      const overdueRisks = await Risk.find({
        ...filter,
        targetResolutionDate: { $lt: new Date() }
      }).populate('project', 'name')
        .populate('assignedTo', 'name email')
        .limit(10);

      // Get high/critical risks
      const highRiskRisks = await Risk.find({
        ...filter,
        severity: { $in: ['high', 'critical'] }
      }).populate('project', 'name')
        .populate('assignedTo', 'name email')
        .limit(10);

      // Get risks needing escalation
      const escalationCandidates = await Risk.find(filter)
        .populate('project', 'name')
        .populate('assignedTo', 'name email');

      const needsEscalation = escalationCandidates.filter(risk => {
        const riskObj = new Risk(risk.toObject());
        return riskObj.needsEscalation();
      }).slice(0, 10);

      // Get stale risks (not reviewed recently)
      const staleRisks = await Risk.find({
        ...filter,
        $or: [
          { lastReviewed: { $lt: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000) } },
          { lastReviewed: { $exists: false } }
        ]
      }).populate('project', 'name')
        .populate('assignedTo', 'name email')
        .limit(10);

      res.json({
        success: true,
        data: {
          overdueRisks,
          highRiskRisks,
          needsEscalation,
          staleRisks
        }
      });

    } catch (error) {
      logger.error('Error fetching risks requiring attention:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching risks requiring attention',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }

  /**
   * Export risks data
   */
  static async exportRisks(req, res) {
    try {
      const { format = 'csv', projectId, status } = req.query;

      const filter = {};
      if (projectId) filter.project = projectId;
      if (status) filter.status = status;

      const risks = await Risk.find(filter)
        .populate('project', 'name')
        .populate('owner', 'name email')
        .populate('assignedTo', 'name email')
        .lean();

      if (format === 'csv') {
        const csv = risks.map(risk => ({
          title: risk.title,
          description: risk.description,
          category: risk.category,
          severity: risk.severity,
          status: risk.status,
          project: risk.project?.name,
          owner: risk.owner?.name,
          assignedTo: risk.assignedTo?.name,
          riskScore: risk.currentAssessment?.riskScore,
          riskLevel: risk.currentAssessment?.riskLevel,
          identifiedDate: risk.identifiedDate,
          targetResolutionDate: risk.targetResolutionDate,
          mitigationStrategy: risk.mitigationStrategy
        }));

        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename=risks.csv');
        
        const csvContent = [
          Object.keys(csv[0]).join(','),
          ...csv.map(row => Object.values(row).map(val => 
            typeof val === 'string' && val.includes(',') ? `"${val}"` : val
          ).join(','))
        ].join('\n');

        res.send(csvContent);
      } else {
        res.json({
          success: true,
          data: { risks }
        });
      }

    } catch (error) {
      logger.error('Error exporting risks:', error);
      res.status(500).json({
        success: false,
        message: 'Error exporting risks',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }
}

module.exports = RiskController;