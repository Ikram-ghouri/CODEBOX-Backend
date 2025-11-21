// analytics.controller.js
const Task = require('../models/task');
const Project = require('../models/project');
const User = require('../models/user');
const Sprint = require('../models/sprint');
const mongoose = require('mongoose');

/**
 * Analytics Controller
 * Handles all analytics and reporting endpoints with optimized queries and error handling
 */

// ==================== UTILITY FUNCTIONS ====================

/**
 * Validate MongoDB ObjectId
 * @param {string} id - The ID to validate
 * @returns {boolean} - True if valid ObjectId
 */
const isValidObjectId = (id) => {
  return mongoose.Types.ObjectId.isValid(id);
};

/**
 * Convert string to ObjectId safely
 * @param {string} id - The ID to convert
 * @returns {ObjectId} - Mongoose ObjectId
 */
const toObjectId = (id) => {
  try {
    return mongoose.Types.ObjectId(id);
  } catch (err) {
    return null;
  }
};

/**
 * Validate date range with comprehensive checks
 * @param {string} startDate - Start date string
 * @param {string} endDate - End date string
 * @returns {Object} - Validation result with parsed dates
 */
const validateDateRange = (startDate, endDate) => {
  // If no dates provided, return valid
  if (!startDate && !endDate) {
    return { valid: true };
  }

  // Check if both dates are provided
  if (startDate && !endDate) {
    return { valid: false, error: 'End date is required when start date is provided' };
  }

  if (!startDate && endDate) {
    return { valid: false, error: 'Start date is required when end date is provided' };
  }

  // Parse dates
  const start = new Date(startDate);
  const end = new Date(endDate);

  // Validate date formats
  if (isNaN(start.getTime())) {
    return { valid: false, error: 'Invalid start date format. Use ISO 8601 format (YYYY-MM-DD)' };
  }

  if (isNaN(end.getTime())) {
    return { valid: false, error: 'Invalid end date format. Use ISO 8601 format (YYYY-MM-DD)' };
  }

  // Check date range logic
  if (start > end) {
    return { valid: false, error: 'Start date must be before or equal to end date' };
  }

  // Check if dates are not in the future
  const now = new Date();
  if (end > now) {
    return { valid: false, error: 'End date cannot be in the future' };
  }

  // Set end date to end of day for inclusive range
  end.setHours(23, 59, 59, 999);

  return { valid: true, start, end };
};

/**
 * Check if user has access to project
 * @param {Object} project - Project document
 * @param {string} userId - User ID
 * @param {string} userRole - User role
 * @returns {boolean} - True if user has access
 */
const hasProjectAccess = (project, userId, userRole) => {
  if (!project) return false;
  if (userRole === 'admin') return true;

  const isOwner = project.owner && project.owner.toString() === userId;
  const isTeamMember = Array.isArray(project.team) && project.team.some(member => member.toString() === userId);

  return isOwner || isTeamMember;
};

/**
 * Build date filter for queries
 * @param {Date} start - Start date
 * @param {Date} end - End date
 * @returns {Object} - MongoDB date filter
 */
const buildDateFilter = (start, end) => {
  if (!start || !end) return {};

  return {
    createdAt: {
      $gte: start,
      $lte: end
    }
  };
};

/**
 * Calculate percentage safely
 * @param {number} value - Numerator
 * @param {number} total - Denominator
 * @param {number} decimals - Decimal places (default: 2)
 * @returns {number} - Calculated percentage
 */
const calculatePercentage = (value, total, decimals = 2) => {
  if (!total || total === 0) return 0;
  const percentage = (value / total) * 100;
  return Math.round(percentage * Math.pow(10, decimals)) / Math.pow(10, decimals);
};

/**
 * Standard error response
 * @param {Response} res - Express response object
 * @param {number} statusCode - HTTP status code
 * @param {string} message - Error message
 * @param {Error} error - Error object (optional)
 */
const sendErrorResponse = (res, statusCode, message, error = null) => {
  const response = {
    success: false,
    message,
    timestamp: new Date().toISOString()
  };

  if (error && process.env.NODE_ENV === 'development') {
    response.error = {
      message: error.message,
      stack: error.stack
    };
  }

  return res.status(statusCode).json(response);
};

/**
 * Standard success response
 * @param {Response} res - Express response object
 * @param {Object} data - Response data
 * @param {string} message - Success message (optional)
 */
const sendSuccessResponse = (res, data, message = null) => {
  const response = {
    success: true,
    data,
    timestamp: new Date().toISOString()
  };

  if (message) {
    response.message = message;
  }

  return res.json(response);
};
// ==================== ANALYTICS ENDPOINTS ====================

/**
 * Get comprehensive project analytics
 * @route GET /api/analytics/projects/:projectId
 * @access Private - Team Manager+
 */
