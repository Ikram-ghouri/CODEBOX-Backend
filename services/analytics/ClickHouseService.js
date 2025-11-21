const { ClickHouse } = require('clickhouse');
const logger = require('../../utils/logger');

/**
 * ClickHouse Analytics Service
 * Handles all analytics database operations and time-series data
 */
class AnalyticsService {
  constructor() {
    this.clickhouse = null;
    this.isConnected = false;
    this.retryAttempts = 0;
    this.maxRetries = 5;
    this.retryDelay = 5000; // 5 seconds
  }

  /**
   * Initialize ClickHouse connection
   */
  async initialize() {
    try {
      const config = {
        host: process.env.CLICKHOUSE_HOST || 'localhost',
        port: process.env.CLICKHOUSE_PORT || 8123,
        auth: {
          username: process.env.CLICKHOUSE_USER || 'analytics_user',
          password: process.env.CLICKHOUSE_PASSWORD || 'analytics_password'
        },
        database: process.env.CLICKHOUSE_DATABASE || 'analytics',
        format: 'json',
        config: {
          session_timeout: 60,
          output_format_json_quote_64bit_integers: 0,
          enable_http_compression: 1
        }
      };

      this.clickhouse = new ClickHouse(config);
      
      // Test connection
      await this.testConnection();
      this.isConnected = true;
      this.retryAttempts = 0;
      
      logger.info('ClickHouse Analytics Service initialized successfully');
      return true;
    } catch (error) {
      logger.error('Failed to initialize ClickHouse:', error);
      await this.handleConnectionError();
      return false;
    }
  }

  /**
   * Test ClickHouse connection
   */
  async testConnection() {
    try {
      const result = await this.clickhouse.query('SELECT 1 as test').toPromise();
      return result.length > 0;
    } catch (error) {
      throw new Error(`ClickHouse connection test failed: ${error.message}`);
    }
  }

  /**
   * Handle connection errors with retry logic
   */
  async handleConnectionError() {
    if (this.retryAttempts < this.maxRetries) {
      this.retryAttempts++;
      logger.warn(`ClickHouse connection failed. Retrying in ${this.retryDelay}ms (attempt ${this.retryAttempts}/${this.maxRetries})`);
      
      setTimeout(async () => {
        await this.initialize();
      }, this.retryDelay);
    } else {
      logger.error('Max retry attempts reached. ClickHouse service unavailable.');
      this.isConnected = false;
    }
  }

  /**
   * Execute query with error handling
   */
  async query(sql, params = {}) {
    if (!this.isConnected) {
      throw new Error('ClickHouse service not connected');
    }

    try {
      const result = await this.clickhouse.query(sql, params).toPromise();
      return result;
    } catch (error) {
      logger.error('ClickHouse query failed:', { sql, error: error.message });
      throw error;
    }
  }

  /**
   * Insert project metrics
   */
  async insertProjectMetrics(projectMetrics) {
    const sql = `
      INSERT INTO project_metrics (
        project_id, project_name, date, timestamp,
        total_tasks, completed_tasks, in_progress_tasks, todo_tasks, blocked_tasks,
        total_story_points, completed_story_points, remaining_story_points,
        active_sprints, completed_sprints, team_size, active_members,
        completion_rate, velocity, estimation_accuracy,
        estimated_hours, actual_hours
      ) VALUES
    `;
    
    const values = projectMetrics.map(metric => [
      metric.projectId, metric.projectName, metric.date, metric.timestamp || new Date(),
      metric.totalTasks, metric.completedTasks, metric.inProgressTasks, metric.todoTasks, metric.blockedTasks,
      metric.totalStoryPoints, metric.completedStoryPoints, metric.remainingStoryPoints,
      metric.activeSprints, metric.completedSprints, metric.teamSize, metric.activeMembers,
      metric.completionRate, metric.velocity, metric.estimationAccuracy,
      metric.estimatedHours, metric.actualHours
    ]);

    return await this.query(sql, { values });
  }

  /**
   * Insert sprint metrics
   */
  async insertSprintMetrics(sprintMetrics) {
    const sql = `
      INSERT INTO sprint_metrics (
        sprint_id, project_id, sprint_name, sprint_number, date, timestamp,
        start_date, end_date, status,
        planned_story_points, committed_story_points, completed_story_points, remaining_story_points,
        ideal_remaining_points, day_number, working_days, days_remaining,
        total_tasks, completed_tasks, in_progress_tasks, todo_tasks, blocked_tasks,
        added_tasks, removed_tasks, bugs_found, bugs_fixed, bugs_remaining,
        team_capacity, team_utilization
      ) VALUES
    `;

    const values = sprintMetrics.map(metric => [
      metric.sprintId, metric.projectId, metric.sprintName, metric.sprintNumber, metric.date, metric.timestamp || new Date(),
      metric.startDate, metric.endDate, metric.status,
      metric.plannedStoryPoints, metric.committedStoryPoints, metric.completedStoryPoints, metric.remainingStoryPoints,
      metric.idealRemainingPoints, metric.dayNumber, metric.workingDays, metric.daysRemaining,
      metric.totalTasks, metric.completedTasks, metric.inProgressTasks, metric.todoTasks, metric.blockedTasks,
      metric.addedTasks, metric.removedTasks, metric.bugsFound, metric.bugsFixed, metric.bugsRemaining,
      metric.teamCapacity, metric.teamUtilization
    ]);

    return await this.query(sql, { values });
  }

