const AnalyticsProcessor = require('../analytics/AnalyticsProcessor');
const ClickHouseService = require('../analytics/ClickHouseService');
const logger = require('../../utils/logger');

/**
 * Real-time Metrics Data Provider
 * Provides optimized data fetching for real-time dashboard updates
 */
class MetricsDataProvider {
  constructor() {
    this.cache = new Map();
    this.cacheTimestamps = new Map();
    this.cacheTTL = {
      project: 30000,    // 30 seconds
      sprint: 15000,     // 15 seconds  
      team: 60000,       // 60 seconds
      dashboard: 45000   // 45 seconds
    };
  }

  /**
   * Get project burndown chart data
   */
  async getProjectBurndown(projectId) {
    const cacheKey = `project_burndown_${projectId}`;
    
    if (this.isCacheValid(cacheKey, this.cacheTTL.project)) {
      return this.cache.get(cacheKey);
    }

    try {
      const query = `
        SELECT 
          date,
          remaining_story_points,
          remaining_tasks,
          completed_story_points,
          completed_tasks,
          ideal_remaining
        FROM burndown_data 
        WHERE project_id = '${projectId}'
        AND date >= subtractDays(now(), 30)
        ORDER BY date ASC
      `;

      const result = await ClickHouseService.query(query);
      
      const burndownData = {
        dates: result.map(row => row.date),
        remainingStoryPoints: result.map(row => row.remaining_story_points),
        remainingTasks: result.map(row => row.remaining_tasks),
        completedStoryPoints: result.map(row => row.completed_story_points),
        completedTasks: result.map(row => row.completed_tasks),
        idealRemaining: result.map(row => row.ideal_remaining),
        lastUpdated: new Date()
      };

      this.setCache(cacheKey, burndownData, this.cacheTTL.project);
      return burndownData;
    } catch (error) {
      logger.error(`Failed to get project burndown for ${projectId}:`, error);
      return this.getEmptyBurndownData();
    }
  }

  /**
   * Get project velocity metrics
   */
  async getProjectVelocity(projectId) {
    const cacheKey = `project_velocity_${projectId}`;
    
    if (this.isCacheValid(cacheKey, this.cacheTTL.project)) {
      return this.cache.get(cacheKey);
    }

    try {
      const query = `
        SELECT 
          sprint_name,
          planned_story_points,
          completed_story_points,
          planned_tasks,
          completed_tasks,
          sprint_start_date,
          sprint_end_date
        FROM velocity_metrics 
        WHERE project_id = '${projectId}'
        ORDER BY sprint_start_date DESC
        LIMIT 10
      `;

      const result = await ClickHouseService.query(query);
      
      const velocityData = {
        sprints: result.map(row => row.sprint_name),
        plannedStoryPoints: result.map(row => row.planned_story_points),
        completedStoryPoints: result.map(row => row.completed_story_points),
        plannedTasks: result.map(row => row.planned_tasks),
        completedTasks: result.map(row => row.completed_tasks),
        averageVelocity: result.length > 0 ? 
          result.reduce((sum, row) => sum + row.completed_story_points, 0) / result.length : 0,
        lastUpdated: new Date()
      };

      this.setCache(cacheKey, velocityData, this.cacheTTL.project);
      return velocityData;
    } catch (error) {
      logger.error(`Failed to get project velocity for ${projectId}:`, error);
      return this.getEmptyVelocityData();
    }
  }

  /**
   * Get project task distribution
   */
  async getProjectTasks(projectId) {
    const cacheKey = `project_tasks_${projectId}`;
    
    if (this.isCacheValid(cacheKey, this.cacheTTL.project)) {
      return this.cache.get(cacheKey);
    }

    try {
      const query = `
        SELECT 
          status,
          priority,
          COUNT(*) as count,
          AVG(story_points) as avg_story_points
        FROM task_metrics 
        WHERE project_id = '${projectId}'
        AND toDate(created_at) >= subtractDays(now(), 7)
        GROUP BY status, priority
        ORDER BY status, priority
      `;

      const result = await ClickHouseService.query(query);
      
      const taskData = {
        byStatus: this.aggregateByField(result, 'status'),
        byPriority: this.aggregateByField(result, 'priority'),
        totalTasks: result.reduce((sum, row) => sum + row.count, 0),
        averageStoryPoints: result.length > 0 ? 
          result.reduce((sum, row) => sum + (row.avg_story_points * row.count), 0) / 
          result.reduce((sum, row) => sum + row.count, 0) : 0,
        lastUpdated: new Date()
      };

      this.setCache(cacheKey, taskData, this.cacheTTL.project);
      return taskData;
    } catch (error) {
      logger.error(`Failed to get project tasks for ${projectId}:`, error);
      return this.getEmptyTaskData();
    }
  }