exports.getProjectAnalytics = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { startDate, endDate } = req.query;

    // Validate project ID
    if (!isValidObjectId(projectId)) {
      return sendErrorResponse(res, 400, 'Invalid project ID format');
    }

    // Validate date range
    const dateValidation = validateDateRange(startDate, endDate);
    if (!dateValidation.valid) {
      return sendErrorResponse(res, 400, dateValidation.error);
    }

    // Find project with minimal fields first
    const project = await Project.findById(projectId)
      .select('title description owner team')
      .lean();

    if (!project) {
      return sendErrorResponse(res, 404, 'Project not found');
    }

    // Check access permissions
    if (!hasProjectAccess(project, req.user.id, req.user.role)) {
      return sendErrorResponse(res, 403, 'Access denied to this project');
    }

    // Build date filter
    const dateFilter = buildDateFilter(dateValidation.start, dateValidation.end);

    // Parallel execution of all analytics queries for better performance
    const [
      taskStats,
      priorityStats,
      teamPerformance,
      velocityData,
      overdueTasks
    ] = await Promise.all([
      // Task statistics by status
      Task.aggregate([
        {
          $match: {
            project: toObjectId(projectId),
            ...dateFilter
          }
        },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            totalStoryPoints: { $sum: { $ifNull: ['$storyPoints', 0] } },
            totalEstimatedHours: { $sum: { $ifNull: ['$estimatedHours', 0] } },
            totalActualHours: { $sum: { $ifNull: ['$actualHours', 0] } }
          }
        },
        { $sort: { _id: 1 } }
      ]),

      // Priority distribution
      Task.aggregate([
        {
          $match: {
            project: toObjectId(projectId),
            ...dateFilter
          }
        },
        {
          $group: {
            _id: '$priority',
            count: { $sum: 1 }
          }
        },
        { $sort: { _id: 1 } }
      ]),

      // Team performance metrics
      Task.aggregate([
        {
          $match: {
            project: toObjectId(projectId),
            ...dateFilter,
            assignedTo: { $exists: true, $ne: null }
          }
        },
        {
          $group: {
            _id: '$assignedTo',
            totalTasks: { $sum: 1 },
            completedTasks: {
              $sum: { $cond: [{ $eq: ['$status', 'done'] }, 1, 0] }
            },
            inProgressTasks: {
              $sum: { $cond: [{ $eq: ['$status', 'in-progress'] }, 1, 0] }
            },
            totalStoryPoints: { $sum: { $ifNull: ['$storyPoints', 0] } },
            completedStoryPoints: {
              $sum: {
                $cond: [
                  { $eq: ['$status', 'done'] },
                  { $ifNull: ['$storyPoints', 0] },
                  0
                ]
              }
            },
            totalEstimatedHours: { $sum: { $ifNull: ['$estimatedHours', 0] } },
            totalActualHours: { $sum: { $ifNull: ['$actualHours', 0] } }
          }
        },
        {
          $lookup: {
            from: 'users',
            localField: '_id',
            foreignField: '_id',
            as: 'user'
          }
        },
        { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } },
        {
          $addFields: {
            completionRate: {
              $cond: [
                { $gt: ['$totalTasks', 0] },
                { $multiply: [{ $divide: ['$completedTasks', '$totalTasks'] }, 100] },
                0
              ]
            },
            efficiency: {
              $cond: [
                { $and: [
                  { $gt: ['$totalEstimatedHours', 0] },
                  { $gt: ['$totalActualHours', 0] }
                ]},
                { $multiply: [{ $divide: ['$totalEstimatedHours', '$totalActualHours'] }, 100] },
                100
              ]
            },
            productivityScore: {
              $cond: [
                { $gt: ['$totalTasks', 0] },
                {
                  $add: [
                    { $multiply: [{ $divide: ['$completedTasks', '$totalTasks'] }, 50] },
                    { $multiply: [{ $divide: ['$completedStoryPoints', { $add: ['$totalStoryPoints', 1] }] }, 50] }
                  ]
                },
                0
              ]
            }
          }
        },
        {
          $project: {
            userId: '$_id',
            userName: '$user.name',
            userEmail: '$user.email',
            userRole: '$user.role',
            totalTasks: 1,
            completedTasks: 1,
            inProgressTasks: 1,
            totalStoryPoints: 1,
            completedStoryPoints: 1,
            totalEstimatedHours: 1,
            totalActualHours: 1,
            completionRate: { $round: ['$completionRate', 2] },
            efficiency: { $round: ['$efficiency', 2] },
            productivityScore: { $round: ['$productivityScore', 2] },
            _id: 0
          }
        },
        { $sort: { productivityScore: -1 } }
      ]),

      // Sprint velocity data
      Sprint.aggregate([
        { $match: { project: toObjectId(projectId) } },
        {
          $lookup: {
            from: 'tasks',
            localField: '_id',
            foreignField: 'sprint',
            as: 'tasks'
          }
        },
        {
          $project: {
            name: 1,
            startDate: 1,
            endDate: 1,
            status: 1,
            plannedStoryPoints: {
              $sum: {
                $map: {
                  input: '$tasks',
                  as: 'task',
                  in: { $ifNull: ['$$task.storyPoints', 0] }
                }
              }
            },
            completedStoryPoints: {
              $sum: {
                $map: {
                  input: {
                    $filter: {
                      input: '$tasks',
                      cond: { $eq: ['$$this.status', 'done'] }
                    }
                  },
                  as: 'task',
                  in: { $ifNull: ['$$task.storyPoints', 0] }
                }
              }
            },
            totalTasks: { $size: '$tasks' },
            completedTasks: {
              $size: {
                $filter: {
                  input: '$tasks',
                  cond: { $eq: ['$$this.status', 'done'] }
                }
              }
            }
          }
        },
        {
          $addFields: {
            velocity: '$completedStoryPoints',
            commitmentReliability: {
              $cond: [
                { $gt: ['$plannedStoryPoints', 0] },
                {
                  $multiply: [
                    { $divide: ['$completedStoryPoints', '$plannedStoryPoints'] },
                    100
                  ]
                },
                0
              ]
            }
          }
        },
        { $sort: { startDate: 1 } }
      ]),

      // Overdue tasks
      Task.find({
        project: projectId,
        dueDate: { $lt: new Date() },
        status: { $nin: ['done', 'cancelled'] }
      })
        .populate('assignedTo', 'name email')
        .select('title priority dueDate status assignedTo storyPoints')
        .sort({ dueDate: 1 })
        .lean()
    ]);

    // Calculate comprehensive summary
    const summary = {
      totalTasks: taskStats.reduce((sum, stat) => sum + stat.count, 0),
      totalStoryPoints: taskStats.reduce((sum, stat) => sum + (stat.totalStoryPoints || 0), 0),
      totalEstimatedHours: taskStats.reduce((sum, stat) => sum + (stat.totalEstimatedHours || 0), 0),
      totalActualHours: taskStats.reduce((sum, stat) => sum + (stat.totalActualHours || 0), 0),
      completionRate: 0,
      averageVelocity: 0,
      predictedVelocity: 0,
      estimationAccuracy: 0,
      overdueTasksCount: overdueTasks.length
    };

    // Calculate completion rate
    const doneTasks = taskStats.find(s => s._id === 'done');
    if (summary.totalTasks > 0) {
      summary.completionRate = calculatePercentage(doneTasks?.count || 0, summary.totalTasks);
    }

    // Calculate average and predicted velocity
    if (velocityData.length > 0) {
      const completedSprints = velocityData.filter(s => s.status === 'completed');
      if (completedSprints.length > 0) {
        const totalVelocity = completedSprints.reduce((sum, sprint) =>
          sum + (sprint.completedStoryPoints || 0), 0
        );
        summary.averageVelocity = Math.round(totalVelocity / completedSprints.length);

        // Predicted velocity based on last 3 sprints
        const recentSprints = completedSprints.slice(-3);
        if (recentSprints.length > 0) {
          const recentVelocity = recentSprints.reduce((sum, sprint) =>
            sum + (sprint.completedStoryPoints || 0), 0
          );
          summary.predictedVelocity = Math.round(recentVelocity / recentSprints.length);
        }
      }
    }

    // Calculate estimation accuracy
    if (summary.totalEstimatedHours > 0 && summary.totalActualHours > 0) {
      summary.estimationAccuracy = calculatePercentage(
        Math.min(summary.totalEstimatedHours, summary.totalActualHours),
        Math.max(summary.totalEstimatedHours, summary.totalActualHours)
      );
    }

    // Task distribution by status
    const taskDistribution = {};
    ['todo', 'in-progress', 'review', 'done', 'blocked'].forEach(status => {
      const stat = taskStats.find(s => s._id === status);
      taskDistribution[status] = {
        count: stat?.count || 0,
        percentage: summary.totalTasks > 0 ?
          calculatePercentage(stat?.count || 0, summary.totalTasks) : 0
      };
    });

    console.log(`[ANALYTICS] Project analytics generated for project ${projectId} by user ${req.user.id}`);

    return sendSuccessResponse(res, {
      project: {
        id: project._id,
        title: project.title,
        description: project.description
      },
      taskStats,
      taskDistribution,
      priorityStats,
      teamPerformance,
      velocityData,
      overdueTasks: {
        count: overdueTasks.length,
        tasks: overdueTasks
      },
      summary,
      dateRange: dateValidation.start ? {
        start: dateValidation.start,
        end: dateValidation.end
      } : null
    });

  } catch (error) {
    console.error('[ANALYTICS] Error getting project analytics:', error);
    return sendErrorResponse(res, 500, 'Failed to retrieve project analytics', error);
  }
};
/**
 * Get team performance analytics
 * @route GET /api/analytics/team-performance
 * @access Private - Team Manager+
 */
