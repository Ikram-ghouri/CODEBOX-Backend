const logger = require('../../utils/logger');

/**
 * Rate limiter for data ingestion
 */
class RateLimiter {
  constructor() {
    this.limits = new Map(); // dataSourceId -> { requests: [], window: ms, maxRequests: number }
    this.globalLimits = {
      maxConcurrentRequests: 50,
      activeRequests: 0
    };
  }

  async initialize() {
    // Clean up expired requests every minute
    setInterval(() => {
      this.cleanupExpiredRequests();
    }, 60000);
    
    logger.info('Rate Limiter initialized');
  }

  /**
   * Check if request is allowed for data source
   */
  async checkLimit(dataSourceId, config = null) {
    try {
      // Check global concurrent request limit
      if (this.globalLimits.activeRequests >= this.globalLimits.maxConcurrentRequests) {
        throw new Error('Global concurrent request limit exceeded');
      }

      // Get or create rate limit tracker for data source
      let limitTracker = this.limits.get(dataSourceId);
      
      if (!limitTracker && config) {
        limitTracker = {
          requests: [],
          window: config.window || 60000, // Default 1 minute window
          maxRequests: config.requests || 100, // Default 100 requests
          config: config
        };
        this.limits.set(dataSourceId, limitTracker);
      }

      if (!limitTracker) {
        // No rate limit configured, allow request
        this.globalLimits.activeRequests++;
        return true;
      }

      const now = Date.now();
      
      // Remove requests outside the current window
      limitTracker.requests = limitTracker.requests.filter(
        requestTime => now - requestTime < limitTracker.window
      );

      // Check if we're within the limit
      if (limitTracker.requests.length >= limitTracker.maxRequests) {
        const oldestRequest = Math.min(...limitTracker.requests);
        const timeUntilReset = limitTracker.window - (now - oldestRequest);
        
        throw new Error(
          `Rate limit exceeded for ${dataSourceId}. ` +
          `${limitTracker.requests.length}/${limitTracker.maxRequests} requests in window. ` +
          `Reset in ${Math.ceil(timeUntilReset / 1000)}s`
        );
      }

      // Record the request
      limitTracker.requests.push(now);
      this.globalLimits.activeRequests++;

      logger.debug(`Rate limit check passed for ${dataSourceId}: ${limitTracker.requests.length}/${limitTracker.maxRequests}`);
      return true;
    } catch (error) {
      logger.warn(`Rate limit check failed for ${dataSourceId}:`, error.message);
      throw error;
    }
  }

  /**
   * Release a request slot (call when request completes)
   */
  releaseRequest() {
    if (this.globalLimits.activeRequests > 0) {
      this.globalLimits.activeRequests--;
    }
  }

  /**
   * Get current rate limit status for a data source
   */
  getStatus(dataSourceId) {
    const limitTracker = this.limits.get(dataSourceId);
    
    if (!limitTracker) {
      return {
        dataSourceId,
        hasLimit: false,
        currentRequests: 0,
        maxRequests: 0,
        window: 0,
        resetTime: null
      };
    }

    const now = Date.now();
    const currentRequests = limitTracker.requests.filter(
      requestTime => now - requestTime < limitTracker.window
    ).length;

    const oldestRequest = limitTracker.requests.length > 0 ? 
      Math.min(...limitTracker.requests) : null;
    
    const resetTime = oldestRequest ? 
      new Date(oldestRequest + limitTracker.window) : null;

    return {
      dataSourceId,
      hasLimit: true,
      currentRequests,
      maxRequests: limitTracker.maxRequests,
      window: limitTracker.window,
      resetTime,
      requestsRemaining: Math.max(0, limitTracker.maxRequests - currentRequests),
      utilizationPercent: Math.round((currentRequests / limitTracker.maxRequests) * 100)
    };
  }

  /**
   * Get status for all data sources
   */
  getAllStatus() {
    const globalStatus = {
      activeRequests: this.globalLimits.activeRequests,
      maxConcurrentRequests: this.globalLimits.maxConcurrentRequests,
      utilizationPercent: Math.round(
        (this.globalLimits.activeRequests / this.globalLimits.maxConcurrentRequests) * 100
      )
    };

    const dataSourceStatuses = Array.from(this.limits.keys()).map(dataSourceId => 
      this.getStatus(dataSourceId)
    );

    return {
      global: globalStatus,
      dataSources: dataSourceStatuses,
      timestamp: new Date()
    };
  }

  /**
   * Update rate limit configuration for a data source
   */
  updateConfig(dataSourceId, config) {
    const limitTracker = this.limits.get(dataSourceId);
    
    if (limitTracker) {
      limitTracker.window = config.window || limitTracker.window;
      limitTracker.maxRequests = config.requests || limitTracker.maxRequests;
      limitTracker.config = config;
    } else {
      this.limits.set(dataSourceId, {
        requests: [],
        window: config.window || 60000,
        maxRequests: config.requests || 100,
        config: config
      });
    }

    logger.info(`Updated rate limit config for ${dataSourceId}: ${config.requests} requests per ${config.window}ms`);
  }