  /**
   * Get project sprint summary
   */
  async getProjectSprints(projectId) {
    const cacheKey = `project_sprints_${projectId}`;
    
    if (this.isCacheValid(cacheKey, this.cacheTTL.project)) {
      return this.cache.get(cacheKey);
    }

    try {
      const query = `
        SELECT 
          sprint_name,
          status,
          start_date,
          end_date,
          total_story_points,
          completed_story_points,
          total_tasks,
          completed_tasks,
          team_size
        FROM sprint_metrics 
        WHERE project_id = '${projectId}'
        ORDER BY start_date DESC
        LIMIT 5
      `;

      const result = await ClickHouseService.query(query);
      
      const sprintData = {
        sprints: result.map(row => ({
          name: row.sprint_name,
          status: row.status,
          startDate: row.start_date,
          endDate: row.end_date,
          totalStoryPoints: row.total_story_points,
          completedStoryPoints: row.completed_story_points,
          totalTasks: row.total_tasks,
          completedTasks: row.completed_tasks,
          teamSize: row.team_size,
          completionRate: row.total_story_points > 0 ? 
            (row.completed_story_points / row.total_story_points) * 100 : 0
        })),
        lastUpdated: new Date()
      };

      this.setCache(cacheKey, sprintData, this.cacheTTL.project);
      return sprintData;
    } catch (error) {
      logger.error(`Failed to get project sprints for ${projectId}:`, error);
      return { sprints: [], lastUpdated: new Date() };
    }
  }

  /**
   * Get sprint burndown chart data
   */
  async getSprintBurndown(sprintId) {
    const cacheKey = `sprint_burndown_${sprintId}`;
    
    if (this.isCacheValid(cacheKey, this.cacheTTL.sprint)) {
      return this.cache.get(cacheKey);
    }

    try {
      const query = `
        SELECT 
          date,
          remaining_story_points,
          remaining_tasks,
          completed_story_points,
          completed_tasks,
          ideal_remaining
        FROM burndown_data 
        WHERE sprint_id = '${sprintId}'
        ORDER BY date ASC
      `;

      const result = await ClickHouseService.query(query);
      
      const burndownData = {
        dates: result.map(row => row.date),
        remainingStoryPoints: result.map(row => row.remaining_story_points),
        remainingTasks: result.map(row => row.remaining_tasks),
        completedStoryPoints: result.map(row => row.completed_story_points),
        completedTasks: result.map(row => row.completed_tasks),
        idealRemaining: result.map(row => row.ideal_remaining),
        lastUpdated: new Date()
      };

      this.setCache(cacheKey, burndownData, this.cacheTTL.sprint);
      return burndownData;
    } catch (error) {
      logger.error(`Failed to get sprint burndown for ${sprintId}:`, error);
      return this.getEmptyBurndownData();
    }
  }

