const ChartConfigService = require('./ChartConfigService');
const D3Service = require('./D3Service');
const MetricsDataProvider = require('../realtime/MetricsDataProvider');
const fs = require('fs').promises;
const path = require('path');
const logger = require('../../utils/logger');

/**
 * Visualization Manager
 * Orchestrates chart generation, caching, and export functionality
 */
class VisualizationManager {
  constructor() {
    this.chartCache = new Map();
    this.cacheTimestamps = new Map();
    this.cacheTTL = 300000; // 5 minutes
    this.exportFormats = ['png', 'jpg', 'pdf', 'svg'];
    this.isInitialized = false;
  }

  /**
   * Initialize visualization service
   */
  async initialize() {
    try {
      // Create charts directory
      await this.ensureChartsDirectory();
      
      // Test both services
      const chartHealth = await ChartConfigService.healthCheck();
      const d3Health = await D3Service.healthCheck();
      
      if (chartHealth.status !== 'healthy' || d3Health.status !== 'healthy') {
        throw new Error('Visualization services health check failed');
      }

      this.isInitialized = true;
      logger.info('Visualization Manager initialized successfully');
      return true;
    } catch (error) {
      logger.error('Failed to initialize Visualization Manager:', error);
      return false;
    }
  }

  /**
   * Generate comprehensive dashboard charts
   */
  async generateDashboardCharts(projectId, options = {}) {
    try {
      const cacheKey = `dashboard_${projectId}`;
      
      // Check cache first
      if (this.isCacheValid(cacheKey)) {
        logger.info(`Returning cached dashboard charts for project ${projectId}`);
        return this.chartCache.get(cacheKey);
      }

      logger.info(`Generating dashboard charts for project ${projectId}`);

      // Get metrics data
      const projectMetrics = await MetricsDataProvider.getProjectMetrics(projectId, [
        'burndown', 'velocity', 'tasks', 'sprints'
      ]);
      
      const teamMetrics = await MetricsDataProvider.getTeamMetrics(projectId, [
        'performance', 'utilization', 'productivity'
      ]);

      // Generate chart configurations
      const chartConfigs = {};

      // 1. Burndown Chart Configuration
      if (projectMetrics.burndown) {
        chartConfigs.burndown = ChartConfigService.generateBurndownChartConfig(
          projectMetrics.burndown,
          { title: 'Project Burndown Chart', ...options }
        );
      }

      // 2. Advanced Burndown with Trends (D3.js)
      if (projectMetrics.burndown) {
        chartConfigs.advancedBurndown = await D3Service.generateAdvancedBurndownChart(
          projectMetrics.burndown,
          { title: 'Advanced Burndown Analysis', ...options }
        );
      }

      // 3. Velocity Trends Configuration
      if (projectMetrics.velocity) {
        chartConfigs.velocity = ChartConfigService.generateVelocityChartConfig(
          projectMetrics.velocity,
          { title: 'Team Velocity Trends', ...options }
        );
      }

      // 4. Advanced Velocity Analysis (D3.js)
      if (projectMetrics.velocity) {
        chartConfigs.advancedVelocity = await D3Service.generateVelocityTrendsChart(
          projectMetrics.velocity,
          { title: 'Statistical Velocity Analysis', ...options }
        );
      }

      // 5. Task Distribution Configuration
      if (projectMetrics.tasks) {
        chartConfigs.taskDistribution = ChartConfigService.generateTaskDistributionChartConfig(
          projectMetrics.tasks,
          { title: 'Task Distribution by Status', ...options }
        );
      }

      // 6. Team Performance Radar Configuration
      if (teamMetrics.performance) {
        chartConfigs.teamPerformance = ChartConfigService.generateTeamPerformanceChartConfig(
          teamMetrics.performance,
          { title: 'Team Performance Comparison', ...options }
        );
      }

      // 7. Team Performance Heatmap (D3.js)
      if (teamMetrics.performance) {
        chartConfigs.teamHeatmap = await D3Service.generateTeamPerformanceHeatmap(
          teamMetrics.performance,
          { title: 'Team Performance Heatmap', ...options }
        );
      }

      // 8. Cycle Time Analysis Configuration
      if (teamMetrics.productivity) {
        chartConfigs.cycleTime = ChartConfigService.generateCycleTimeChartConfig(
          teamMetrics.productivity,
          { title: 'Cycle Time and Lead Time Analysis', ...options }
        );
      }

      // Cache results
      this.setCache(cacheKey, chartConfigs);

      logger.info(`Generated ${Object.keys(chartConfigs).length} chart configurations for project ${projectId}`);
      return chartConfigs;
    } catch (error) {
      logger.error(`Failed to generate dashboard charts for project ${projectId}:`, error);
      throw error;
    }
  }

