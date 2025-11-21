const ClickHouseService = require('./ClickHouseService');
const Task = require('../../models/task');
const Sprint = require('../../models/sprint');
const Project = require('../../models/project');
const User = require('../../models/user');
const logger = require('../../utils/logger');

/**
 * Analytics Data Processor
 * Transforms MongoDB data to ClickHouse analytics format and handles data synchronization
 */
class AnalyticsProcessor {
  constructor() {
    this.isProcessing = false;
    this.processingQueue = [];
  }

  /**
   * Initialize analytics processor
   */
  async initialize() {
    try {
      await ClickHouseService.initialize();
      logger.info('Analytics Processor initialized successfully');
      
      // Start background processing
      this.startBackgroundProcessing();
      
      return true;
    } catch (error) {
      logger.error('Failed to initialize Analytics Processor:', error);
      return false;
    }
  }

  /**
   * Start background data processing
   */
  startBackgroundProcessing() {
    // Process daily metrics every hour
    setInterval(async () => {
      await this.processDailyMetrics();
    }, 60 * 60 * 1000); // 1 hour

    // Process real-time metrics every 5 minutes
    setInterval(async () => {
      await this.processRealTimeMetrics();
    }, 5 * 60 * 1000); // 5 minutes

    logger.info('Background analytics processing started');
  }

  /**
   * Process and sync project metrics to analytics database
   */
  async syncProjectMetrics(projectId, date = new Date()) {
    try {
      const project = await Project.findById(projectId).populate('members.user');
      if (!project) {
        throw new Error(`Project ${projectId} not found`);
      }

      // Get project tasks
      const tasks = await Task.find({ projectId });
      const taskStats = this.calculateTaskStats(tasks);

      // Get sprint data
      const sprints = await Sprint.find({ projectId });
      const sprintStats = this.calculateSprintStats(sprints);

      // Calculate metrics
      const metrics = {
        projectId: project._id.toString(),
        projectName: project.title,
        date: date.toISOString().split('T')[0],
        timestamp: new Date(),
        
        // Task metrics
        totalTasks: taskStats.total,
        completedTasks: taskStats.completed,
        inProgressTasks: taskStats.inProgress,
        todoTasks: taskStats.todo,
        blockedTasks: taskStats.blocked,
        
        // Story points
        totalStoryPoints: taskStats.totalStoryPoints,
        completedStoryPoints: taskStats.completedStoryPoints,
        remainingStoryPoints: taskStats.totalStoryPoints - taskStats.completedStoryPoints,
        
        // Sprint data
        activeSprints: sprintStats.active,
        completedSprints: sprintStats.completed,
        
        // Team metrics
        teamSize: project.members.length,
        activeMembers: project.members.filter(m => m.user).length,
        
        // Performance metrics
        completionRate: taskStats.total > 0 ? (taskStats.completed / taskStats.total) * 100 : 0,
        velocity: sprintStats.averageVelocity,
        estimationAccuracy: this.calculateEstimationAccuracy(tasks),
        
        // Time tracking
        estimatedHours: taskStats.totalEstimatedHours,
        actualHours: taskStats.totalActualHours
      };

      await ClickHouseService.insertProjectMetrics([metrics]);
      logger.info(`Project metrics synced for project ${projectId}`);
      
      return metrics;
    } catch (error) {
      logger.error(`Failed to sync project metrics for ${projectId}:`, error);
      throw error;
    }
  }