  /**
   * Get sprint progress metrics
   */
  async getSprintProgress(sprintId) {
    const cacheKey = `sprint_progress_${sprintId}`;
    
    if (this.isCacheValid(cacheKey, this.cacheTTL.sprint)) {
      return this.cache.get(cacheKey);
    }

    try {
      const query = `
        SELECT 
          total_story_points,
          completed_story_points,
          total_tasks,
          completed_tasks,
          days_elapsed,
          total_days,
          team_size,
          status
        FROM sprint_metrics 
        WHERE sprint_id = '${sprintId}'
        ORDER BY timestamp DESC
        LIMIT 1
      `;

      const result = await ClickHouseService.query(query);
      
      if (result.length === 0) {
        return this.getEmptyProgressData();
      }

      const row = result[0];
      const progressData = {
        totalStoryPoints: row.total_story_points,
        completedStoryPoints: row.completed_story_points,
        totalTasks: row.total_tasks,
        completedTasks: row.completed_tasks,
        daysElapsed: row.days_elapsed,
        totalDays: row.total_days,
        teamSize: row.team_size,
        status: row.status,
        completionRate: row.total_story_points > 0 ? 
          (row.completed_story_points / row.total_story_points) * 100 : 0,
        timeProgress: row.total_days > 0 ? 
          (row.days_elapsed / row.total_days) * 100 : 0,
        lastUpdated: new Date()
      };

      this.setCache(cacheKey, progressData, this.cacheTTL.sprint);
      return progressData;
    } catch (error) {
      logger.error(`Failed to get sprint progress for ${sprintId}:`, error);
      return this.getEmptyProgressData();
    }
  }

  /**
   * Get sprint velocity
   */
  async getSprintVelocity(sprintId) {
    const cacheKey = `sprint_velocity_${sprintId}`;
    
    if (this.isCacheValid(cacheKey, this.cacheTTL.sprint)) {
      return this.cache.get(cacheKey);
    }

    try {
      const query = `
        SELECT 
          planned_story_points,
          completed_story_points,
          planned_tasks,
          completed_tasks,
          team_size,
          days_elapsed
        FROM velocity_metrics 
        WHERE sprint_id = '${sprintId}'
        ORDER BY timestamp DESC
        LIMIT 1
      `;

      const result = await ClickHouseService.query(query);
      
      if (result.length === 0) {
        return this.getEmptyVelocityData();
      }

      const row = result[0];
      const velocityData = {
        plannedStoryPoints: row.planned_story_points,
        completedStoryPoints: row.completed_story_points,
        plannedTasks: row.planned_tasks,
        completedTasks: row.completed_tasks,
        teamSize: row.team_size,
        daysElapsed: row.days_elapsed,
        velocityPerDay: row.days_elapsed > 0 ? 
          row.completed_story_points / row.days_elapsed : 0,
        velocityPerPerson: row.team_size > 0 ? 
          row.completed_story_points / row.team_size : 0,
        lastUpdated: new Date()
      };

      this.setCache(cacheKey, velocityData, this.cacheTTL.sprint);
      return velocityData;
    } catch (error) {
      logger.error(`Failed to get sprint velocity for ${sprintId}:`, error);
      return this.getEmptyVelocityData();
    }
  }

  /**
   * Get sprint task details
   */
  async getSprintTasks(sprintId) {
    const cacheKey = `sprint_tasks_${sprintId}`;
    
    if (this.isCacheValid(cacheKey, this.cacheTTL.sprint)) {
      return this.cache.get(cacheKey);
    }

    try {
      const query = `
        SELECT 
          status,
          priority,
          assignee_id,
          COUNT(*) as count,
          SUM(story_points) as total_story_points,
          AVG(story_points) as avg_story_points
        FROM task_metrics 
        WHERE sprint_id = '${sprintId}'
        GROUP BY status, priority, assignee_id
        ORDER BY status, priority
      `;

      const result = await ClickHouseService.query(query);
      
      const taskData = {
        byStatus: this.aggregateByField(result, 'status'),
        byPriority: this.aggregateByField(result, 'priority'),
        byAssignee: this.aggregateByField(result, 'assignee_id'),
        totalTasks: result.reduce((sum, row) => sum + row.count, 0),
        totalStoryPoints: result.reduce((sum, row) => sum + row.total_story_points, 0),
        averageStoryPoints: result.length > 0 ? 
          result.reduce((sum, row) => sum + (row.avg_story_points * row.count), 0) / 
          result.reduce((sum, row) => sum + row.count, 0) : 0,
        lastUpdated: new Date()
      };

      this.setCache(cacheKey, taskData, this.cacheTTL.sprint);
      return taskData;
    } catch (error) {
      logger.error(`Failed to get sprint tasks for ${sprintId}:`, error);
      return this.getEmptyTaskData();
    }
  }