  /**
   * Generate sprint-specific charts
   */
  async generateSprintCharts(sprintId, projectId, options = {}) {
    try {
      const cacheKey = `sprint_${sprintId}`;
      
      if (this.isCacheValid(cacheKey)) {
        logger.info(`Returning cached sprint charts for sprint ${sprintId}`);
        return this.chartCache.get(cacheKey);
      }

      logger.info(`Generating sprint charts for sprint ${sprintId}`);

      // Get sprint metrics
      const sprintMetrics = await MetricsDataProvider.getSprintMetrics(sprintId, [
        'burndown', 'progress', 'velocity', 'tasks'
      ]);

      const chartConfigs = {};

      // 1. Sprint Burndown Configuration
      if (sprintMetrics.burndown) {
        chartConfigs.burndown = ChartConfigService.generateBurndownChartConfig(
          sprintMetrics.burndown,
          { title: 'Sprint Burndown Chart', ...options }
        );
      }

      // 2. Advanced Sprint Burndown (D3.js)
      if (sprintMetrics.burndown) {
        chartConfigs.advancedBurndown = await D3Service.generateAdvancedBurndownChart(
          sprintMetrics.burndown,
          { title: 'Sprint Burndown with Trend Analysis', ...options }
        );
      }

      // 3. Sprint Task Distribution Configuration
      if (sprintMetrics.tasks) {
        chartConfigs.taskDistribution = ChartConfigService.generateTaskDistributionChartConfig(
          sprintMetrics.tasks,
          { title: 'Sprint Task Distribution', ...options }
        );
      }

      // 4. Sprint Velocity Configuration
      if (sprintMetrics.velocity) {
        chartConfigs.velocity = ChartConfigService.generateVelocityChartConfig(
          sprintMetrics.velocity,
          { title: 'Sprint Velocity Analysis', ...options }
        );
      }

      this.setCache(cacheKey, chartConfigs);

      logger.info(`Generated ${Object.keys(chartConfigs).length} chart configurations for sprint ${sprintId}`);
      return chartConfigs;
    } catch (error) {
      logger.error(`Failed to generate sprint charts for sprint ${sprintId}:`, error);
      throw error;
    }
  }

  /**
   * Generate team analytics charts
   */
  async generateTeamCharts(projectId, options = {}) {
    try {
      const cacheKey = `team_${projectId}`;
      
      if (this.isCacheValid(cacheKey)) {
        logger.info(`Returning cached team charts for project ${projectId}`);
        return this.chartCache.get(cacheKey);
      }

      logger.info(`Generating team charts for project ${projectId}`);

      // Get team metrics
      const teamMetrics = await MetricsDataProvider.getTeamMetrics(projectId, [
        'performance', 'utilization', 'productivity'
      ]);

      const charts = {};

      // 1. Team Performance Radar
      if (teamMetrics.performance) {
        charts.performance = await ChartService.generateTeamPerformanceChart(
          teamMetrics.performance,
          { title: 'Team Performance Analysis', ...options }
        );
      }

      // 2. Team Performance Heatmap
      if (teamMetrics.performance) {
        charts.heatmap = await D3Service.generateTeamPerformanceHeatmap(
          teamMetrics.performance,
          { title: 'Detailed Team Performance Heatmap', ...options }
        );
      }

      // 3. Productivity Trends
      if (teamMetrics.productivity) {
        charts.productivity = await ChartService.generateCycleTimeChart(
          teamMetrics.productivity,
          { title: 'Team Productivity Trends', ...options }
        );
      }

      this.setCache(cacheKey, charts);

      logger.info(`Generated ${Object.keys(charts).length} charts for team analysis`);
      return charts;
    } catch (error) {
      logger.error(`Failed to generate team charts for project ${projectId}:`, error);
      throw error;
    }
  }

