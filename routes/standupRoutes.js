const express = require('express');
const router = express.Router({ mergeParams: true });
const authMiddleware = require('../middleware/authMiddleware');
const Sprint = require('../models/sprint');
const User = require('../models/user');

const auth = authMiddleware.authMiddleware;

/**
 * Add or update daily standup for a user
 * POST /api/projects/:projectId/sprints/:sprintId/standups
 */
router.post('/', auth, async (req, res) => {
  try {
    const { sprintId } = req.params;
    const { 
      whatIDidYesterday, 
      whatIWillDoToday, 
      impediments, 
      feelingToday,
      userId,
      date
    } = req.body;

    // Use authenticated user ID if not provided or not authorized to submit for others
    const submitterUserId = userId || req.user.id;
    const privilegedRoles = ['scrum_master', 'team_lead', 'admin'];
    if (userId && userId !== req.user.id && !privilegedRoles.includes(req.user.role)) {
      return res.status(403).json({ 
        status: 'error', 
        message: 'Not authorized to submit standup for other users' 
      });
    }

    const sprint = await Sprint.findById(sprintId);
    if (!sprint) {
      return res.status(404).json({ 
        status: 'error', 
        message: 'Sprint not found' 
      });
    }

    // Get user info for the update
    const user = await User.findById(submitterUserId).select('name email');
    if (!user) {
      return res.status(404).json({ 
        status: 'error', 
        message: 'User not found' 
      });
    }

    const standupData = {
      userId: submitterUserId,
      userName: user.name,
      whatIDidYesterday,
      whatIWillDoToday,
      impediments: impediments || '',
      feelingToday: feelingToday || 'good',
      submittedAt: new Date()
    };

    await sprint.addDailyStandup(standupData);

    res.json({
      status: 'success',
      message: 'Daily standup submitted successfully',
      data: standupData
    });

  } catch (error) {
    console.error('Error adding daily standup:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to submit daily standup',
      error: error.message
    });
  }
});

/**
 * Get daily standups for a specific date
 * GET /api/projects/:projectId/sprints/:sprintId/standups?date=YYYY-MM-DD
 */
router.get('/', auth, async (req, res) => {
  try {
    const { sprintId } = req.params;
    const { date } = req.query;

    const sprint = await Sprint.findById(sprintId);
    if (!sprint) {
      return res.status(404).json({ 
        status: 'error', 
        message: 'Sprint not found' 
      });
    }

    let targetDate = new Date();
    if (date) {
      targetDate = new Date(date);
    }
    targetDate.setHours(0, 0, 0, 0);

    // Find standup for the specified date
    const standup = sprint.dailyStandups.find(s => {
      const standupDate = new Date(s.date);
      standupDate.setHours(0, 0, 0, 0);
      return standupDate.getTime() === targetDate.getTime();
    });

    res.json({
      status: 'success',
      data: {
        date: targetDate.toISOString().split('T')[0],
        updates: standup ? standup.updates : []
      }
    });

  } catch (error) {
    console.error('Error fetching daily standups:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to fetch daily standups',
      error: error.message
    });
  }
});

/**
 * Get all standups for a sprint (summary view)
 * GET /api/projects/:projectId/sprints/:sprintId/standups/all
 */
router.get('/all', auth, async (req, res) => {
  try {
    const { sprintId } = req.params;

    const sprint = await Sprint.findById(sprintId);
    if (!sprint) {
      return res.status(404).json({ 
        status: 'error', 
        message: 'Sprint not found' 
      });
    }

    // Sort standups by date (most recent first)
    const sortedStandups = sprint.dailyStandups
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .map(standup => ({
        date: standup.date,
        participantCount: standup.updates.length,
        updates: standup.updates.map(update => ({
          userId: update.userId,
          userName: update.userName,
          feelingToday: update.feelingToday,
          hasImpediments: Boolean(update.impediments && update.impediments.trim()),
          submittedAt: update.submittedAt
        }))
      }));

    res.json({
      status: 'success',
      data: {
        sprintId,
        standups: sortedStandups
      }
    });

  } catch (error) {
    console.error('Error fetching sprint standups:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to fetch sprint standups',
      error: error.message
    });
  }
});

module.exports = router;