  /**
   * Get team performance metrics
   */
  async getTeamPerformance(projectId) {
    const cacheKey = `team_performance_${projectId}`;
    
    if (this.isCacheValid(cacheKey, this.cacheTTL.team)) {
      return this.cache.get(cacheKey);
    }

    try {
      const query = `
        SELECT 
          member_id,
          member_name,
          tasks_completed,
          story_points_completed,
          avg_task_completion_time,
          total_commits,
          active_days
        FROM team_member_metrics 
        WHERE project_id = '${projectId}'
        AND date >= subtractDays(now(), 30)
        ORDER BY story_points_completed DESC
      `;

      const result = await ClickHouseService.query(query);
      
      const performanceData = {
        members: result.map(row => ({
          id: row.member_id,
          name: row.member_name,
          tasksCompleted: row.tasks_completed,
          storyPointsCompleted: row.story_points_completed,
          avgTaskCompletionTime: row.avg_task_completion_time,
          totalCommits: row.total_commits,
          activeDays: row.active_days,
          productivity: row.active_days > 0 ? 
            row.story_points_completed / row.active_days : 0
        })),
        totalTasksCompleted: result.reduce((sum, row) => sum + row.tasks_completed, 0),
        totalStoryPointsCompleted: result.reduce((sum, row) => sum + row.story_points_completed, 0),
        averageCompletionTime: result.length > 0 ? 
          result.reduce((sum, row) => sum + row.avg_task_completion_time, 0) / result.length : 0,
        lastUpdated: new Date()
      };

      this.setCache(cacheKey, performanceData, this.cacheTTL.team);
      return performanceData;
    } catch (error) {
      logger.error(`Failed to get team performance for ${projectId}:`, error);
      return { members: [], totalTasksCompleted: 0, totalStoryPointsCompleted: 0, averageCompletionTime: 0, lastUpdated: new Date() };
    }
  }

  /**
   * Get team utilization metrics
   */
  async getTeamUtilization(projectId) {
    const cacheKey = `team_utilization_${projectId}`;
    
    if (this.isCacheValid(cacheKey, this.cacheTTL.team)) {
      return this.cache.get(cacheKey);
    }

    try {
      const query = `
        SELECT 
          member_id,
          member_name,
          total_capacity_hours,
          actual_hours_logged,
          utilization_rate,
          active_days,
          total_days
        FROM team_member_metrics 
        WHERE project_id = '${projectId}'
        AND date >= subtractDays(now(), 30)
        ORDER BY utilization_rate DESC
      `;

      const result = await ClickHouseService.query(query);
      
      const utilizationData = {
        members: result.map(row => ({
          id: row.member_id,
          name: row.member_name,
          totalCapacityHours: row.total_capacity_hours,
          actualHoursLogged: row.actual_hours_logged,
          utilizationRate: row.utilization_rate,
          activeDays: row.active_days,
          totalDays: row.total_days,
          availability: row.total_days > 0 ? (row.active_days / row.total_days) * 100 : 0
        })),
        averageUtilization: result.length > 0 ? 
          result.reduce((sum, row) => sum + row.utilization_rate, 0) / result.length : 0,
        totalCapacityHours: result.reduce((sum, row) => sum + row.total_capacity_hours, 0),
        totalActualHours: result.reduce((sum, row) => sum + row.actual_hours_logged, 0),
        lastUpdated: new Date()
      };

      this.setCache(cacheKey, utilizationData, this.cacheTTL.team);
      return utilizationData;
    } catch (error) {
      logger.error(`Failed to get team utilization for ${projectId}:`, error);
      return { members: [], averageUtilization: 0, totalCapacityHours: 0, totalActualHours: 0, lastUpdated: new Date() };
    }
  }