exports.getTeamPerformance = async (req, res) => {
  try {
    const { startDate, endDate, sortBy = 'completedStoryPoints' } = req.query;

    // Validate date range
    const dateValidation = validateDateRange(startDate, endDate);
    if (!dateValidation.valid) {
      return sendErrorResponse(res, 400, dateValidation.error);
    }

    const dateFilter = buildDateFilter(dateValidation.start, dateValidation.end);

    // Validate sort field
    const validSortFields = ['completedStoryPoints', 'completionRate', 'efficiency', 'totalTasks'];
    const sortField = validSortFields.includes(sortBy) ? sortBy : 'completedStoryPoints';

    const teamStats = await User.aggregate([
      {
        $match: {
          role: {
            $in: ['team_member', 'team_lead', 'scrum_master', 'developer', 'tester', 'designer']
          }
        }
      },
      {
        $lookup: {
          from: 'tasks',
          let: { userId: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: { $eq: ['$assignedTo', '$$userId'] },
                ...dateFilter
              }
            }
          ],
          as: 'tasks'
        }
      },
      {
        $project: {
          name: 1,
          email: 1,
          role: 1,
          skills: 1,
          experience: 1,
          avatar: 1,
          totalTasks: { $size: '$tasks' },
          completedTasks: {
            $size: {
              $filter: {
                input: '$tasks',
                cond: { $eq: ['$$this.status', 'done'] }
              }
            }
          },
          inProgressTasks: {
            $size: {
              $filter: {
                input: '$tasks',
                cond: { $eq: ['$$this.status', 'in-progress'] }
              }
            }
          },
          todoTasks: {
            $size: {
              $filter: {
                input: '$tasks',
                cond: { $eq: ['$$this.status', 'todo'] }
              }
            }
          },
          blockedTasks: {
            $size: {
              $filter: {
                input: '$tasks',
                cond: { $eq: ['$$this.status', 'blocked'] }
              }
            }
          },
          totalStoryPoints: {
            $sum: {
              $map: {
                input: '$tasks',
                as: 'task',
                in: { $ifNull: ['$$task.storyPoints', 0] }
              }
            }
          },
          completedStoryPoints: {
            $sum: {
              $map: {
                input: {
                  $filter: {
                    input: '$tasks',
                    cond: { $eq: ['$$this.status', 'done'] }
                  }
                },
                as: 'task',
                in: { $ifNull: ['$$task.storyPoints', 0] }
              }
            }
          },
          totalEstimatedHours: {
            $sum: {
              $map: {
                input: '$tasks',
                as: 'task',
                in: { $ifNull: ['$$task.estimatedHours', 0] }
              }
            }
          },
          totalActualHours: {
            $sum: {
              $map: {
                input: '$tasks',
                as: 'task',
                in: { $ifNull: ['$$task.actualHours', 0] }
              }
            }
          },
          averageTaskCompletionTime: {
            $avg: {
              $map: {
                input: {
                  $filter: {
                    input: '$tasks',
                    cond: {
                      $and: [
                        { $eq: ['$$this.status', 'done'] },
                        { $ne: ['$$this.completedDate', null] },
                        { $ne: ['$$this.createdAt', null] }
                      ]
                    }
                  }
                },
                as: 'task',
                in: {
                  $divide: [
                    { $subtract: ['$$task.completedDate', '$$task.createdAt'] },
                    1000 * 60 * 60 * 24
                  ]
                }
              }
            }
          }
        }
      },
      {
        $addFields: {
          completionRate: {
            $cond: [
              { $gt: ['$totalTasks', 0] },
              { $round: [{ $multiply: [{ $divide: ['$completedTasks', '$totalTasks'] }, 100] }, 2] },
              0
            ]
          },
          efficiency: {
            $cond: [
              { $and: [{ $gt: ['$totalEstimatedHours', 0] }, { $gt: ['$totalActualHours', 0] }] },
              { $round: [{ $multiply: [{ $divide: ['$totalEstimatedHours', '$totalActualHours'] }, 100] }, 2] },
              100
            ]
          },
          averageTaskCompletionTime: {
            $round: [{ $ifNull: ['$averageTaskCompletionTime', 0] }, 1]
          },
          workload: {
            $cond: [
              { $gt: ['$totalTasks', 0] },
              {
                $cond: [
                  { $gte: [{ $add: ['$inProgressTasks', '$todoTasks'] }, 10] },
                  'high',
                  {
                    $cond: [
                      { $gte: [{ $add: ['$inProgressTasks', '$todoTasks'] }, 5] },
                      'medium',
                      'low'
                    ]
                  }
                ]
              },
              'none'
            ]
          }
        }
      },
      { $sort: { [sortField]: -1 } }
    ]);

    // Calculate team summary
    const teamSummary = {
      totalMembers: teamStats.length,
      activeMembers: teamStats.filter(m => m.totalTasks > 0).length,
      totalTasks: teamStats.reduce((sum, m) => sum + m.totalTasks, 0),
      totalCompletedTasks: teamStats.reduce((sum, m) => sum + m.completedTasks, 0),
      totalStoryPoints: teamStats.reduce((sum, m) => sum + m.totalStoryPoints, 0),
      totalCompletedStoryPoints: teamStats.reduce((sum, m) => sum + m.completedStoryPoints, 0),
      averageCompletionRate: 0,
      averageEfficiency: 0,
      topPerformer: null,
      workloadDistribution: {
        high: 0,
        medium: 0,
        low: 0,
        none: 0
      }
    };

    if (teamStats.length > 0) {
      const totalCompletionRate = teamStats.reduce((sum, m) => sum + m.completionRate, 0);
      const totalEfficiency = teamStats.reduce((sum, m) => sum + m.efficiency, 0);

      teamSummary.averageCompletionRate = calculatePercentage(totalCompletionRate, teamStats.length * 100);
      teamSummary.averageEfficiency = calculatePercentage(totalEfficiency, teamStats.length * 100);

      // Find top performer
      if (teamStats[0]?.totalTasks > 0) {
        teamSummary.topPerformer = {
          name: teamStats[0].name,
          completedStoryPoints: teamStats[0].completedStoryPoints,
          completionRate: teamStats[0].completionRate
        };
      }

      // Calculate workload distribution
      teamStats.forEach(member => {
        // normalize workload keys
        const key = ['high', 'medium', 'low', 'none'].includes(member.workload) ? member.workload : 'none';
        teamSummary.workloadDistribution[key]++;
      });
    }

    console.log(`[ANALYTICS] Team performance analytics generated for ${teamStats.length} members`);

    return sendSuccessResponse(res, {
      teamStats,
      teamSummary,
      dateRange: dateValidation.start ? {
        start: dateValidation.start,
        end: dateValidation.end
      } : null
    });

  } catch (error) {
    console.error('[ANALYTICS] Error getting team performance:', error);
    return sendErrorResponse(res, 500, 'Failed to retrieve team performance analytics', error);
  }
};