  /**
   * Process and sync sprint metrics
   */
  async syncSprintMetrics(sprintId, date = new Date()) {
    try {
      const sprint = await Sprint.findById(sprintId);
      if (!sprint) {
        throw new Error(`Sprint ${sprintId} not found`);
      }

      const tasks = await Task.find({ sprintId });
      const taskStats = this.calculateTaskStats(tasks);

      // Calculate sprint-specific metrics
      const dayNumber = this.calculateSprintDay(sprint, date);
      const idealRemaining = this.calculateIdealBurndown(sprint, dayNumber);

      const metrics = {
        sprintId: sprint._id.toString(),
        projectId: sprint.projectId.toString(),
        sprintName: sprint.name,
        sprintNumber: sprint.sprintNumber || 1,
        date: date.toISOString().split('T')[0],
        timestamp: new Date(),
        
        // Sprint info
        startDate: sprint.startDate.toISOString().split('T')[0],
        endDate: sprint.endDate.toISOString().split('T')[0],
        status: sprint.status,
        
        // Burndown data
        plannedStoryPoints: sprint.plannedStoryPoints || 0,
        committedStoryPoints: sprint.committedStoryPoints || taskStats.totalStoryPoints,
        completedStoryPoints: taskStats.completedStoryPoints,
        remainingStoryPoints: taskStats.totalStoryPoints - taskStats.completedStoryPoints,
        idealRemainingPoints: idealRemaining,
        
        // Daily progress
        dayNumber,
        workingDays: sprint.durationDays || this.calculateWorkingDays(sprint.startDate, sprint.endDate),
        daysRemaining: Math.max(0, this.calculateRemainingDays(sprint.endDate, date)),
        
        // Task breakdown
        totalTasks: taskStats.total,
        completedTasks: taskStats.completed,
        inProgressTasks: taskStats.inProgress,
        todoTasks: taskStats.todo,
        blockedTasks: taskStats.blocked,
        addedTasks: 0, // TODO: Track task additions
        removedTasks: 0, // TODO: Track task removals
        
        // Quality metrics
        bugsFound: tasks.filter(t => t.type === 'bug').length,
        bugsFixed: tasks.filter(t => t.type === 'bug' && t.status === 'done').length,
        bugsRemaining: tasks.filter(t => t.type === 'bug' && t.status !== 'done').length,
        
        // Team metrics
        teamCapacity: sprint.teamCapacity || 0,
        teamUtilization: this.calculateTeamUtilization(tasks, sprint)
      };

      await ClickHouseService.insertSprintMetrics([metrics]);
      logger.info(`Sprint metrics synced for sprint ${sprintId}`);
      
      return metrics;
    } catch (error) {
      logger.error(`Failed to sync sprint metrics for ${sprintId}:`, error);
      throw error;
    }
  }

  /**
   * Sync burndown data for a sprint
   */
  async syncBurndownData(sprintId, date = new Date()) {
    try {
      const sprint = await Sprint.findById(sprintId);
      if (!sprint) {
        throw new Error(`Sprint ${sprintId} not found`);
      }

      const tasks = await Task.find({ sprintId });
      const taskStats = this.calculateTaskStats(tasks);
      const dayNumber = this.calculateSprintDay(sprint, date);
      const idealRemaining = this.calculateIdealBurndown(sprint, dayNumber);

      const burndownData = {
        sprintId: sprint._id.toString(),
        projectId: sprint.projectId.toString(),
        date: date.toISOString().split('T')[0],
        dayNumber,
        timestamp: new Date(),
        
        remainingStoryPoints: taskStats.totalStoryPoints - taskStats.completedStoryPoints,
        completedStoryPoints: taskStats.completedStoryPoints,
        idealRemainingPoints: idealRemaining,
        addedStoryPoints: 0, // TODO: Track scope changes
        removedStoryPoints: 0,
        scopeChanges: 0,
        scopeChangeImpact: 0
      };

      await ClickHouseService.insertBurndownData([burndownData]);
      logger.info(`Burndown data synced for sprint ${sprintId}`);
      
      return burndownData;
    } catch (error) {
      logger.error(`Failed to sync burndown data for ${sprintId}:`, error);
      throw error;
    }
  }

