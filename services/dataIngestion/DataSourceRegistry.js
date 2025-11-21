const logger = require('../../utils/logger');
const JiraDataSource = require('./dataSources/JiraDataSource');
const GitHubDataSource = require('./dataSources/GitHubDataSource');
const GitLabDataSource = require('./dataSources/GitLabDataSource');

/**
 * Registry for managing different data source types
 */
class DataSourceRegistry {
  constructor() {
    this.dataSources = new Map();
    this.dataSourceTypes = new Map();
    this.isInitialized = false;
  }

  async initialize() {
    // Register supported data source types
    this.registerDataSourceType('jira', JiraDataSource);
    this.registerDataSourceType('github', GitHubDataSource);
    this.registerDataSourceType('gitlab', GitLabDataSource);

    this.isInitialized = true;
    logger.info('Data Source Registry initialized');
  }

  /**
   * Register a new data source type
   */
  registerDataSourceType(type, dataSourceClass) {
    this.dataSourceTypes.set(type, dataSourceClass);
    logger.debug(`Registered data source type: ${type}`);
  }

  /**
   * Register a new data source instance
   */
  async register(config) {
    try {
      const DataSourceClass = this.dataSourceTypes.get(config.type);
      if (!DataSourceClass) {
        throw new Error(`Unsupported data source type: ${config.type}`);
      }

      const dataSource = new DataSourceClass(config);
      await dataSource.initialize();

      this.dataSources.set(config.id, dataSource);
      
      logger.info(`Registered data source: ${config.id} (${config.type})`);
      return dataSource;
    } catch (error) {
      logger.error(`Failed to register data source ${config.id}:`, error);
      throw error;
    }
  }

  /**
   * Get a data source by ID
   */
  get(id) {
    return this.dataSources.get(id);
  }

  /**
   * Get all registered data sources
   */
  getAll() {
    return Array.from(this.dataSources.values());
  }

  /**
   * Get data sources by type
   */
  getByType(type) {
    return Array.from(this.dataSources.values())
      .filter(dataSource => dataSource.type === type);
  }

  /**
   * Remove a data source
   */
  async unregister(id) {
    const dataSource = this.dataSources.get(id);
    if (dataSource) {
      await dataSource.cleanup();
      this.dataSources.delete(id);
      logger.info(`Unregistered data source: ${id}`);
    }
  }

  /**
   * Test connection to a data source
   */
  async testConnection(id) {
    const dataSource = this.dataSources.get(id);
    if (!dataSource) {
      throw new Error(`Data source ${id} not found`);
    }

    return await dataSource.testConnection();
  }

  /**
   * Get registry statistics
   */
  getStatistics() {
    const stats = {
      totalDataSources: this.dataSources.size,
      byType: {},
      byStatus: { active: 0, inactive: 0, error: 0 }
    };

    for (const dataSource of this.dataSources.values()) {
      // Count by type
      stats.byType[dataSource.type] = (stats.byType[dataSource.type] || 0) + 1;
      
      // Count by status
      switch (dataSource.status) {
        case 'active':
          stats.byStatus.active++;
          break;
        case 'error':
          stats.byStatus.error++;
          break;
        default:
          stats.byStatus.inactive++;
      }
    }

    return stats;
  }

  /**
   * Get health status of all data sources
   */
  async getHealthStatus() {
    const healthChecks = [];
    
    for (const [id, dataSource] of this.dataSources) {
      healthChecks.push(
        dataSource.getHealthStatus().then(health => ({
          id,
          type: dataSource.type,
          ...health
        })).catch(error => ({
          id,
          type: dataSource.type,
          status: 'unhealthy',
          error: error.message
        }))
      );
    }

    return await Promise.all(healthChecks);
  }

  /**
   * Shutdown all data sources
   */
  async shutdown() {
    logger.info('Shutting down Data Source Registry...');
    
    const shutdownPromises = [];
    for (const dataSource of this.dataSources.values()) {
      shutdownPromises.push(dataSource.cleanup());
    }
    
    await Promise.all(shutdownPromises);
    this.dataSources.clear();
    
    logger.info('Data Source Registry shutdown complete');
  }
}

// Singleton instance
const registry = new DataSourceRegistry();

module.exports = registry;