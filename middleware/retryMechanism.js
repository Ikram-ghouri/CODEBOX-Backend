const retry = require('retry');
const { logger } = require('./logger');

/**
 * Request retry mechanism with exponential backoff
 * Handles transient failures gracefully
 */

/**
 * Retry configuration for different operation types
 */
const retryConfigs = {
  database: {
    retries: 3,
    factor: 2,
    minTimeout: 1000, // 1 second
    maxTimeout: 10000, // 10 seconds
    randomize: true
  },

  externalApi: {
    retries: 2,
    factor: 1.5,
    minTimeout: 2000, // 2 seconds
    maxTimeout: 15000, // 15 seconds
    randomize: true
  },

  cache: {
    retries: 1,
    factor: 1,
    minTimeout: 500, // 0.5 seconds
    maxTimeout: 2000, // 2 seconds
    randomize: false
  },

  default: {
    retries: 2,
    factor: 2,
    minTimeout: 1000,
    maxTimeout: 5000,
    randomize: true
  }
};

/**
 * Check if an error is retryable
 */
const isRetryableError = (error) => {
  // Network errors
  if (error.code === 'ECONNREFUSED' ||
      error.code === 'ECONNRESET' ||
      error.code === 'ETIMEDOUT' ||
      error.code === 'ENOTFOUND') {
    return true;
  }

  // HTTP errors that might be transient
  if (error.statusCode >= 500 && error.statusCode < 600) {
    return true;
  }

  // MongoDB connection errors
  if (error.name === 'MongoNetworkError' ||
      error.name === 'MongoTimeoutError') {
    return true;
  }

  // Redis connection errors
  if (error.code === 'ECONNREFUSED' && error.port) {
    return true;
  }

  return false;
};

/**
 * Execute operation with retry logic
 */
const withRetry = (operation, configName = 'default', context = {}) => {
  return new Promise((resolve, reject) => {
    const config = retryConfigs[configName] || retryConfigs.default;
    const operationName = context.operationName || 'unknown_operation';

    const retryOperation = retry.operation(config);

    retryOperation.attempt((currentAttempt) => {
      logger.debug(`Attempting ${operationName} (attempt ${currentAttempt})`, {
        operation: operationName,
        attempt: currentAttempt,
        maxRetries: config.retries,
        ...context
      });

      operation()
        .then((result) => {
          if (currentAttempt > 1) {
            logger.info(`${operationName} succeeded after ${currentAttempt} attempts`, {
              operation: operationName,
              attempts: currentAttempt,
              ...context
            });
          }
          resolve(result);
        })
        .catch((error) => {
          if (isRetryableError(error) && retryOperation.retry(error)) {
            logger.warn(`${operationName} failed, retrying...`, {
              operation: operationName,
              attempt: currentAttempt,
              error: error.message,
              willRetry: true,
              ...context
            });
            return;
          }

          const finalError = retryOperation.mainError() || error;
          logger.error(`${operationName} failed permanently`, {
            operation: operationName,
            attempts: currentAttempt,
            error: finalError.message,
            willRetry: false,
            ...context
          });
          reject(finalError);
        });
    });
  });
};

/**
 * Database operation with retry
 */
const withDatabaseRetry = (operation, context = {}) => {
  return withRetry(operation, 'database', {
    operationName: 'database_operation',
    ...context
  });
};

/**
 * External API call with retry
 */
const withApiRetry = (operation, context = {}) => {
  return withRetry(operation, 'externalApi', {
    operationName: 'external_api_call',
    ...context
  });
};

/**
 * Cache operation with retry
 */
const withCacheRetry = (operation, context = {}) => {
  return withRetry(operation, 'cache', {
    operationName: 'cache_operation',
    ...context
  });
};

/**
 * HTTP request with retry (for axios/fetch calls)
 */
const httpRequestWithRetry = async (requestFn, configName = 'externalApi', context = {}) => {
  return withRetry(requestFn, configName, {
    operationName: 'http_request',
    ...context
  });
};

/**
 * Middleware to add retry capability to requests
 */
const retryMiddleware = (configName = 'default') => {
  return (req, res, next) => {
    req.withRetry = (operation) => withRetry(operation, configName, {
      path: req.path,
      method: req.method,
      userId: req.user?.id
    });
    req.withDatabaseRetry = (operation) => withDatabaseRetry(operation, {
      path: req.path,
      method: req.method,
      userId: req.user?.id
    });
    req.withApiRetry = (operation) => withApiRetry(operation, {
      path: req.path,
      method: req.method,
      userId: req.user?.id
    });

    next();
  };
};

/**
 * Retry statistics
 */
class RetryStats {
  constructor() {
    this.stats = {
      totalRetries: 0,
      successfulRetries: 0,
      failedRetries: 0,
      retryAttempts: {},
      errorsByType: {}
    };
  }

  recordRetry(operation, attempts, success, error = null) {
    this.stats.totalRetries++;

    if (success) {
      this.stats.successfulRetries++;
    } else {
      this.stats.failedRetries++;
    }

    // Track attempts distribution
    if (!this.stats.retryAttempts[attempts]) {
      this.stats.retryAttempts[attempts] = 0;
    }
    this.stats.retryAttempts[attempts]++;

    // Track errors
    if (error) {
      const errorType = error.name || error.code || 'Unknown';
      if (!this.stats.errorsByType[errorType]) {
        this.stats.errorsByType[errorType] = 0;
      }
      this.stats.errorsByType[errorType]++;
    }
  }

  getStats() {
    return { ...this.stats };
  }

  reset() {
    this.stats = {
      totalRetries: 0,
      successfulRetries: 0,
      failedRetries: 0,
      retryAttempts: {},
      errorsByType: {}
    };
  }
}

const retryStats = new RetryStats();

/**
 * Enhanced withRetry that tracks statistics
 */
const withRetryAndStats = (operation, configName = 'default', context = {}) => {
  return new Promise((resolve, reject) => {
    const config = retryConfigs[configName] || retryConfigs.default;
    const operationName = context.operationName || 'unknown_operation';

    const retryOperation = retry.operation(config);
    let attempts = 0;

    retryOperation.attempt((currentAttempt) => {
      attempts = currentAttempt;

      operation()
        .then((result) => {
          retryStats.recordRetry(operationName, attempts, true);
          resolve(result);
        })
        .catch((error) => {
          if (isRetryableError(error) && retryOperation.retry(error)) {
            return;
          }

          const finalError = retryOperation.mainError() || error;
          retryStats.recordRetry(operationName, attempts, false, finalError);
          reject(finalError);
        });
    });
  });
};

/**
 * Get retry statistics endpoint
 */
const getRetryStats = (req, res) => {
  res.json({
    status: 'success',
    retryStats: retryStats.getStats(),
    timestamp: new Date().toISOString()
  });
};

module.exports = {
  withRetry,
  withDatabaseRetry,
  withApiRetry,
  withCacheRetry,
  httpRequestWithRetry,
  retryMiddleware,
  isRetryableError,
  retryConfigs,
  retryStats,
  withRetryAndStats,
  getRetryStats
};