  /**
   * Insert burndown data
   */
  async insertBurndownData(burndownData) {
    const sql = `
      INSERT INTO burndown_data (
        sprint_id, project_id, date, day_number, timestamp,
        remaining_story_points, completed_story_points, ideal_remaining_points,
        added_story_points, removed_story_points, scope_changes, scope_change_impact
      ) VALUES
    `;

    const values = burndownData.map(data => [
      data.sprintId, data.projectId, data.date, data.dayNumber, data.timestamp || new Date(),
      data.remainingStoryPoints, data.completedStoryPoints, data.idealRemainingPoints,
      data.addedStoryPoints, data.removedStoryPoints, data.scopeChanges, data.scopeChangeImpact
    ]);

    return await this.query(sql, { values });
  }

  /**
   * Get project analytics with time range
   */
  async getProjectAnalytics(projectId, startDate, endDate) {
    const sql = `
      SELECT 
        date,
        total_tasks,
        completed_tasks,
        completion_rate,
        velocity,
        total_story_points,
        completed_story_points,
        team_size
      FROM project_metrics
      WHERE project_id = {projectId:String}
        AND date >= {startDate:Date}
        AND date <= {endDate:Date}
      ORDER BY date ASC
    `;

    return await this.query(sql, { projectId, startDate, endDate });
  }

  /**
   * Get sprint burndown data
   */
  async getSprintBurndown(sprintId) {
    const sql = `
      SELECT 
        date,
        day_number,
        remaining_story_points,
        completed_story_points,
        ideal_remaining_points,
        scope_changes
      FROM burndown_data
      WHERE sprint_id = {sprintId:String}
      ORDER BY date ASC
    `;

    return await this.query(sql, { sprintId });
  }

  /**
   * Get velocity trends for project
   */
  async getVelocityTrends(projectId, sprintCount = 10) {
    const sql = `
      SELECT 
        sprint_number,
        sprint_name,
        start_date,
        end_date,
        planned_velocity,
        committed_velocity,
        completed_velocity,
        commitment_reliability
      FROM velocity_metrics
      WHERE project_id = {projectId:String}
      ORDER BY sprint_number DESC
      LIMIT {sprintCount:UInt8}
    `;

    return await this.query(sql, { projectId, sprintCount });
  }

  /**
   * Get team performance metrics
   */
  async getTeamPerformanceMetrics(projectId, startDate, endDate) {
    const sql = `
      SELECT 
        user_id,
        user_name,
        role,
        sum(tasks_completed) as total_tasks_completed,
        sum(story_points_completed) as total_points_completed,
        avg(utilization_rate) as avg_utilization,
        sum(hours_logged) as total_hours_logged
      FROM team_member_metrics
      WHERE project_id = {projectId:String}
        AND date >= {startDate:Date}
        AND date <= {endDate:Date}
      GROUP BY user_id, user_name, role
      ORDER BY total_points_completed DESC
    `;

    return await this.query(sql, { projectId, startDate, endDate });
  }

  /**
   * Get cumulative flow data
   */
  async getCumulativeFlowData(projectId, startDate, endDate) {
    const sql = `
      SELECT 
        date,
        todo_count,
        in_progress_count,
        review_count,
        done_count,
        blocked_count,
        todo_points,
        in_progress_points,
        review_points,
        done_points,
        blocked_points
      FROM cumulative_flow_data
      WHERE project_id = {projectId:String}
        AND date >= {startDate:Date}
        AND date <= {endDate:Date}
      ORDER BY date ASC
    `;

    return await this.query(sql, { projectId, startDate, endDate });
  }

  /**
   * Get cycle time metrics
   */
  async getCycleTimeMetrics(projectId, startDate, endDate) {
    const sql = `
      SELECT 
        task_type,
        priority,
        avg(cycle_time_days) as avg_cycle_time,
        percentile(cycle_time_days, 0.5) as median_cycle_time,
        percentile(cycle_time_days, 0.95) as p95_cycle_time,
        count() as task_count
      FROM task_metrics
      WHERE project_id = {projectId:String}
        AND completed_date >= {startDate:Date}
        AND completed_date <= {endDate:Date}
        AND cycle_time_days IS NOT NULL
      GROUP BY task_type, priority
      ORDER BY task_type, priority
    `;

    return await this.query(sql, { projectId, startDate, endDate });
  }

  /**
   * Close connection
   */
  async close() {
    if (this.clickhouse) {
      // ClickHouse client doesn't have explicit close method
      this.isConnected = false;
      logger.info('ClickHouse Analytics Service closed');
    }
  }
}

module.exports = new AnalyticsService();