  /**
   * Remove rate limit tracking for a data source
   */
  removeDataSource(dataSourceId) {
    this.limits.delete(dataSourceId);
    logger.info(`Removed rate limit tracking for ${dataSourceId}`);
  }

  /**
   * Get time until rate limit resets for a data source
   */
  getResetTime(dataSourceId) {
    const limitTracker = this.limits.get(dataSourceId);
    
    if (!limitTracker || limitTracker.requests.length === 0) {
      return 0;
    }

    const now = Date.now();
    const oldestRequest = Math.min(...limitTracker.requests);
    const resetTime = oldestRequest + limitTracker.window;
    
    return Math.max(0, resetTime - now);
  }

  /**
   * Wait until rate limit allows next request
   */
  async waitForReset(dataSourceId) {
    const resetTime = this.getResetTime(dataSourceId);
    
    if (resetTime > 0) {
      logger.info(`Waiting ${resetTime}ms for rate limit reset on ${dataSourceId}`);
      await new Promise(resolve => setTimeout(resolve, resetTime));
    }
  }

  /**
   * Check if a burst of requests would exceed rate limit
   */
  canMakeBurstRequests(dataSourceId, requestCount) {
    const limitTracker = this.limits.get(dataSourceId);
    
    if (!limitTracker) {
      return true; // No limit configured
    }

    const now = Date.now();
    const currentRequests = limitTracker.requests.filter(
      requestTime => now - requestTime < limitTracker.window
    ).length;

    return (currentRequests + requestCount) <= limitTracker.maxRequests;
  }

  /**
   * Reserve slots for batch requests
   */
  async reserveBatchSlots(dataSourceId, requestCount) {
    if (!this.canMakeBurstRequests(dataSourceId, requestCount)) {
      throw new Error(`Batch request would exceed rate limit for ${dataSourceId}`);
    }

    const limitTracker = this.limits.get(dataSourceId);
    if (limitTracker) {
      const now = Date.now();
      for (let i = 0; i < requestCount; i++) {
        limitTracker.requests.push(now);
      }
    }

    this.globalLimits.activeRequests += requestCount;
    logger.debug(`Reserved ${requestCount} request slots for ${dataSourceId}`);
  }

  /**
   * Release batch request slots
   */
  releaseBatchSlots(requestCount) {
    this.globalLimits.activeRequests = Math.max(
      0, 
      this.globalLimits.activeRequests - requestCount
    );
  }

  /**
   * Clean up expired request records
   */
  cleanupExpiredRequests() {
    const now = Date.now();
    let cleanedCount = 0;

    for (const [dataSourceId, limitTracker] of this.limits) {
      const beforeCount = limitTracker.requests.length;
      
      limitTracker.requests = limitTracker.requests.filter(
        requestTime => now - requestTime < limitTracker.window
      );

      cleanedCount += beforeCount - limitTracker.requests.length;
    }

    if (cleanedCount > 0) {
      logger.debug(`Cleaned up ${cleanedCount} expired rate limit records`);
    }
  }

  /**
   * Get rate limit statistics
   */
  getStatistics() {
    const stats = {
      totalDataSources: this.limits.size,
      globalActiveRequests: this.globalLimits.activeRequests,
      globalMaxRequests: this.globalLimits.maxConcurrentRequests,
      dataSourceStats: {},
      timestamp: new Date()
    };

    for (const [dataSourceId, limitTracker] of this.limits) {
      const now = Date.now();
      const activeRequests = limitTracker.requests.filter(
        requestTime => now - requestTime < limitTracker.window
      ).length;

      stats.dataSourceStats[dataSourceId] = {
        activeRequests,
        maxRequests: limitTracker.maxRequests,
        window: limitTracker.window,
        utilizationPercent: Math.round((activeRequests / limitTracker.maxRequests) * 100),
        totalRequestsTracked: limitTracker.requests.length
      };
    }

    return stats;
  }

  /**
   * Reset rate limits for a data source
   */
  reset(dataSourceId) {
    const limitTracker = this.limits.get(dataSourceId);
    if (limitTracker) {
      limitTracker.requests = [];
      logger.info(`Reset rate limits for ${dataSourceId}`);
    }
  }

  /**
   * Reset all rate limits
   */
  resetAll() {
    for (const limitTracker of this.limits.values()) {
      limitTracker.requests = [];
    }
    this.globalLimits.activeRequests = 0;
    logger.info('Reset all rate limits');
  }
}

// Singleton instance
const rateLimiter = new RateLimiter();

module.exports = rateLimiter;