  /**
   * Get team productivity metrics
   */
  async getTeamProductivity(projectId) {
    const cacheKey = `team_productivity_${projectId}`;
    
    if (this.isCacheValid(cacheKey, this.cacheTTL.team)) {
      return this.cache.get(cacheKey);
    }

    try {
      const query = `
        SELECT 
          date,
          total_story_points_completed,
          total_tasks_completed,
          team_size,
          velocity_per_person,
          cycle_time_avg,
          lead_time_avg
        FROM project_metrics 
        WHERE project_id = '${projectId}'
        AND date >= subtractDays(now(), 30)
        ORDER BY date ASC
      `;

      const result = await ClickHouseService.query(query);
      
      const productivityData = {
        dates: result.map(row => row.date),
        storyPointsCompleted: result.map(row => row.total_story_points_completed),
        tasksCompleted: result.map(row => row.total_tasks_completed),
        teamSize: result.map(row => row.team_size),
        velocityPerPerson: result.map(row => row.velocity_per_person),
        avgCycleTime: result.map(row => row.cycle_time_avg),
        avgLeadTime: result.map(row => row.lead_time_avg),
        totalStoryPoints: result.reduce((sum, row) => sum + row.total_story_points_completed, 0),
        totalTasks: result.reduce((sum, row) => sum + row.total_tasks_completed, 0),
        averageVelocity: result.length > 0 ? 
          result.reduce((sum, row) => sum + row.velocity_per_person, 0) / result.length : 0,
        lastUpdated: new Date()
      };

      this.setCache(cacheKey, productivityData, this.cacheTTL.team);
      return productivityData;
    } catch (error) {
      logger.error(`Failed to get team productivity for ${projectId}:`, error);
      return this.getEmptyProductivityData();
    }
  }

  /**
   * Get dashboard overview metrics
   */
  async getDashboardOverview(projectIds) {
    const cacheKey = `dashboard_overview_${projectIds.join(',')}`;
    
    if (this.isCacheValid(cacheKey, this.cacheTTL.dashboard)) {
      return this.cache.get(cacheKey);
    }

    try {
      const projectFilter = projectIds.length > 0 ? 
        `WHERE project_id IN ('${projectIds.join("','")}')` : '';

      const query = `
        SELECT 
          project_id,
          project_name,
          total_story_points,
          completed_story_points,
          total_tasks,
          completed_tasks,
          active_sprints,
          team_size,
          last_updated
        FROM project_metrics 
        ${projectFilter}
        AND date = today()
        ORDER BY project_name
      `;

      const result = await ClickHouseService.query(query);
      
      const overviewData = {
        projects: result.map(row => ({
          id: row.project_id,
          name: row.project_name,
          totalStoryPoints: row.total_story_points,
          completedStoryPoints: row.completed_story_points,
          totalTasks: row.total_tasks,
          completedTasks: row.completed_tasks,
          activeSprints: row.active_sprints,
          teamSize: row.team_size,
          completionRate: row.total_story_points > 0 ? 
            (row.completed_story_points / row.total_story_points) * 100 : 0,
          lastUpdated: row.last_updated
        })),
        totalProjects: result.length,
        totalStoryPoints: result.reduce((sum, row) => sum + row.total_story_points, 0),
        totalCompletedStoryPoints: result.reduce((sum, row) => sum + row.completed_story_points, 0),
        totalTasks: result.reduce((sum, row) => sum + row.total_tasks, 0),
        totalCompletedTasks: result.reduce((sum, row) => sum + row.completed_tasks, 0),
        totalTeamMembers: result.reduce((sum, row) => sum + row.team_size, 0),
        lastUpdated: new Date()
      };

      this.setCache(cacheKey, overviewData, this.cacheTTL.dashboard);
      return overviewData;
    } catch (error) {
      logger.error(`Failed to get dashboard overview:`, error);
      return { projects: [], totalProjects: 0, totalStoryPoints: 0, totalCompletedStoryPoints: 0, totalTasks: 0, totalCompletedTasks: 0, totalTeamMembers: 0, lastUpdated: new Date() };
    }
  }

