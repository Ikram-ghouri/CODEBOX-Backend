const { Stakeholder, Feedback, ApprovalRequest, CommunicationLog } = require('../models/stakeholder');
const { Project } = require('../models/project');
const { User } = require('../models/user');
const logger = require('../middleware/logger');

/**
 * Stakeholder Management Controller
 * Handles stakeholder CRUD, engagement, communication, and analytics
 */

class StakeholderController {
  
  // ============================================================================
  // STAKEHOLDER MANAGEMENT
  // ============================================================================
  
  /**
   * Create a new stakeholder
   */
  static async createStakeholder(req, res) {
    try {
      const {
        profile,
        projects,
        communicationPreferences,
        account,
        notifications,
        tags
      } = req.body;

      // Validate required fields
      if (!profile?.name || !profile?.email) {
        return res.status(400).json({
          success: false,
          message: 'Name and email are required'
        });
      }

      // Check if stakeholder already exists
      const existingStakeholder = await Stakeholder.findOne({
        'profile.email': profile.email
      });

      if (existingStakeholder) {
        return res.status(409).json({
          success: false,
          message: 'Stakeholder with this email already exists'
        });
      }

      // Validate project associations if provided
      if (projects && projects.length > 0) {
        const projectIds = projects.map(p => p.project);
        const validProjects = await Project.find({ _id: { $in: projectIds } });
        
        if (validProjects.length !== projectIds.length) {
          return res.status(400).json({
            success: false,
            message: 'One or more invalid project IDs provided'
          });
        }
      }

      const stakeholder = new Stakeholder({
        profile,
        projects: projects || [],
        communicationPreferences: communicationPreferences || [],
        account: account || {},
        notifications: notifications || { enabled: true, types: [] },
        tags: tags || [],
        engagement: {
          totalInteractions: 0,
          feedbackCount: 0,
          approvalsCount: 0,
          satisfactionScore: 3,
          responseRate: 0,
          averageResponseTime: 24
        }
      });

      await stakeholder.save();

      const populatedStakeholder = await Stakeholder.findById(stakeholder._id)
        .populate('projects.project', 'name description status')
        .populate('account.userId', 'name email role');

      logger.info(`Stakeholder created: ${stakeholder._id}`, {
        stakeholderId: stakeholder._id,
        email: profile.email,
        userId: req.user.id
      });

      res.status(201).json({
        success: true,
        message: 'Stakeholder created successfully',
        data: {
          stakeholder: populatedStakeholder
        }
      });

    } catch (error) {
      logger.error('Error creating stakeholder:', error);
      res.status(500).json({
        success: false,
        message: 'Error creating stakeholder',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }

  /**
   * Get all stakeholders with filtering and pagination
   */
  static async getStakeholders(req, res) {
    try {
      const {
        page = 1,
        limit = 10,
        search,
        status,
        role,
        projectId,
        influence,
        interest,
        tags,
        sortBy = 'profile.name',
        sortOrder = 'asc'
      } = req.query;

      // Build filter criteria
      const filter = {};
      
      if (status) filter.status = status;
      if (projectId) filter['projects.project'] = projectId;
      if (role) filter['projects.role'] = role;
      if (influence) filter['projects.influence'] = influence;
      if (interest) filter['projects.interest'] = interest;
      if (tags) filter.tags = { $in: tags.split(',') };

      // Add search functionality
      if (search) {
        filter.$or = [
          { 'profile.name': { $regex: search, $options: 'i' } },
          { 'profile.email': { $regex: search, $options: 'i' } },
          { 'profile.company': { $regex: search, $options: 'i' } },
          { 'profile.department': { $regex: search, $options: 'i' } },
          { 'profile.jobTitle': { $regex: search, $options: 'i' } }
        ];
      }

      // Calculate pagination
      const skip = (parseInt(page) - 1) * parseInt(limit);
      const sortOptions = { [sortBy]: sortOrder === 'desc' ? -1 : 1 };

      // Execute query with population
      const [stakeholders, total] = await Promise.all([
        Stakeholder.find(filter)
          .populate('projects.project', 'name description status startDate endDate')
          .populate('account.userId', 'name email role')
          .sort(sortOptions)
          .skip(skip)
          .limit(parseInt(limit))
          .lean(),
        Stakeholder.countDocuments(filter)
      ]);

      // Add computed fields
      const enrichedStakeholders = stakeholders.map(stakeholder => {
        const stakeholderObj = new Stakeholder(stakeholder);
        return {
          ...stakeholder,
          engagementScore: stakeholderObj.calculateEngagementScore(),
          influenceMatrix: stakeholderObj.getInfluenceMatrix(),
          activeProjectsCount: stakeholder.projects.filter(p => 
            p.project && p.status === 'active'
          ).length
        };
      });

      res.json({
        success: true,
        data: {
          stakeholders: enrichedStakeholders,
          pagination: {
            total,
            page: parseInt(page),
            limit: parseInt(limit),
            pages: Math.ceil(total / parseInt(limit))
          }
        }
      });

    } catch (error) {
      logger.error('Error fetching stakeholders:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching stakeholders',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }

  /**
   * Get stakeholder by ID with detailed information
   */
  static async getStakeholderById(req, res) {
    try {
      const { id } = req.params;

      const stakeholder = await Stakeholder.findById(id)
        .populate('projects.project', 'name description status startDate endDate team')
        .populate('account.userId', 'name email role avatar')
        .populate('notes.author', 'name email role');

      if (!stakeholder) {
        return res.status(404).json({
          success: false,
          message: 'Stakeholder not found'
        });
      }

      // Get recent feedback and communications
      const [recentFeedback, recentCommunications, pendingApprovals] = await Promise.all([
        Feedback.find({ author: id })
          .populate('assignedTo', 'name email')
          .sort({ createdAt: -1 })
          .limit(5),
        CommunicationLog.find({ stakeholder: id })
          .populate('participants', 'name email')
          .sort({ createdAt: -1 })
          .limit(5),
        ApprovalRequest.find({ 'approvers.stakeholder': id, 'approvers.status': 'pending' })
          .populate('requestedBy', 'name email')
          .sort({ createdAt: -1 })
      ]);

      // Calculate engagement metrics
      const stakeholderObj = new Stakeholder(stakeholder.toObject());
      const engagementScore = stakeholderObj.calculateEngagementScore();
      const influenceMatrix = stakeholderObj.getInfluenceMatrix();

      res.json({
        success: true,
        data: {
          stakeholder: {
            ...stakeholder.toObject(),
            engagementScore,
            influenceMatrix,
            recentFeedback,
            recentCommunications,
            pendingApprovals
          }
        }
      });

    } catch (error) {
      logger.error('Error fetching stakeholder:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching stakeholder',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }

  /**
   * Update stakeholder information
   */
  static async updateStakeholder(req, res) {
    try {
      const { id } = req.params;
      const updates = req.body;

      // Remove fields that shouldn't be directly updated
      delete updates._id;
      delete updates.createdAt;
      delete updates.updatedAt;

      const stakeholder = await Stakeholder.findByIdAndUpdate(
        id,
        { $set: updates },
        { new: true, runValidators: true }
      ).populate('projects.project', 'name description status')
        .populate('account.userId', 'name email role');

      if (!stakeholder) {
        return res.status(404).json({
          success: false,
          message: 'Stakeholder not found'
        });
      }

      logger.info(`Stakeholder updated: ${id}`, {
        stakeholderId: id,
        updatedFields: Object.keys(updates),
        userId: req.user.id
      });

      res.json({
        success: true,
        message: 'Stakeholder updated successfully',
        data: { stakeholder }
      });

    } catch (error) {
      logger.error('Error updating stakeholder:', error);
      res.status(500).json({
        success: false,
        message: 'Error updating stakeholder',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }

  /**
   * Delete stakeholder (soft delete)
   */
  static async deleteStakeholder(req, res) {
    try {
      const { id } = req.params;

      const stakeholder = await Stakeholder.findByIdAndUpdate(
        id,
        { status: 'archived' },
        { new: true }
      );

      if (!stakeholder) {
        return res.status(404).json({
          success: false,
          message: 'Stakeholder not found'
        });
      }

      logger.info(`Stakeholder archived: ${id}`, {
        stakeholderId: id,
        userId: req.user.id
      });

      res.json({
        success: true,
        message: 'Stakeholder archived successfully'
      });

    } catch (error) {
      logger.error('Error archiving stakeholder:', error);
      res.status(500).json({
        success: false,
        message: 'Error archiving stakeholder',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }

  // ============================================================================
  // FEEDBACK MANAGEMENT
  // ============================================================================

  /**
   * Submit feedback from stakeholder
   */
  static async submitFeedback(req, res) {
    try {
      const {
        author,
        category,
        priority,
        title,
        description,
        attachments,
        tags,
        relatedItems
      } = req.body;

      // Validate stakeholder exists
      const stakeholder = await Stakeholder.findById(author);
      if (!stakeholder) {
        return res.status(404).json({
          success: false,
          message: 'Stakeholder not found'
        });
      }

      const feedback = new Feedback({
        author,
        category,
        priority: priority || 'medium',
        title,
        description,
        attachments: attachments || [],
        tags: tags || [],
        relatedItems: relatedItems || [],
        status: 'submitted'
      });

      await feedback.save();

      // Update stakeholder engagement
      await Stakeholder.findByIdAndUpdate(author, {
        $inc: { 'engagement.feedbackCount': 1, 'engagement.totalInteractions': 1 },
        $set: { 'engagement.lastInteraction': new Date() }
      });

      const populatedFeedback = await Feedback.findById(feedback._id)
        .populate('author', 'profile.name profile.email profile.company')
        .populate('assignedTo', 'name email role');

      logger.info(`Feedback submitted: ${feedback._id}`, {
        feedbackId: feedback._id,
        stakeholderId: author,
        category,
        priority
      });

      res.status(201).json({
        success: true,
        message: 'Feedback submitted successfully',
        data: { feedback: populatedFeedback }
      });

    } catch (error) {
      logger.error('Error submitting feedback:', error);
      res.status(500).json({
        success: false,
        message: 'Error submitting feedback',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }

  /**
   * Get feedback with filtering and pagination
   */
  static async getFeedback(req, res) {
    try {
      const {
        page = 1,
        limit = 10,
        category,
        priority,
        status,
        author,
        assignedTo,
        sortBy = 'createdAt',
        sortOrder = 'desc'
      } = req.query;

      // Build filter
      const filter = {};
      if (category) filter.category = category;
      if (priority) filter.priority = priority;
      if (status) filter.status = status;
      if (author) filter.author = author;
      if (assignedTo) filter.assignedTo = assignedTo;

      const skip = (parseInt(page) - 1) * parseInt(limit);
      const sortOptions = { [sortBy]: sortOrder === 'desc' ? -1 : 1 };

      const [feedback, total] = await Promise.all([
        Feedback.find(filter)
          .populate('author', 'profile.name profile.email profile.company')
          .populate('assignedTo', 'name email role')
          .populate('resolution.resolvedBy', 'name email')
          .sort(sortOptions)
          .skip(skip)
          .limit(parseInt(limit)),
        Feedback.countDocuments(filter)
      ]);

      res.json({
        success: true,
        data: {
          feedback,
          pagination: {
            total,
            page: parseInt(page),
            limit: parseInt(limit),
            pages: Math.ceil(total / parseInt(limit))
          }
        }
      });

    } catch (error) {
      logger.error('Error fetching feedback:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching feedback',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }

  /**
   * Update feedback status and resolution
   */
  static async updateFeedback(req, res) {
    try {
      const { id } = req.params;
      const { status, assignedTo, resolution } = req.body;

      const updates = {};
      if (status) updates.status = status;
      if (assignedTo) updates.assignedTo = assignedTo;
      
      if (resolution && status === 'resolved') {
        updates.resolution = {
          ...resolution,
          resolvedBy: req.user.id,
          resolvedAt: new Date()
        };
      }

      const feedback = await Feedback.findByIdAndUpdate(
        id,
        { $set: updates },
        { new: true }
      ).populate('author', 'profile.name profile.email')
        .populate('assignedTo', 'name email')
        .populate('resolution.resolvedBy', 'name email');

      if (!feedback) {
        return res.status(404).json({
          success: false,
          message: 'Feedback not found'
        });
      }

      logger.info(`Feedback updated: ${id}`, {
        feedbackId: id,
        status,
        userId: req.user.id
      });

      res.json({
        success: true,
        message: 'Feedback updated successfully',
        data: { feedback }
      });

    } catch (error) {
      logger.error('Error updating feedback:', error);
      res.status(500).json({
        success: false,
        message: 'Error updating feedback',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }

  // ============================================================================
  // APPROVAL MANAGEMENT
  // ============================================================================

  /**
   * Create approval request
   */
  static async createApprovalRequest(req, res) {
    try {
      const {
        title,
        description,
        requestType,
        priority,
        approvers,
        deadline,
        attachments,
        relatedProject,
        impact
      } = req.body;

      // Validate approvers
      const approverIds = approvers.map(a => a.stakeholder);
      const validStakeholders = await Stakeholder.find({ 
        _id: { $in: approverIds },
        status: 'active'
      });

      if (validStakeholders.length !== approverIds.length) {
        return res.status(400).json({
          success: false,
          message: 'One or more invalid stakeholder IDs provided as approvers'
        });
      }

      const approvalRequest = new ApprovalRequest({
        title,
        description,
        requestType,
        priority: priority || 'medium',
        requestedBy: req.user.id,
        approvers: approvers.map(a => ({
          stakeholder: a.stakeholder,
          required: a.required !== false,
          status: 'pending'
        })),
        deadline,
        attachments: attachments || [],
        relatedProject,
        impact: impact || {},
        status: 'submitted'
      });

      await approvalRequest.save();

      // Update stakeholder engagement for all approvers
      await Stakeholder.updateMany(
        { _id: { $in: approverIds } },
        { 
          $inc: { 'engagement.approvalsCount': 1, 'engagement.totalInteractions': 1 },
          $set: { 'engagement.lastInteraction': new Date() }
        }
      );

      const populatedRequest = await ApprovalRequest.findById(approvalRequest._id)
        .populate('requestedBy', 'name email role')
        .populate('approvers.stakeholder', 'profile.name profile.email')
        .populate('relatedProject', 'name description');

      logger.info(`Approval request created: ${approvalRequest._id}`, {
        requestId: approvalRequest._id,
        requestType,
        approversCount: approvers.length,
        userId: req.user.id
      });

      res.status(201).json({
        success: true,
        message: 'Approval request created successfully',
        data: { approvalRequest: populatedRequest }
      });

    } catch (error) {
      logger.error('Error creating approval request:', error);
      res.status(500).json({
        success: false,
        message: 'Error creating approval request',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }

  /**
   * Respond to approval request
   */
  static async respondToApproval(req, res) {
    try {
      const { id } = req.params;
      const { stakeholderId, decision, response, delegatedTo } = req.body;

      if (!['approved', 'rejected', 'delegated'].includes(decision)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid decision. Must be approved, rejected, or delegated'
        });
      }

      const approvalRequest = await ApprovalRequest.findById(id);
      if (!approvalRequest) {
        return res.status(404).json({
          success: false,
          message: 'Approval request not found'
        });
      }

      // Find the approver
      const approverIndex = approvalRequest.approvers.findIndex(
        a => a.stakeholder.toString() === stakeholderId
      );

      if (approverIndex === -1) {
        return res.status(403).json({
          success: false,
          message: 'Stakeholder is not an approver for this request'
        });
      }

      // Update the approver response
      approvalRequest.approvers[approverIndex].status = decision;
      approvalRequest.approvers[approverIndex].response = response;
      approvalRequest.approvers[approverIndex].respondedAt = new Date();
      
      if (decision === 'delegated' && delegatedTo) {
        approvalRequest.approvers[approverIndex].delegatedTo = delegatedTo;
      }

      // Check if all required approvers have responded
      const requiredApprovers = approvalRequest.approvers.filter(a => a.required);
      const respondedRequired = requiredApprovers.filter(a => 
        ['approved', 'rejected'].includes(a.status)
      );

      if (respondedRequired.length === requiredApprovers.length) {
        const approvedCount = respondedRequired.filter(a => a.status === 'approved').length;
        const rejectedCount = respondedRequired.filter(a => a.status === 'rejected').length;

        if (rejectedCount > 0) {
          approvalRequest.status = 'rejected';
          approvalRequest.finalStatus = {
            decision: 'rejected',
            decidedBy: req.user.id,
            decidedAt: new Date(),
            notes: 'One or more required approvers rejected the request'
          };
        } else if (approvedCount === requiredApprovers.length) {
          approvalRequest.status = 'approved';
          approvalRequest.finalStatus = {
            decision: 'approved',
            decidedBy: req.user.id,
            decidedAt: new Date(),
            notes: 'All required approvers approved the request'
          };
        }
      }

      await approvalRequest.save();

      const populatedRequest = await ApprovalRequest.findById(id)
        .populate('requestedBy', 'name email')
        .populate('approvers.stakeholder', 'profile.name profile.email')
        .populate('approvers.delegatedTo', 'profile.name profile.email')
        .populate('finalStatus.decidedBy', 'name email');

      logger.info(`Approval response recorded: ${id}`, {
        requestId: id,
        stakeholderId,
        decision,
        finalStatus: approvalRequest.status
      });

      res.json({
        success: true,
        message: 'Approval response recorded successfully',
        data: { approvalRequest: populatedRequest }
      });

    } catch (error) {
      logger.error('Error responding to approval:', error);
      res.status(500).json({
        success: false,
        message: 'Error responding to approval',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }

  // ============================================================================
  // COMMUNICATION MANAGEMENT
  // ============================================================================

  /**
   * Log communication with stakeholder
   */
  static async logCommunication(req, res) {
    try {
      const {
        stakeholder,
        type,
        subject,
        content,
        participants,
        duration,
        scheduledAt,
        outcome,
        attachments,
        relatedProject
      } = req.body;

      const communication = new CommunicationLog({
        stakeholder,
        type,
        subject,
        content,
        participants: participants || [],
        duration,
        scheduledAt,
        completedAt: type !== 'meeting' ? new Date() : null,
        status: type === 'meeting' ? 'scheduled' : 'completed',
        outcome: outcome || {},
        attachments: attachments || [],
        relatedProject
      });

      await communication.save();

      // Update stakeholder engagement
      await Stakeholder.findByIdAndUpdate(stakeholder, {
        $inc: { 'engagement.totalInteractions': 1 },
        $set: { 'engagement.lastInteraction': new Date() }
      });

      const populatedCommunication = await CommunicationLog.findById(communication._id)
        .populate('stakeholder', 'profile.name profile.email')
        .populate('participants', 'name email')
        .populate('relatedProject', 'name');

      logger.info(`Communication logged: ${communication._id}`, {
        communicationId: communication._id,
        stakeholderId: stakeholder,
        type,
        userId: req.user.id
      });

      res.status(201).json({
        success: true,
        message: 'Communication logged successfully',
        data: { communication: populatedCommunication }
      });

    } catch (error) {
      logger.error('Error logging communication:', error);
      res.status(500).json({
        success: false,
        message: 'Error logging communication',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }

  // ============================================================================
  // ANALYTICS AND REPORTING
  // ============================================================================

  /**
   * Get stakeholder analytics and insights
   */
  static async getAnalytics(req, res) {
    try {
      const { projectId, timeframe = '30d' } = req.query;

      // Calculate date range
      const days = parseInt(timeframe.replace('d', ''));
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      // Get overall stakeholder analytics
      const overallAnalytics = await Stakeholder.getAnalytics(projectId);

      // Get engagement trends
      const engagementTrends = await Stakeholder.aggregate([
        { $match: projectId ? { 'projects.project': mongoose.Types.ObjectId(projectId) } : {} },
        {
          $group: {
            _id: {
              $dateToString: { format: '%Y-%m-%d', date: '$engagement.lastInteraction' }
            },
            activeStakeholders: { $sum: 1 },
            avgSatisfaction: { $avg: '$engagement.satisfactionScore' },
            avgResponseRate: { $avg: '$engagement.responseRate' }
          }
        },
        { $sort: { _id: 1 } },
        { $limit: days }
      ]);

      // Get feedback analytics
      const feedbackAnalytics = await Feedback.aggregate([
        { $match: { createdAt: { $gte: startDate } } },
        {
          $group: {
            _id: {
              category: '$category',
              status: '$status'
            },
            count: { $sum: 1 },
            avgResolutionTime: {
              $avg: {
                $cond: [
                  { $eq: ['$status', 'resolved'] },
                  { $subtract: ['$resolution.resolvedAt', '$createdAt'] },
                  null
                ]
              }
            }
          }
        }
      ]);

      // Get approval analytics
      const approvalAnalytics = await ApprovalRequest.aggregate([
        { $match: { createdAt: { $gte: startDate } } },
        {
          $group: {
            _id: {
              requestType: '$requestType',
              status: '$status'
            },
            count: { $sum: 1 },
            avgApprovalTime: {
              $avg: {
                $cond: [
                  { $in: ['$status', ['approved', 'rejected']] },
                  { $subtract: ['$finalStatus.decidedAt', '$createdAt'] },
                  null
                ]
              }
            }
          }
        }
      ]);

      // Get influence matrix distribution
      const stakeholders = await Stakeholder.find(
        projectId ? { 'projects.project': projectId } : {}
      ).lean();

      const influenceMatrix = stakeholders.reduce((acc, stakeholder) => {
        const stakeholderObj = new Stakeholder(stakeholder);
        const matrix = stakeholderObj.getInfluenceMatrix();
        const key = `${matrix.influence}-${matrix.interest}`;
        acc[key] = (acc[key] || 0) + 1;
        return acc;
      }, {});

      res.json({
        success: true,
        data: {
          overview: overallAnalytics,
          engagementTrends,
          feedbackAnalytics,
          approvalAnalytics,
          influenceMatrix,
          timeframe,
          generatedAt: new Date()
        }
      });

    } catch (error) {
      logger.error('Error generating stakeholder analytics:', error);
      res.status(500).json({
        success: false,
        message: 'Error generating analytics',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }

  /**
   * Export stakeholder data
   */
  static async exportStakeholders(req, res) {
    try {
      const { format = 'csv', projectId } = req.query;

      const filter = projectId ? { 'projects.project': projectId } : {};
      
      const stakeholders = await Stakeholder.find(filter)
        .populate('projects.project', 'name')
        .populate('account.userId', 'name email')
        .lean();

      if (format === 'csv') {
        const csv = stakeholders.map(s => ({
          name: s.profile.name,
          email: s.profile.email,
          company: s.profile.company,
          department: s.profile.department,
          jobTitle: s.profile.jobTitle,
          phone: s.profile.phone,
          status: s.status,
          projects: s.projects.map(p => p.project?.name).join('; '),
          roles: s.projects.map(p => p.role).join('; '),
          engagementScore: new Stakeholder(s).calculateEngagementScore(),
          lastInteraction: s.engagement.lastInteraction,
          feedbackCount: s.engagement.feedbackCount,
          satisfactionScore: s.engagement.satisfactionScore
        }));

        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename=stakeholders.csv');
        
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
          data: { stakeholders }
        });
      }

    } catch (error) {
      logger.error('Error exporting stakeholders:', error);
      res.status(500).json({
        success: false,
        message: 'Error exporting stakeholders',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }
}

module.exports = StakeholderController;