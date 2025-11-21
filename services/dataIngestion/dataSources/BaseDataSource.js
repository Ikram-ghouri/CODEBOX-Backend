const EventEmitter = require('events');
const logger = require('../../../utils/logger');

/**
 * Base class for all data sources
 */
class BaseDataSource extends EventEmitter {
  constructor(config) {
    super();
    this.config = config;
    this.id = config.id;
    this.name = config.name;
    this.type = config.type;
    this.enabled = config.enabled !== false;
    
    this.status = 'inactive';
    this.lastFetch = null;
    this.lastError = null;
    this.metrics = {
      totalFetches: 0,
      successfulFetches: 0,
      failedFetches: 0,
      totalRecords: 0,
      averageResponseTime: 0
    };
  }

  /**
   * Initialize the data source
   * Must be implemented by subclasses
   */
  async initialize() {
    throw new Error('initialize() must be implemented by subclass');
  }

  /**
   * Fetch data from the source
   * Must be implemented by subclasses
   */
  async fetchData() {
    throw new Error('fetchData() must be implemented by subclass');
  }

  /**
   * Test connection to the data source
   * Must be implemented by subclasses
   */
  async testConnection() {
    throw new Error('testConnection() must be implemented by subclass');
  }

  /**
   * Get the health status of the data source
   */
  async getHealthStatus() {
    try {
      const connectionTest = await this.testConnection();
      
      return {
        status: connectionTest.success ? 'healthy' : 'unhealthy',
        lastFetch: this.lastFetch,
        lastError: this.lastError,
        metrics: this.metrics,
        connectionTest
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        lastFetch: this.lastFetch,
        lastError: { message: error.message, timestamp: new Date() },
        metrics: this.metrics
      };
    }
  }

  /**
   * Update metrics after a fetch operation
   */
  updateMetrics(success, recordCount = 0, responseTime = 0) {
    this.metrics.totalFetches++;
    
    if (success) {
      this.metrics.successfulFetches++;
      this.metrics.totalRecords += recordCount;
      this.lastFetch = new Date();
    } else {
      this.metrics.failedFetches++;
    }

    // Update average response time
    if (responseTime > 0) {
      const totalTime = this.metrics.averageResponseTime * (this.metrics.totalFetches - 1) + responseTime;
      this.metrics.averageResponseTime = totalTime / this.metrics.totalFetches;
    }
  }

  /**
   * Set error status
   */
  setError(error) {
    this.status = 'error';
    this.lastError = {
      message: error.message,
      timestamp: new Date()
    };
    this.emit('error', error);
  }

  /**
   * Clear error status
   */
  clearError() {
    this.status = 'active';
    this.lastError = null;
  }

  /**
   * Get configuration (sanitized)
   */
  getConfig() {
    const sanitized = { ...this.config };
    
    // Remove sensitive fields
    delete sanitized.apiToken;
    delete sanitized.token;
    delete sanitized.password;
    delete sanitized.secret;
    
    return sanitized;
  }

  /**
   * Update configuration
   */
  async updateConfig(newConfig) {
    this.config = { ...this.config, ...newConfig };
    await this.initialize();
  }

  /**
   * Cleanup resources
   */
  async cleanup() {
    this.status = 'inactive';
    this.removeAllListeners();
  }

  /**
   * Common error handling
   */
  handleError(error, context = '') {
    const errorMessage = `${this.type} data source error${context ? ` (${context})` : ''}: ${error.message}`;
    logger.error(errorMessage, { dataSourceId: this.id, error: error.stack });
    this.setError(new Error(errorMessage));
    return false;
  }

  /**
   * Common rate limit check
   */
  async checkRateLimit() {
    if (this.config.rateLimit) {
      const RateLimiter = require('../RateLimiter');
      return await RateLimiter.checkLimit(this.id, this.config.rateLimit);
    }
    return true;
  }

  /**
   * Parse API response with error handling
   */
  parseApiResponse(response, context = '') {
    try {
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      return response.json();
    } catch (error) {
      this.handleError(error, context);
      throw error;
    }
  }

  /**
   * Make HTTP request with common headers and error handling
   */
  async makeRequest(url, options = {}) {
    const startTime = Date.now();
    
    try {
      const response = await fetch(url, {
        ...options,
        headers: {
          'User-Agent': 'Scrum-Reporting-Tool/1.0',
          ...options.headers
        }
      });

      const responseTime = Date.now() - startTime;
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      this.updateMetrics(true, Array.isArray(data) ? data.length : 1, responseTime);
      
      return data;
    } catch (error) {
      const responseTime = Date.now() - startTime;
      this.updateMetrics(false, 0, responseTime);
      throw error;
    }
  }
}

module.exports = BaseDataSource;