/**
 * Get sprint metrics for a project
 * @route GET /api/analytics/sprints/:projectId
 * @access Private - Team Manager+
 */
exports.getSprintMetrics = async (req, res) => {
  try {
    const { projectId } = req.params;

    // Validate project ID
    if (!isValidObjectId(projectId)) {
      return sendErrorResponse(res, 400, 'Invalid project ID format');
    }

    // Verify project exists and user has access
    const project = await Project.findById(projectId)
      .select('title owner team')
      .lean();

    if (!project) {
      return sendErrorResponse(res, 404, 'Project not found');
    }

    if (!hasProjectAccess(project, req.user.id, req.user.role)) {
      return sendErrorResponse(res, 403, 'Access denied to this project');
    }

    const now = new Date();

    const sprintMetrics = await Sprint.aggregate([
      { $match: { project: toObjectId(projectId) } },
      {
        $lookup: {
          from: 'tasks',
          localField: '_id',
          foreignField: 'sprint',
          as: 'tasks'
        }
      },
      {
        $project: {
          name: 1,
          goal: 1,
          startDate: 1,
          endDate: 1,
          status: 1,
          totalTasks: { $size: '$tasks' },
          completedTasks: {
            $size: {
              $filter: {
                input: '$tasks',
                cond: { $eq: ['$$this.status', 'done'] }
              }
            }
          },
          inProgressTasks: {
            $size: {
              $filter: {
                input: '$tasks',
                cond: { $eq: ['$$this.status', 'in-progress'] }
              }
            }
          },
          blockedTasks: {
            $size: {
              $filter: {
                input: '$tasks',
                cond: { $eq: ['$$this.status', 'blocked'] }
              }
            }
          },
          totalStoryPoints: {
            $sum: {
              $map: {
                input: '$tasks',
                as: 'task',
                in: { $ifNull: ['$$task.storyPoints', 0] }
              }
            }
          },
          completedStoryPoints: {
            $sum: {
              $map: {
                input: {
                  $filter: {
                    input: '$tasks',
                    cond: { $eq: ['$$this.status', 'done'] }
                  }
                },
                as: 'task',
                in: { $ifNull: ['$$task.storyPoints', 0] }
              }
            }
          },
          totalEstimatedHours: {
            $sum: {
              $map: {
                input: '$tasks',
                as: 'task',
                in: { $ifNull: ['$$task.estimatedHours', 0] }
              }
            }
          },
          totalActualHours: {
            $sum: {
              $map: {
                input: '$tasks',
                as: 'task',
                in: { $ifNull: ['$$task.actualHours', 0] }
              }
            }
          }
        }
      },
      {
        $addFields: {
          completionRate: {
            $cond: [
              { $gt: ['$totalTasks', 0] },
              { $round: [{ $multiply: [{ $divide: ['$completedTasks', '$totalTasks'] }, 100] }, 2] },
              0
            ]
          },
          velocity: '$completedStoryPoints',
          commitmentReliability: {
            $cond: [
              { $gt: ['$totalStoryPoints', 0] },
              {
                $round: [
                  { $multiply: [{ $divide: ['$completedStoryPoints', '$totalStoryPoints'] }, 100] },
                  2
                ]
              },
              0
            ]
          },
          isActive: {
            $and: [
              { $lte: ['$startDate', now] },
              { $gte: ['$endDate', now] },
              { $ne: ['$status', 'completed'] }
            ]
          },
          daysRemaining: {
            $cond: [
              { $gte: ['$endDate', now] },
              {
                $round: [
                  {
                    $divide: [
                      { $subtract: ['$endDate', now] },
                      1000 * 60 * 60 * 24
                    ]
                  },
                  1
                ]
              },
              0
            ]
          }
        }
      },
      {
        $project: {
          name: 1,
          goal: 1,
          startDate: 1,
          endDate: 1,
          status: 1,
          totalTasks: 1,
          completedTasks: 1,
          inProgressTasks: 1,
          blockedTasks: 1,
          totalStoryPoints: 1,
          completedStoryPoints: 1,
          totalEstimatedHours: 1,
          totalActualHours: 1,
          completionRate: 1,
          velocity: 1,
          commitmentReliability: 1,
          isActive: 1,
          daysRemaining: 1
        }
      },
      { $sort: { startDate: 1 } }
    ]);

    // ==================== SUMMARY ====================

    const summary = {
      totalSprints: sprintMetrics.length,
      completedSprints: sprintMetrics.filter(s => s.status === 'completed').length,
      activeSprints: sprintMetrics.filter(s => s.isActive).length,
      averageVelocity: 0,
      averageCommitmentReliability: 0,
      overallCompletionRate: 0
    };

    if (sprintMetrics.length > 0) {
      const completed = sprintMetrics.filter(s => s.status === 'completed');
      if (completed.length > 0) {
        summary.averageVelocity = Math.round(
          completed.reduce((sum, s) => sum + (s.velocity || 0), 0) / completed.length
        );
        summary.averageCommitmentReliability = Math.round(
          completed.reduce((sum, s) => sum + (s.commitmentReliability || 0), 0) / completed.length
        );
        summary.overallCompletionRate = Math.round(
          completed.reduce((sum, s) => sum + (s.completionRate || 0), 0) / completed.length
        );
      }
    }

    console.log(`[ANALYTICS] Sprint metrics generated for project ${projectId}`);

    return sendSuccessResponse(res, {
      project: {
        id: project._id,
        title: project.title
      },
      sprintMetrics,
      summary
    });

  } catch (error) {
    console.error('[ANALYTICS] Error getting sprint metrics:', error);
    return sendErrorResponse(res, 500, 'Failed to retrieve sprint metrics', error);
  }
};

