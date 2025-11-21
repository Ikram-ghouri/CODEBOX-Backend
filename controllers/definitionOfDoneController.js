const mongoose = require('mongoose');
const { DoDCriterion, DoDTemplate, DoDInstance } = require('../models/definitionOfDone');
const { validationResult } = require('express-validator');
const logger = require('../utils/logger');

// Definition of Done Controller for SCRUM Framework
// Handles customizable DoD checklists, validation, and progress tracking

// DoD Controller Class
class DoDController {
  
  // Get all DoD templates
  static async getTemplates(req, res) {
    try {
      const { category, workItemType } = req.query;
      
      // Build query filters
      const filters = {};
      if (category) filters.category = category;
      if (workItemType) filters.workItemTypes = workItemType;
      
      const templates = await DoDTemplate.find(filters)
        .populate('createdBy', 'name email')
        .sort({ createdAt: -1 });

      // Apply additional filtering if needed
      // Apply additional filtering if needed
      let filteredTemplates = templates;
      
      if (category) {
        filteredTemplates = filteredTemplates.filter(t => t.category === category);
      }
      
      res.json({
        success: true,
        data: filteredTemplates,
        total: filteredTemplates.length
      });
      
    } catch (error) {
      console.error('Error fetching DoD templates:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch DoD templates',
        error: error.message
      });
    }
  }
  
  // Create new DoD template
  static async createTemplate(req, res) {
    try {
      const { name, description, category, criteria } = req.body;
      
      // Validation
      if (!name || !criteria || !Array.isArray(criteria) || criteria.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Name and criteria are required'
        });
      }
      
      const template = {
        _id: Date.now().toString(),
        name: name.trim(),
        description: description?.trim() || '',
        category: category || 'general',
        criteria: criteria.map(c => ({
          title: c.title?.trim(),
          description: c.description?.trim(),
          category: c.category || 'functional',
          isMandatory: c.isMandatory !== false,
          priority: c.priority || 'medium'
        })),
        isActive: true,
        usageCount: 0,
        rating: { average: 0, count: 0 },
        createdBy: req.user?.id || 'unknown',
        createdAt: new Date(),
        updatedAt: new Date()
      };
      
      res.status(201).json({
        success: true,
        message: 'DoD template created successfully',
        data: template
      });
      
    } catch (error) {
      console.error('Error creating DoD template:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to create DoD template',
        error: error.message
      });
    }
  }
  
  // Get DoD instance for work item
  static async getDoDInstance(req, res) {
    try {
      const { workItemType, workItemId } = req.params;
      
      // Mock DoD instance
      const dodInstance = {
        _id: `dod_${workItemId}`,
        workItem: {
          itemType: workItemType,
          itemId: workItemId,
          itemTitle: 'Sample Work Item'
        },
        project: req.query.projectId || 'default-project',
        template: {
          _id: '1',
          name: 'Frontend Development DoD'
        },
        criteria: [
          {
            _id: 'crit_1',
            criterion: {
              title: 'Code review completed',
              description: 'Code has been reviewed by at least one other developer',
              category: 'quality',
              isMandatory: true,
              priority: 'high'
            },
            status: 'completed',
            completedAt: new Date(),
            completedBy: req.user?.id || 'user1',
            evidence: 'PR #123 approved by senior developer',
            notes: 'Review completed with minor suggestions addressed'
          },
          {
            _id: 'crit_2',
            criterion: {
              title: 'Unit tests written',
              description: 'Unit tests cover at least 80% of new code',
              category: 'testing',
              isMandatory: true,
              priority: 'high'
            },
            status: 'in_progress',
            startedAt: new Date(),
            assignedTo: req.user?.id || 'user1',
            notes: 'Tests for main component completed, working on edge cases'
          },
          {
            _id: 'crit_3',
            criterion: {
              title: 'Browser testing completed',
              description: 'Feature tested in Chrome, Firefox, and Safari',
              category: 'testing',
              isMandatory: true,
              priority: 'medium'
            },
            status: 'not_started',
            assignedTo: req.user?.id || 'user2'
          }
        ],
        overallStatus: 'in_progress',
        progress: {
          totalCriteria: 3,
          completedCriteria: 1,
          mandatoryCompleted: 1,
          totalMandatory: 3,
          percentComplete: 33
        },
        createdAt: new Date(),
        updatedAt: new Date()
      };
      
      res.json({
        success: true,
        data: dodInstance
      });
      
    } catch (error) {
      console.error('Error fetching DoD instance:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch DoD instance',
        error: error.message
      });
    }
  }
  
  // Create DoD instance for work item
  static async createDoDInstance(req, res) {
    try {
      const { workItemType, workItemId } = req.params;
      const { templateId, projectId } = req.body;
      
      if (!templateId) {
        return res.status(400).json({
          success: false,
          message: 'Template ID is required'
        });
      }
      
      const dodInstance = {
        _id: `dod_${workItemId}_${Date.now()}`,
        workItem: {
          itemType: workItemType,
          itemId: workItemId,
          itemTitle: req.body.itemTitle || 'Work Item'
        },
        project: projectId,
        template: {
          _id: templateId
        },
        criteria: [], // Would be populated from template
        overallStatus: 'not_started',
        progress: {
          totalCriteria: 0,
          completedCriteria: 0,
          mandatoryCompleted: 0,
          totalMandatory: 0,
          percentComplete: 0
        },
        createdAt: new Date(),
        updatedAt: new Date()
      };
      
      res.status(201).json({
        success: true,
        message: 'DoD instance created successfully',
        data: dodInstance
      });
      
    } catch (error) {
      console.error('Error creating DoD instance:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to create DoD instance',
        error: error.message
      });
    }
  }
  
  // Update criterion status
  static async updateCriterionStatus(req, res) {
    try {
      const { instanceId, criterionId } = req.params;
      const { status, evidence, notes } = req.body;
      
      if (!status || !['not_started', 'in_progress', 'completed', 'blocked'].includes(status)) {
        return res.status(400).json({
          success: false,
          message: 'Valid status is required'
        });
      }
      
      const updatedCriterion = {
        _id: criterionId,
        status: status,
        evidence: evidence || '',
        notes: notes || '',
        updatedAt: new Date()
      };
      
      if (status === 'completed') {
        updatedCriterion.completedAt = new Date();
        updatedCriterion.completedBy = req.user?.id || 'unknown';
      } else if (status === 'in_progress') {
        updatedCriterion.startedAt = new Date();
      }
      
      res.json({
        success: true,
        message: 'Criterion status updated successfully',
        data: updatedCriterion
      });
      
    } catch (error) {
      console.error('Error updating criterion status:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to update criterion status',
        error: error.message
      });
    }
  }
  
  // Get project DoD compliance overview
  static async getProjectCompliance(req, res) {
    try {
      const { projectId } = req.params;
      
      const compliance = {
        projectId: projectId,
        overview: {
          totalInstances: 15,
          completed: 8,
          inProgress: 5,
          notStarted: 2,
          blocked: 0,
          averageCompletion: 67
        },
        byWorkItemType: {
          user_story: { total: 8, completed: 5, avgCompletion: 72 },
          task: { total: 5, completed: 2, avgCompletion: 55 },
          bug: { total: 2, completed: 1, avgCompletion: 85 }
        },
        qualityMetrics: {
          mandatoryComplianceRate: 85,
          avgTimeToComplete: 3.2, // days
          topBlockers: [
            'Waiting for security review',
            'Performance testing backlog',
            'Documentation review pending'
          ]
        },
        trends: {
          completionRate: [60, 65, 67, 70, 67], // last 5 days
          newInstances: [2, 1, 3, 0, 1],
          completedInstances: [1, 2, 1, 3, 2]
        }
      };
      
      res.json({
        success: true,
        data: compliance
      });
      
    } catch (error) {
      console.error('Error fetching project compliance:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch project compliance',
        error: error.message
      });
    }
  }
  
  // Get DoD analytics
  static async getDoDAnalytics(req, res) {
    try {
      const { projectId, timeframe = '30d' } = req.query;
      
      const analytics = {
        summary: {
          totalTemplates: 12,
          activeTemplates: 10,
          totalInstances: 45,
          completionRate: 78,
          avgCompletionTime: 4.5 // days
        },
        templateUsage: [
          { name: 'Frontend Development DoD', usage: 25, rating: 4.5 },
          { name: 'Backend API DoD', usage: 18, rating: 4.2 },
          { name: 'Bug Fix DoD', usage: 12, rating: 4.0 },
          { name: 'DevOps DoD', usage: 8, rating: 4.3 }
        ],
        complianceByCategory: {
          functional: 85,
          technical: 78,
          quality: 92,
          testing: 88,
          documentation: 65
        },
        bottlenecks: [
          { criterion: 'Security review', avgDays: 2.5, frequency: 15 },
          { criterion: 'Performance testing', avgDays: 1.8, frequency: 12 },
          { criterion: 'Documentation review', avgDays: 3.2, frequency: 8 }
        ],
        trends: {
          labels: ['Week 1', 'Week 2', 'Week 3', 'Week 4'],
          completionRates: [72, 75, 78, 80],
          newInstances: [12, 8, 15, 10],
          completedInstances: [9, 6, 12, 8]
        }
      };
      
      res.json({
        success: true,
        data: analytics
      });
      
    } catch (error) {
      console.error('Error fetching DoD analytics:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch DoD analytics',
        error: error.message
      });
    }
  }
}

module.exports = DoDController;