  /**
   * Generate cumulative flow diagram
   */
  async generateCumulativeFlowDiagram(projectId, options = {}) {
    try {
      const cacheKey = `cfd_${projectId}`;
      
      if (this.isCacheValid(cacheKey)) {
        return this.chartCache.get(cacheKey);
      }

      logger.info(`Generating cumulative flow diagram for project ${projectId}`);

      // Get cumulative flow data (this would need to be implemented in MetricsDataProvider)
      const cfdData = await this.getCumulativeFlowData(projectId);

      const charts = {};

      // 1. Basic Cumulative Flow (Chart.js)
      charts.basic = await ChartService.generateCumulativeFlowChart(
        cfdData,
        { title: 'Cumulative Flow Diagram', ...options }
      );

      // 2. Advanced CFD with Flow Analysis (D3.js)
      charts.advanced = await D3Service.generateCumulativeFlowDiagram(
        cfdData,
        { title: 'Advanced Cumulative Flow Analysis', ...options }
      );

      this.setCache(cacheKey, charts);
      return charts;
    } catch (error) {
      logger.error(`Failed to generate cumulative flow diagram for project ${projectId}:`, error);
      throw error;
    }
  }

  /**
   * Export chart to file
   */
  async exportChart(chartType, chartId, format = 'png', options = {}) {
    try {
      const chart = this.chartCache.get(chartId);
      if (!chart) {
        throw new Error(`Chart not found: ${chartId}`);
      }

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `${chartType}_${timestamp}.${format}`;
      const filePath = path.join(__dirname, '../../uploads/charts', filename);

      let exportResult;

      switch (format) {
        case 'png':
          if (chart.buffer) {
            // Chart.js buffer
            await fs.writeFile(filePath, chart.buffer);
            exportResult = { filePath, filename };
          } else if (chart.svg) {
            // D3.js SVG - would need conversion service
            exportResult = await this.convertSVGToImage(chart.svg, filePath, format);
          }
          break;

        case 'svg':
          if (chart.svg) {
            await fs.writeFile(filePath, chart.svg);
            exportResult = { filePath, filename };
          } else {
            throw new Error('SVG export not available for this chart type');
          }
          break;

        case 'pdf':
          exportResult = await this.exportToPDF(chart, filePath);
          break;

        default:
          throw new Error(`Unsupported export format: ${format}`);
      }

      logger.info(`Chart exported successfully: ${filename}`);
      return exportResult;
    } catch (error) {
      logger.error(`Failed to export chart:`, error);
      throw error;
    }
  }

  /**
   * Generate chart bundle for reports
   */
  async generateReportBundle(projectId, includeAdvanced = true, options = {}) {
    try {
      logger.info(`Generating comprehensive chart bundle for project ${projectId}`);

      const bundle = {
        dashboard: await this.generateDashboardCharts(projectId, options),
        team: await this.generateTeamCharts(projectId, options)
      };

      if (includeAdvanced) {
        bundle.cumulativeFlow = await this.generateCumulativeFlowDiagram(projectId, options);
      }

      // Get all active sprints for the project
      const activeSprints = await this.getActiveSprintsForProject(projectId);
      bundle.sprints = {};

      for (const sprint of activeSprints) {
        bundle.sprints[sprint.id] = await this.generateSprintCharts(
          sprint.id, 
          projectId, 
          options
        );
      }

      logger.info(`Generated complete chart bundle with ${Object.keys(bundle).length} chart categories`);
      return bundle;
    } catch (error) {
      logger.error(`Failed to generate report bundle for project ${projectId}:`, error);
      throw error;
    }
  }