  /**
   * Get dashboard alerts
   */
  async getDashboardAlerts(projectIds) {
    const cacheKey = `dashboard_alerts_${projectIds.join(',')}`;
    
    if (this.isCacheValid(cacheKey, this.cacheTTL.dashboard)) {
      return this.cache.get(cacheKey);
    }

    try {
      // Get projects with potential issues
      const projectFilter = projectIds.length > 0 ? 
        `AND project_id IN ('${projectIds.join("','")}')` : '';

      const query = `
        SELECT 
          project_id,
          project_name,
          total_story_points,
          completed_story_points,
          days_remaining,
          velocity_trend,
          blocked_tasks,
          overdue_tasks
        FROM project_metrics 
        WHERE date = today()
        ${projectFilter}
        ORDER BY project_name
      `;

      const result = await ClickHouseService.query(query);
      
      const alerts = [];
      
      result.forEach(row => {
        const completionRate = row.total_story_points > 0 ? 
          (row.completed_story_points / row.total_story_points) * 100 : 0;
        
        // Check for various alert conditions
        if (completionRate < 30 && row.days_remaining < 7) {
          alerts.push({
            type: 'warning',
            project: row.project_name,
            message: `Low completion rate (${completionRate.toFixed(1)}%) with only ${row.days_remaining} days remaining`,
            priority: 'high'
          });
        }
        
        if (row.blocked_tasks > 0) {
          alerts.push({
            type: 'error',
            project: row.project_name,
            message: `${row.blocked_tasks} blocked tasks requiring attention`,
            priority: 'high'
          });
        }
        
        if (row.overdue_tasks > 0) {
          alerts.push({
            type: 'warning',
            project: row.project_name,
            message: `${row.overdue_tasks} overdue tasks`,
            priority: 'medium'
          });
        }
        
        if (row.velocity_trend < -20) {
          alerts.push({
            type: 'warning',
            project: row.project_name,
            message: `Velocity declining by ${Math.abs(row.velocity_trend)}%`,
            priority: 'medium'
          });
        }
      });

      const alertData = {
        alerts,
        totalAlerts: alerts.length,
        highPriorityAlerts: alerts.filter(a => a.priority === 'high').length,
        lastUpdated: new Date()
      };

      this.setCache(cacheKey, alertData, this.cacheTTL.dashboard);
      return alertData;
    } catch (error) {
      logger.error(`Failed to get dashboard alerts:`, error);
      return { alerts: [], totalAlerts: 0, highPriorityAlerts: 0, lastUpdated: new Date() };
    }
  }

  /**
   * Get dashboard summary
   */
  async getDashboardSummary(projectIds) {
    const cacheKey = `dashboard_summary_${projectIds.join(',')}`;
    
    if (this.isCacheValid(cacheKey, this.cacheTTL.dashboard)) {
      return this.cache.get(cacheKey);
    }

    try {
      const projectFilter = projectIds.length > 0 ? 
        `WHERE project_id IN ('${projectIds.join("','")}')` : '';

      const query = `
        SELECT 
          COUNT(DISTINCT project_id) as total_projects,
          SUM(total_story_points) as total_story_points,
          SUM(completed_story_points) as completed_story_points,
          SUM(total_tasks) as total_tasks,
          SUM(completed_tasks) as completed_tasks,
          SUM(team_size) as total_team_members,
          SUM(active_sprints) as active_sprints,
          AVG(velocity_per_person) as avg_velocity_per_person,
          AVG(cycle_time_avg) as avg_cycle_time,
          AVG(lead_time_avg) as avg_lead_time
        FROM project_metrics 
        ${projectFilter}
        AND date = today()
      `;

      const result = await ClickHouseService.query(query);
      
      if (result.length === 0) {
        return { totalProjects: 0, totalStoryPoints: 0, completedStoryPoints: 0, totalTasks: 0, completedTasks: 0, totalTeamMembers: 0, activeSprints: 0, avgVelocityPerPerson: 0, avgCycleTime: 0, avgLeadTime: 0, overallCompletionRate: 0, lastUpdated: new Date() };
      }

      const row = result[0];
      const summaryData = {
        totalProjects: row.total_projects,
        totalStoryPoints: row.total_story_points,
        completedStoryPoints: row.completed_story_points,
        totalTasks: row.total_tasks,
        completedTasks: row.completed_tasks,
        totalTeamMembers: row.total_team_members,
        activeSprints: row.active_sprints,
        avgVelocityPerPerson: row.avg_velocity_per_person,
        avgCycleTime: row.avg_cycle_time,
        avgLeadTime: row.avg_lead_time,
        overallCompletionRate: row.total_story_points > 0 ? 
          (row.completed_story_points / row.total_story_points) * 100 : 0,
        lastUpdated: new Date()
      };

      this.setCache(cacheKey, summaryData, this.cacheTTL.dashboard);
      return summaryData;
    } catch (error) {
      logger.error(`Failed to get dashboard summary:`, error);
      return { totalProjects: 0, totalStoryPoints: 0, completedStoryPoints: 0, totalTasks: 0, completedTasks: 0, totalTeamMembers: 0, activeSprints: 0, avgVelocityPerPerson: 0, avgCycleTime: 0, avgLeadTime: 0, overallCompletionRate: 0, lastUpdated: new Date() };
    }
  }