  /**
   * Calculate task statistics
   */
  calculateTaskStats(tasks) {
    const stats = {
      total: tasks.length,
      completed: 0,
      inProgress: 0,
      todo: 0,
      blocked: 0,
      totalStoryPoints: 0,
      completedStoryPoints: 0,
      totalEstimatedHours: 0,
      totalActualHours: 0
    };

    tasks.forEach(task => {
      // Status counts
      switch (task.status) {
        case 'done':
          stats.completed++;
          stats.completedStoryPoints += task.storyPoints || 0;
          break;
        case 'in-progress':
          stats.inProgress++;
          break;
        case 'todo':
          stats.todo++;
          break;
        case 'blocked':
          stats.blocked++;
          break;
      }

      // Story points and hours
      stats.totalStoryPoints += task.storyPoints || 0;
      stats.totalEstimatedHours += task.estimatedHours || 0;
      stats.totalActualHours += task.actualHours || 0;
    });

    return stats;
  }

  /**
   * Calculate sprint statistics
   */
  calculateSprintStats(sprints) {
    const stats = {
      active: 0,
      completed: 0,
      total: sprints.length,
      averageVelocity: 0
    };

    let totalVelocity = 0;
    let completedSprintsCount = 0;

    sprints.forEach(sprint => {
      switch (sprint.status) {
        case 'active':
          stats.active++;
          break;
        case 'completed':
          stats.completed++;
          completedSprintsCount++;
          totalVelocity += sprint.completedStoryPoints || 0;
          break;
      }
    });

    if (completedSprintsCount > 0) {
      stats.averageVelocity = totalVelocity / completedSprintsCount;
    }

    return stats;
  }

  /**
   * Calculate estimation accuracy
   */
  calculateEstimationAccuracy(tasks) {
    const tasksWithEstimates = tasks.filter(t => t.estimatedHours > 0 && t.actualHours > 0);
    if (tasksWithEstimates.length === 0) return 0;

    let totalAccuracy = 0;
    tasksWithEstimates.forEach(task => {
      const accuracy = Math.min(task.estimatedHours, task.actualHours) / 
                      Math.max(task.estimatedHours, task.actualHours);
      totalAccuracy += accuracy;
    });

    return (totalAccuracy / tasksWithEstimates.length) * 100;
  }

  /**
   * Calculate sprint day number
   */
  calculateSprintDay(sprint, date) {
    const startDate = new Date(sprint.startDate);
    const currentDate = new Date(date);
    const diffTime = currentDate - startDate;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return Math.max(1, diffDays);
  }

  /**
   * Calculate ideal burndown remaining points
   */
  calculateIdealBurndown(sprint, dayNumber) {
    const totalDays = sprint.durationDays || this.calculateWorkingDays(sprint.startDate, sprint.endDate);
    const totalPoints = sprint.committedStoryPoints || sprint.plannedStoryPoints || 0;
    const remainingDays = Math.max(0, totalDays - dayNumber + 1);
    return (totalPoints * remainingDays) / totalDays;
  }

  /**
   * Calculate working days between dates
   */
  calculateWorkingDays(startDate, endDate) {
    let count = 0;
    const current = new Date(startDate);
    const end = new Date(endDate);

    while (current <= end) {
      const dayOfWeek = current.getDay();
      if (dayOfWeek !== 0 && dayOfWeek !== 6) { // Not Sunday or Saturday
        count++;
      }
      current.setDate(current.getDate() + 1);
    }

    return count;
  }

  /**
   * Calculate remaining days
   */
  calculateRemainingDays(endDate, currentDate) {
    const end = new Date(endDate);
    const current = new Date(currentDate);
    const diffTime = end - current;
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  }

  /**
   * Calculate team utilization
   */
  calculateTeamUtilization(tasks, sprint) {
    const totalEstimated = tasks.reduce((sum, task) => sum + (task.estimatedHours || 0), 0);
    const totalCapacity = sprint.teamCapacity || 0;
    return totalCapacity > 0 ? (totalEstimated / totalCapacity) * 100 : 0;
  }