  /**
   * Clear cache for specific project or all
   */
  clearCache(projectId = null) {
    if (projectId) {
      const keysToDelete = [];
      for (const key of this.chartCache.keys()) {
        if (key.includes(projectId)) {
          keysToDelete.push(key);
        }
      }
      
      keysToDelete.forEach(key => {
        this.chartCache.delete(key);
        this.cacheTimestamps.delete(key);
      });
      
      logger.info(`Cleared cache for project ${projectId}`);
    } else {
      this.chartCache.clear();
      this.cacheTimestamps.clear();
      logger.info('Cleared all chart cache');
    }
  }

  // ==================== UTILITY METHODS ====================

  /**
   * Check if cache is valid
   */
  isCacheValid(key) {
    if (!this.chartCache.has(key) || !this.cacheTimestamps.has(key)) {
      return false;
    }
    
    const timestamp = this.cacheTimestamps.get(key);
    return (Date.now() - timestamp) < this.cacheTTL;
  }

  /**
   * Set cache with timestamp
   */
  setCache(key, data) {
    this.chartCache.set(key, data);
    this.cacheTimestamps.set(key, Date.now());
    
    // Auto-cleanup after TTL
    setTimeout(() => {
      this.chartCache.delete(key);
      this.cacheTimestamps.delete(key);
    }, this.cacheTTL);
  }

  /**
   * Ensure charts directory exists
   */
  async ensureChartsDirectory() {
    const chartsDir = path.join(__dirname, '../../uploads/charts');
    try {
      await fs.access(chartsDir);
    } catch {
      await fs.mkdir(chartsDir, { recursive: true });
      logger.info('Created charts directory');
    }
  }

  /**
   * Get cumulative flow data (placeholder - would need implementation)
   */
  async getCumulativeFlowData(projectId) {
    // This would query the analytics database for cumulative flow data
    return {
      dates: ['2025-10-01', '2025-10-02', '2025-10-03'],
      cumulativeData: {
        'To Do': [20, 18, 15],
        'In Progress': [5, 7, 8],
        'Review': [2, 3, 4],
        'Done': [0, 2, 5]
      }
    };
  }

  /**
   * Get active sprints for project (placeholder)
   */
  async getActiveSprintsForProject(projectId) {
    // This would query the database for active sprints
    return [
      { id: 'sprint1', name: 'Sprint 1' },
      { id: 'sprint2', name: 'Sprint 2' }
    ];
  }

  /**
   * Convert SVG to image (placeholder)
   */
  async convertSVGToImage(svg, filePath, format) {
    // This would use a service like puppeteer or sharp to convert SVG to image
    await fs.writeFile(filePath, svg);
    return { filePath, filename: path.basename(filePath) };
  }

  /**
   * Export to PDF (placeholder)
   */
  async exportToPDF(chart, filePath) {
    // This would use a service to convert chart to PDF
    return { filePath, filename: path.basename(filePath) };
  }

  /**
   * Get cache statistics
   */
  getCacheStats() {
    return {
      cacheSize: this.chartCache.size,
      cacheKeys: Array.from(this.chartCache.keys()),
      cacheTTL: this.cacheTTL
    };
  }

  /**
   * Health check
   */
  async healthCheck() {
    try {
      const chartHealth = await ChartService.healthCheck();
      const d3Health = await D3Service.healthCheck();

      return {
        status: this.isInitialized && 
                chartHealth.status === 'healthy' && 
                d3Health.status === 'healthy' ? 'healthy' : 'error',
        service: 'VisualizationManager',
        components: {
          chartService: chartHealth,
          d3Service: d3Health
        },
        cache: this.getCacheStats(),
        timestamp: new Date()
      };
    } catch (error) {
      return {
        status: 'error',
        service: 'VisualizationManager',
        error: error.message,
        timestamp: new Date()
      };
    }
  }

  /**
   * Shutdown visualization service
   */
  async shutdown() {
    logger.info('Shutting down Visualization Manager...');
    
    // Clear all caches
    this.clearCache();
    
    this.isInitialized = false;
    logger.info('Visualization Manager shutdown complete');
  }
}

module.exports = new VisualizationManager();