  // ==================== UTILITY METHODS ====================

  /**
   * Check if cache is valid
   */
  isCacheValid(key, ttl) {
    if (!this.cache.has(key) || !this.cacheTimestamps.has(key)) {
      return false;
    }
    
    const timestamp = this.cacheTimestamps.get(key);
    return (Date.now() - timestamp) < ttl;
  }

  /**
   * Set cache with timestamp
   */
  setCache(key, data, ttl) {
    this.cache.set(key, data);
    this.cacheTimestamps.set(key, Date.now());
    
    // Auto-cleanup after TTL expires
    setTimeout(() => {
      this.cache.delete(key);
      this.cacheTimestamps.delete(key);
    }, ttl);
  }

  /**
   * Aggregate data by field
   */
  aggregateByField(data, field) {
    const aggregated = {};
    data.forEach(row => {
      const key = row[field];
      if (!aggregated[key]) {
        aggregated[key] = { count: 0, total_story_points: 0 };
      }
      aggregated[key].count += row.count;
      aggregated[key].total_story_points += row.total_story_points || 0;
    });
    return aggregated;
  }

  /**
   * Get empty burndown data structure
   */
  getEmptyBurndownData() {
    return {
      dates: [],
      remainingStoryPoints: [],
      remainingTasks: [],
      completedStoryPoints: [],
      completedTasks: [],
      idealRemaining: [],
      lastUpdated: new Date()
    };
  }

  /**
   * Get empty velocity data structure
   */
  getEmptyVelocityData() {
    return {
      sprints: [],
      plannedStoryPoints: [],
      completedStoryPoints: [],
      plannedTasks: [],
      completedTasks: [],
      averageVelocity: 0,
      lastUpdated: new Date()
    };
  }

  /**
   * Get empty task data structure
   */
  getEmptyTaskData() {
    return {
      byStatus: {},
      byPriority: {},
      totalTasks: 0,
      averageStoryPoints: 0,
      lastUpdated: new Date()
    };
  }

  /**
   * Get empty progress data structure
   */
  getEmptyProgressData() {
    return {
      totalStoryPoints: 0,
      completedStoryPoints: 0,
      totalTasks: 0,
      completedTasks: 0,
      daysElapsed: 0,
      totalDays: 0,
      teamSize: 0,
      status: 'unknown',
      completionRate: 0,
      timeProgress: 0,
      lastUpdated: new Date()
    };
  }

  /**
   * Get empty productivity data structure
   */
  getEmptyProductivityData() {
    return {
      dates: [],
      storyPointsCompleted: [],
      tasksCompleted: [],
      teamSize: [],
      velocityPerPerson: [],
      avgCycleTime: [],
      avgLeadTime: [],
      totalStoryPoints: 0,
      totalTasks: 0,
      averageVelocity: 0,
      lastUpdated: new Date()
    };
  }

  /**
   * Clear all cache
   */
  clearCache() {
    this.cache.clear();
    this.cacheTimestamps.clear();
    logger.info('Metrics cache cleared');
  }

  /**
   * Get cache statistics
   */
  getCacheStats() {
    return {
      cacheSize: this.cache.size,
      cacheKeys: Array.from(this.cache.keys())
    };
  }
}

module.exports = new MetricsDataProvider();