  /**
   * Process daily metrics for all active projects
   */
  async processDailyMetrics() {
    if (this.isProcessing) return;
    
    this.isProcessing = true;
    try {
      const projects = await Project.find({ status: { $in: ['active', 'planning'] } });
      
      for (const project of projects) {
        await this.syncProjectMetrics(project._id);
        
        // Process active sprints
        const activeSprints = await Sprint.find({ 
          projectId: project._id, 
          status: 'active' 
        });
        
        for (const sprint of activeSprints) {
          await this.syncSprintMetrics(sprint._id);
          await this.syncBurndownData(sprint._id);
        }
      }
      
      logger.info('Daily metrics processing completed');
    } catch (error) {
      logger.error('Failed to process daily metrics:', error);
    } finally {
      this.isProcessing = false;
    }
  }

  /**
   * Process real-time metrics updates
   */
  async processRealTimeMetrics() {
    // Process queued updates
    while (this.processingQueue.length > 0) {
      const update = this.processingQueue.shift();
      try {
        await this.processUpdate(update);
      } catch (error) {
        logger.error('Failed to process real-time update:', error);
      }
    }
  }

  /**
   * Queue real-time update
   */
  queueUpdate(type, data) {
    this.processingQueue.push({ type, data, timestamp: new Date() });
  }

  /**
   * Process individual update
   */
  async processUpdate(update) {
    switch (update.type) {
      case 'task_updated':
        await this.handleTaskUpdate(update.data);
        break;
      case 'sprint_updated':
        await this.handleSprintUpdate(update.data);
        break;
      case 'project_updated':
        await this.handleProjectUpdate(update.data);
        break;
      default:
        logger.warn(`Unknown update type: ${update.type}`);
    }
  }

  /**
   * Handle task update
   */
  async handleTaskUpdate(taskData) {
    if (taskData.sprintId) {
      await this.syncSprintMetrics(taskData.sprintId);
      await this.syncBurndownData(taskData.sprintId);
    }
    
    if (taskData.projectId) {
      await this.syncProjectMetrics(taskData.projectId);
    }
  }

  /**
   * Handle sprint update
   */
  async handleSprintUpdate(sprintData) {
    await this.syncSprintMetrics(sprintData.sprintId);
    await this.syncBurndownData(sprintData.sprintId);
    
    if (sprintData.projectId) {
      await this.syncProjectMetrics(sprintData.projectId);
    }
  }

  /**
   * Handle project update
   */
  async handleProjectUpdate(projectData) {
    await this.syncProjectMetrics(projectData.projectId);
  }

  /**
   * Get analytics data
   */
  async getAnalyticsData(type, params) {
    switch (type) {
      case 'project_analytics':
        return await ClickHouseService.getProjectAnalytics(
          params.projectId, 
          params.startDate, 
          params.endDate
        );
      case 'sprint_burndown':
        return await ClickHouseService.getSprintBurndown(params.sprintId);
      case 'velocity_trends':
        return await ClickHouseService.getVelocityTrends(
          params.projectId, 
          params.sprintCount
        );
      case 'team_performance':
        return await ClickHouseService.getTeamPerformanceMetrics(
          params.projectId, 
          params.startDate, 
          params.endDate
        );
      case 'cumulative_flow':
        return await ClickHouseService.getCumulativeFlowData(
          params.projectId, 
          params.startDate, 
          params.endDate
        );
      case 'cycle_time':
        return await ClickHouseService.getCycleTimeMetrics(
          params.projectId, 
          params.startDate, 
          params.endDate
        );
      default:
        throw new Error(`Unknown analytics type: ${type}`);
    }
  }

  /**
   * Shutdown processor
   */
  async shutdown() {
    this.isProcessing = false;
    await ClickHouseService.close();
    logger.info('Analytics Processor shutdown');
  }
}

module.exports = new AnalyticsProcessor();