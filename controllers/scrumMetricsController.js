const Sprint = require('../models/sprint');
const Task = require('../models/task');
const Project = require('../models/project');
const ProductBacklog = require('../models/productBacklog');

// Get sprint metrics including burndown and velocity
exports.getSprintMetrics = async (req, res) => {
  try {
    const { projectId, sprintId } = req.params;

    // Verify project access
    const project = await Project.findOne({
      _id: projectId,
      'members.userId': req.user._id
    });

    if (!project) {
      return res.status(404).json({ message: 'Project not found or access denied' });
    }

    const sprint = await Sprint.findById(sprintId);
    if (!sprint) {
      return res.status(404).json({ message: 'Sprint not found' });
    }

    // Update burndown data
    await sprint.updateBurndown();

    // Get task distribution
    const tasks = await Task.find({ sprintId });
    const taskDistribution = {
      todo: tasks.filter(task => task.status === 'todo')
        .reduce((sum, task) => sum + task.storyPoints, 0),
      inProgress: tasks.filter(task => task.status === 'in-progress')
        .reduce((sum, task) => sum + task.storyPoints, 0),
      done: tasks.filter(task => task.status === 'done')
        .reduce((sum, task) => sum + task.storyPoints, 0)
    };

    // Get bug count
    const bugCount = await Task.countDocuments({
      sprintId,
      type: 'bug'
    });

    // Prepare response data
    const metricsData = {
      burndown: {
        labels: sprint.burndown.labels,
        ideal: sprint.burndown.ideal,
        actual: sprint.burndown.actual,
        totalPoints: sprint.totalPoints,
        remainingPoints: sprint.totalPoints - sprint.completedPoints,
        completedPoints: sprint.completedPoints
      },
      velocity: {
        current: sprint.velocity.current,
        average: sprint.velocity.average
      },
      taskDistribution,
      sprintCompletion: sprint.progress,
      bugCount,
      remainingDays: sprint.remainingDays
    };

    res.json(metricsData);
  } catch (error) {
    console.error('Error in getSprintMetrics:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

// Get project-level scrum metrics
exports.getProjectMetrics = async (req, res) => {
  try {
    const { projectId } = req.params;

    // Verify project access
    const project = await Project.findOne({
      _id: projectId,
      'members.userId': req.user._id
    });

    if (!project) {
      return res.status(404).json({ message: 'Project not found or access denied' });
    }

    // Get completed sprints
    const completedSprints = await Sprint.find({
      projectId,
      status: 'completed'
    }).sort('-endDate').limit(10);

    // Calculate velocity trend
    const velocityTrend = completedSprints.map(sprint => ({
      name: sprint.name,
      committed: sprint.totalPoints,
      completed: sprint.completedPoints,
      efficiency: sprint.completedPoints / sprint.totalPoints * 100
    }));

    // Get backlog health
    const backlogItems = await ProductBacklog.find({ projectId });
    const backlogHealth = {
      total: backlogItems.length,
      groomed: backlogItems.filter(item => item.storyPoints > 0).length,
      ungroomed: backlogItems.filter(item => item.storyPoints === 0).length,
      totalPoints: backlogItems.reduce((sum, item) => sum + item.storyPoints, 0)
    };

    // Get team capacity
    const teamMembers = project.members.length;
    const currentSprint = await Sprint.findOne({
      projectId,
      status: 'active'
    });

    const averageVelocity = completedSprints.length > 0
      ? completedSprints.reduce((sum, sprint) => sum + sprint.completedPoints, 0) / completedSprints.length
      : 0;

    // Prepare response data
    const metricsData = {
      velocityTrend,
      backlogHealth,
      teamMetrics: {
        memberCount: teamMembers,
        averageVelocity,
        predictedCapacity: Math.round(averageVelocity * 0.8), // 80% of average velocity
        currentSprintLoad: currentSprint ? currentSprint.totalPoints : 0
      },
      completedSprints: completedSprints.length,
      totalSprints: await Sprint.countDocuments({ projectId })
    };

    res.json(metricsData);
  } catch (error) {
    console.error('Error in getProjectMetrics:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

// Get retrospective metrics
exports.getRetrospectiveMetrics = async (req, res) => {
  try {
    const { projectId, sprintId } = req.params;

    // Verify project access
    const project = await Project.findOne({
      _id: projectId,
      'members.userId': req.user._id
    });

    if (!project) {
      return res.status(404).json({ message: 'Project not found or access denied' });
    }

    const sprint = await Sprint.findById(sprintId);
    if (!sprint) {
      return res.status(404).json({ message: 'Sprint not found' });
    }

    // Get task completion statistics
    const tasks = await Task.find({ sprintId });
    const taskStats = {
      total: tasks.length,
      completed: tasks.filter(task => task.status === 'done').length,
      delayed: tasks.filter(task => 
        task.completedAt && task.completedAt > task.dueDate
      ).length,
      bugs: tasks.filter(task => task.type === 'bug').length
    };

    // Calculate efficiency metrics
    const efficiency = {
      taskCompletion: (taskStats.completed / taskStats.total) * 100,
      pointsCompletion: (sprint.completedPoints / sprint.totalPoints) * 100,
      onTimeDelivery: ((taskStats.completed - taskStats.delayed) / taskStats.completed) * 100
    };

    // Get team contribution
    const teamContribution = await Task.aggregate([
      { $match: { sprintId: sprint._id, status: 'done' } },
      { $group: {
        _id: '$assignee',
        completedTasks: { $sum: 1 },
        completedPoints: { $sum: '$storyPoints' }
      }},
      { $lookup: {
        from: 'users',
        localField: '_id',
        foreignField: '_id',
        as: 'userInfo'
      }},
      { $unwind: '$userInfo' },
      { $project: {
        name: '$userInfo.name',
        completedTasks: 1,
        completedPoints: 1
      }}
    ]);

    // Prepare response data
    const metricsData = {
      taskStats,
      efficiency,
      teamContribution,
      sprintGoal: {
        achieved: sprint.completedPoints >= sprint.totalPoints * 0.8, // 80% completion considered success
        completionRate: (sprint.completedPoints / sprint.totalPoints) * 100
      },
      timeManagement: {
        plannedDays: Math.ceil((sprint.endDate - sprint.startDate) / (1000 * 60 * 60 * 24)),
        actualDays: Math.ceil((sprint.completedAt - sprint.startDate) / (1000 * 60 * 60 * 24)),
        onSchedule: sprint.completedAt <= sprint.endDate
      }
    };

    res.json(metricsData);
  } catch (error) {
    console.error('Error in getRetrospectiveMetrics:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

module.exports = {
  getSprintMetrics: exports.getSprintMetrics,
  getProjectMetrics: exports.getProjectMetrics,
  getRetrospectiveMetrics: exports.getRetrospectiveMetrics
};


