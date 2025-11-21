const express = require('express');
const router = express.Router({ mergeParams: true });
const authMiddleware = require('../middleware/authMiddleware');
const Sprint = require('../models/sprint');

const auth = authMiddleware.authMiddleware;

/**
 * Add or update sprint retrospective
 * POST /api/projects/:projectId/sprints/:sprintId/retrospective
 */
router.post('/', auth, async (req, res) => {
  try {
    const { sprintId } = req.params;
    const { whatWentWell, whatNeedsImprovement, actionItems } = req.body;

    // Only Scrum Masters and Team Leads can conduct retrospectives
    const allowedRoles = ['scrum_master', 'team_lead', 'admin'];
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ 
        status: 'error', 
        message: 'Only Scrum Master or Team Lead can conduct retrospectives' 
      });
    }

    const sprint = await Sprint.findById(sprintId);
    if (!sprint) {
      return res.status(404).json({ 
        status: 'error', 
        message: 'Sprint not found' 
      });
    }

    const retrospectiveData = {
      conductedAt: new Date(),
      conductedBy: req.user.id,
      whatWentWell: whatWentWell || [],
      whatNeedsImprovement: whatNeedsImprovement || [],
      actionItems: (actionItems || []).map(action => ({
        description: action.description,
        assignedTo: action.assignedTo,
        dueDate: action.dueDate ? new Date(action.dueDate) : null,
        isCompleted: action.isCompleted || false
      }))
    };

    await sprint.addRetrospective(retrospectiveData);

    res.json({
      status: 'success',
      message: 'Sprint retrospective saved successfully',
      data: retrospectiveData
    });

  } catch (error) {
    console.error('Error saving sprint retrospective:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to save sprint retrospective',
      error: error.message
    });
  }
});

/**
 * Get sprint retrospective
 * GET /api/projects/:projectId/sprints/:sprintId/retrospective
 */
router.get('/', auth, async (req, res) => {
  try {
    const { sprintId } = req.params;

    const sprint = await Sprint.findById(sprintId)
      .populate('retrospective.conductedBy', 'name email')
      .populate('retrospective.actionItems.assignedTo', 'name email');
      
    if (!sprint) {
      return res.status(404).json({ 
        status: 'error', 
        message: 'Sprint not found' 
      });
    }

    res.json({
      status: 'success',
      data: {
        sprintId,
        retrospective: sprint.retrospective || null
      }
    });

  } catch (error) {
    console.error('Error fetching sprint retrospective:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to fetch sprint retrospective',
      error: error.message
    });
  }
});

/**
 * Update action item status
 * PUT /api/projects/:projectId/sprints/:sprintId/retrospective/actions/:actionId
 */
router.put('/actions/:actionId', auth, async (req, res) => {
  try {
    const { sprintId, actionId } = req.params;
    const { isCompleted } = req.body;

    const sprint = await Sprint.findById(sprintId);
    if (!sprint) {
      return res.status(404).json({ 
        status: 'error', 
        message: 'Sprint not found' 
      });
    }

    if (!sprint.retrospective || !sprint.retrospective.actionItems) {
      return res.status(404).json({ 
        status: 'error', 
        message: 'No retrospective found' 
      });
    }

    const actionItem = sprint.retrospective.actionItems.id(actionId);
    if (!actionItem) {
      return res.status(404).json({ 
        status: 'error', 
        message: 'Action item not found' 
      });
    }

    actionItem.isCompleted = isCompleted;
    await sprint.save();

    res.json({
      status: 'success',
      message: 'Action item updated successfully',
      data: actionItem
    });

  } catch (error) {
    console.error('Error updating action item:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to update action item',
      error: error.message
    });
  }
});

module.exports = router;