/**
 * Get dashboard overview with summary statistics
 * @route GET /api/analytics/dashboard
 * @access Private - Team Manager+
 */
exports.getDashboardOverview = async (req, res) => {
  try {
    const { includeArchived = false, limit = 10 } = req.query;
    const userRole = req.user.role;

    // Define privileged roles that get full dashboard access
    const privilegedRoles = ['admin', 'scrum_master', 'team_lead'];
    const isPrivilegedUser = privilegedRoles.includes(userRole);

    // Build project filter based on user access and role
    const projectFilter = {};
    if (!isPrivilegedUser) {
      // Regular users see projects where they are admin, teamLead, creator or in team
      projectFilter.$or = [
        { admin: req.user.id },
        { teamLead: req.user.id },
        { createdBy: req.user.id },
        { 'team.user': req.user.id },
        // Legacy team shape support
        { team: req.user.id }
      ];
    }
    if (!includeArchived) {
      projectFilter.isArchived = { $ne: true };
    }

    // Get accessible projects
    const projects = await Project.find(projectFilter)
      .select('title status isArchived createdAt updatedAt admin teamLead createdBy team')
      .sort({ updatedAt: -1 })
      .lean();

    const projectIds = projects.map(p => p._id);

    if (isPrivilegedUser) {
      // ==================== PRIVILEGED USER DASHBOARD ====================
      // Full analytics for admins, scrum masters, and team leads
      const [
        projectStats,
        taskStats,
        teamStats,
        recentTasks,
        sprintStats,
        teamPerformance
      ] = await Promise.all([
        // Project status distribution
        Project.aggregate([
          { $match: projectFilter },
          {
            $group: {
              _id: '$status',
              count: { $sum: 1 }
            }
          }
        ]),

        // Overall task statistics
        Task.aggregate([
          { $match: { project: { $in: projectIds } } },
          {
            $group: {
              _id: null,
              totalTasks: { $sum: 1 },
              completedTasks: {
                $sum: { $cond: [{ $eq: ['$status', 'done'] }, 1, 0] }
              },
              inProgressTasks: {
                $sum: { $cond: [{ $eq: ['$status', 'in-progress'] }, 1, 0] }
              },
              todoTasks: {
                $sum: { $cond: [{ $eq: ['$status', 'todo'] }, 1, 0] }
              },
              blockedTasks: {
                $sum: { $cond: [{ $eq: ['$status', 'blocked'] }, 1, 0] }
              },
              totalStoryPoints: { $sum: { $ifNull: ['$storyPoints', 0] } },
              completedStoryPoints: {
                $sum: {
                  $cond: [
                    { $eq: ['$status', 'done'] },
                    { $ifNull: ['$storyPoints', 0] },
                    0
                  ]
                }
              }
            }
          }
        ]),

        // Team member count and active users
        User.aggregate([
          {
            $match: {
              role: {
                $in: ['team_member', 'team_lead', 'scrum_master', 'developer', 'tester', 'designer']
              }
            }
          },
          {
            $lookup: {
              from: 'tasks',
              let: { userId: '$_id' },
              pipeline: [
                {
                  $match: {
                    $expr: { $eq: ['$assignedTo', '$$userId'] },
                    project: { $in: projectIds }
                  }
                }
              ],
              as: 'tasks'
            }
          },
          {
            $project: {
              name: 1,
              role: 1,
              totalTasks: { $size: '$tasks' },
              completedTasks: {
                $size: {
                  $filter: {
                    input: '$tasks',
                    cond: { $eq: ['$$this.status', 'done'] }
                  }
                }
              }
            }
          },
          {
            $group: {
              _id: null,
              totalMembers: { $sum: 1 },
              activeMembers: {
                $sum: { $cond: [{ $gt: ['$totalTasks', 0] }, 1, 0] }
              },
              totalCompletedTasks: { $sum: '$completedTasks' }
            }
          }
        ]),

        // Recent task activities
        Task.find({
          project: { $in: projectIds }
        })
          .populate('assignedTo', 'name')
          .populate('project', 'title')
          .select('title status priority updatedAt assignedTo project')
          .sort({ updatedAt: -1 })
          .limit(parseInt(limit))
          .lean(),

        // Sprint statistics
        Sprint.aggregate([
          { $match: { project: { $in: projectIds } } },
          {
            $group: {
              _id: null,
              totalSprints: { $sum: 1 },
              activeSprints: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $lte: ['$startDate', new Date()] },
                        { $gte: ['$endDate', new Date()] },
                        { $ne: ['$status', 'completed'] }
                      ]
                    },
                    1,
                    0
                  ]
                }
              },
              completedSprints: {
                $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] }
              }
            }
          }
        ]),

        // Team performance overview for privileged users
        User.aggregate([
          {
            $match: {
              role: {
                $in: ['team_member', 'team_lead', 'scrum_master', 'developer', 'tester', 'designer']
              }
            }
          },
          {
            $lookup: {
              from: 'tasks',
              let: { userId: '$_id' },
              pipeline: [
                {
                  $match: {
                    $expr: { $eq: ['$assignedTo', '$$userId'] },
                    project: { $in: projectIds }
                  }
                }
              ],
              as: 'tasks'
            }
          },
          {
            $project: {
              name: 1,
              role: 1,
              totalTasks: { $size: '$tasks' },
              completedTasks: {
                $size: {
                  $filter: {
                    input: '$tasks',
                    cond: { $eq: ['$$this.status', 'done'] }
                  }
                }
              },
              completionRate: {
                $cond: [
                  { $gt: [{ $size: '$tasks' }, 0] },
                  { $round: [{ $multiply: [{ $divide: [{ $size: { $filter: { input: '$tasks', cond: { $eq: ['$$this.status', 'done'] } } } }, { $size: '$tasks' }] }, 100] }, 2] },
                  0
                ]
              }
            }
          },
          { $sort: { completionRate: -1 } },
          { $limit: 5 } // Top 5 performers
        ])
      ]);

      // Calculate dashboard metrics
      const taskSummary = taskStats[0] || {
        totalTasks: 0,
        completedTasks: 0,
        inProgressTasks: 0,
        todoTasks: 0,
        blockedTasks: 0,
        totalStoryPoints: 0,
        completedStoryPoints: 0
      };

      const teamSummary = teamStats[0] || {
        totalMembers: 0,
        activeMembers: 0,
        totalCompletedTasks: 0
      };

      const sprintSummary = sprintStats[0] || {
        totalSprints: 0,
        activeSprints: 0,
        completedSprints: 0
      };

      // Calculate percentages and rates
      const overallCompletionRate = taskSummary.totalTasks > 0
        ? calculatePercentage(taskSummary.completedTasks, taskSummary.totalTasks)
        : 0;

      const projectSummary = {
        totalProjects: projects.length,
        activeProjects: projects.filter(p => p.status === 'active').length,
        archivedProjects: projects.filter(p => p.isArchived).length
      };

      const dashboardSummary = {
        projects: projectSummary,
        tasks: {
          ...taskSummary,
          completionRate: overallCompletionRate
        },
        team: teamSummary,
        sprints: sprintSummary
      };

      console.log(`[ANALYTICS] Full dashboard overview generated for privileged user ${req.user.id} (${userRole})`);

      return sendSuccessResponse(res, {
        dashboardType: 'management',
        userRole: userRole,
        dashboardSummary,
        projectStats,
        recentTasks,
        teamPerformance,
        dateGenerated: new Date().toISOString()
      });

    } else {
      // ==================== REGULAR USER DASHBOARD ====================
      // Personal dashboard for team members, developers, testers, etc.
      const [
        myTasks,
        myProjects,
        personalStats,
        recentActivity
      ] = await Promise.all([
        // User's assigned tasks
        Task.find({
          assignedTo: req.user.id,
          project: { $in: projectIds }
        })
          .populate('project', 'title')
          .select('title status priority dueDate storyPoints project')
          .sort({ updatedAt: -1 })
          .lean(),

        // Projects user is involved in
        Project.find({
          $or: [
            { admin: req.user.id },
            { teamLead: req.user.id },
            { createdBy: req.user.id },
            { 'team.user': req.user.id },
            // Legacy team shape support
            { team: req.user.id }
          ],
          isArchived: { $ne: true }
        })
          .select('title status createdAt admin teamLead createdBy')
          .sort({ updatedAt: -1 })
          .lean(),

        // Personal task statistics
        Task.aggregate([
          { $match: { assignedTo: req.user.id, project: { $in: projectIds } } },
          {
            $group: {
              _id: null,
              totalTasks: { $sum: 1 },
              completedTasks: {
                $sum: { $cond: [{ $eq: ['$status', 'done'] }, 1, 0] }
              },
              inProgressTasks: {
                $sum: { $cond: [{ $eq: ['$status', 'in-progress'] }, 1, 0] }
              },
              todoTasks: {
                $sum: { $cond: [{ $eq: ['$status', 'todo'] }, 1, 0] }
              },
              blockedTasks: {
                $sum: { $cond: [{ $eq: ['$status', 'blocked'] }, 1, 0] }
              },
              totalStoryPoints: { $sum: { $ifNull: ['$storyPoints', 0] } },
              completedStoryPoints: {
                $sum: {
                  $cond: [
                    { $eq: ['$status', 'done'] },
                    { $ifNull: ['$storyPoints', 0] },
                    0
                  ]
                }
              }
            }
          }
        ]),

        // Recent activity (tasks updated in last 7 days)
        Task.find({
          assignedTo: req.user.id,
          project: { $in: projectIds },
          updatedAt: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) }
        })
          .populate('project', 'title')
          .select('title status priority updatedAt project')
          .sort({ updatedAt: -1 })
          .limit(parseInt(limit))
          .lean()
      ]);

      // Calculate personal metrics
      const personalTaskStats = personalStats[0] || {
        totalTasks: 0,
        completedTasks: 0,
        inProgressTasks: 0,
        todoTasks: 0,
        blockedTasks: 0,
        totalStoryPoints: 0,
        completedStoryPoints: 0
      };

      const personalCompletionRate = personalTaskStats.totalTasks > 0
        ? calculatePercentage(personalTaskStats.completedTasks, personalTaskStats.totalTasks)
        : 0;

      // Calculate overdue tasks
      const overdueTasks = myTasks.filter(task =>
        task.dueDate && new Date(task.dueDate) < new Date() &&
        !['done', 'cancelled'].includes(task.status)
      );

      const personalSummary = {
        myTasks: {
          total: myTasks.length,
          completed: myTasks.filter(t => t.status === 'done').length,
          inProgress: myTasks.filter(t => t.status === 'in-progress').length,
          todo: myTasks.filter(t => t.status === 'todo').length,
          blocked: myTasks.filter(t => t.status === 'blocked').length,
          overdue: overdueTasks.length,
          completionRate: personalCompletionRate
        },
        myProjects: {
          total: myProjects.length,
          active: myProjects.filter(p => p.status === 'active').length
        },
        storyPoints: {
          total: personalTaskStats.totalStoryPoints,
          completed: personalTaskStats.completedStoryPoints
        }
      };

      console.log(`[ANALYTICS] Personal dashboard overview generated for user ${req.user.id} (${userRole})`);

      return sendSuccessResponse(res, {
        dashboardType: 'personal',
        userRole: userRole,
        personalSummary,
        myTasks: myTasks.slice(0, parseInt(limit)), // Limit tasks in response
        myProjects,
        recentActivity,
        overdueTasks: overdueTasks.slice(0, 5), // Top 5 overdue tasks
        dateGenerated: new Date().toISOString()
      });
    }

  } catch (error) {
    console.error('[ANALYTICS] Error getting dashboard overview:', error);
    return sendErrorResponse(res, 500, 'Failed to retrieve dashboard overview', error);
  }
};
