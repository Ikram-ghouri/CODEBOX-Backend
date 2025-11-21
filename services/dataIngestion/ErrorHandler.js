const logger = require('../../utils/logger');

/**
 * Error handling for data ingestion pipeline
 */
class ErrorHandler {
  constructor() {
    this.errorStats = {
      totalErrors: 0,
      errorsByType: new Map(),
      errorsByDataSource: new Map(),
      recentErrors: []
    };
    
    this.retryPolicies = new Map();
    this.alertThresholds = {
      errorRate: 0.1, // 10% error rate threshold
      errorCount: 50, // 50 errors in window
      timeWindow: 300000 // 5 minutes
    };
    
    this.setupDefaultRetryPolicies();
  }

  /**
   * Setup default retry policies for different error types
   */
  setupDefaultRetryPolicies() {
    // Network errors - retry with exponential backoff
    this.retryPolicies.set('NetworkError', {
      shouldRetry: true,
      maxRetries: 3,
      baseDelay: 1000,
      maxDelay: 30000,
      backoffMultiplier: 2
    });

    // Rate limit errors - retry with longer delays
    this.retryPolicies.set('RateLimitError', {
      shouldRetry: true,
      maxRetries: 5,
      baseDelay: 60000, // 1 minute
      maxDelay: 300000, // 5 minutes
      backoffMultiplier: 1.5
    });

    // Authentication errors - don't retry
    this.retryPolicies.set('AuthenticationError', {
      shouldRetry: false,
      maxRetries: 0
    });

    // Validation errors - don't retry
    this.retryPolicies.set('ValidationError', {
      shouldRetry: false,
      maxRetries: 0
    });

    // Configuration errors - don't retry
    this.retryPolicies.set('ConfigurationError', {
      shouldRetry: false,
      maxRetries: 0
    });

    // Server errors - retry with moderate backoff
    this.retryPolicies.set('ServerError', {
      shouldRetry: true,
      maxRetries: 2,
      baseDelay: 5000,
      maxDelay: 60000,
      backoffMultiplier: 2
    });

    // Unknown errors - conservative retry
    this.retryPolicies.set('UnknownError', {
      shouldRetry: true,
      maxRetries: 1,
      baseDelay: 10000,
      maxDelay: 30000,
      backoffMultiplier: 2
    });

    logger.debug('Default retry policies configured');
  }

  /**
   * Handle an error from data ingestion
   */
  async handleError(dataSourceId, error, context = {}) {
    try {
      // Classify the error
      const errorType = this.classifyError(error);
      
      // Record the error
      this.recordError(dataSourceId, error, errorType, context);

      // Get retry policy
      const retryPolicy = this.getRetryPolicy(errorType);
      
      // Determine if we should retry
      const shouldRetry = this.shouldRetryError(error, retryPolicy, context);
      
      // Calculate retry delay if retrying
      const retryDelay = shouldRetry ? 
        this.calculateRetryDelay(retryPolicy, context.retryCount || 0) : 0;

      // Check if we need to send alerts
      await this.checkErrorThresholds(dataSourceId);

      // Log the error handling decision
      this.logErrorHandling(dataSourceId, error, errorType, shouldRetry, retryDelay);

      return {
        errorType,
        shouldRetry,
        retryDelay,
        retryPolicy,
        timestamp: new Date()
      };
    } catch (handlingError) {
      logger.error('Error in error handling:', handlingError);
      
      // Fallback response
      return {
        errorType: 'UnknownError',
        shouldRetry: false,
        retryDelay: 0,
        error: 'Error handler failed',
        timestamp: new Date()
      };
    }
  }

  /**
   * Classify error type based on error properties
   */
  classifyError(error) {
    const errorMessage = error.message?.toLowerCase() || '';
    const errorCode = error.code;
    const httpStatus = error.status || error.statusCode;

    // Network/Connection errors
    if (errorCode === 'ECONNREFUSED' || 
        errorCode === 'ENOTFOUND' || 
        errorCode === 'ETIMEDOUT' ||
        errorMessage.includes('network') ||
        errorMessage.includes('connection')) {
      return 'NetworkError';
    }

    // Rate limiting
    if (httpStatus === 429 ||
        errorMessage.includes('rate limit') ||
        errorMessage.includes('too many requests')) {
      return 'RateLimitError';
    }

    // Authentication/Authorization
    if (httpStatus === 401 || httpStatus === 403 ||
        errorMessage.includes('unauthorized') ||
        errorMessage.includes('forbidden') ||
        errorMessage.includes('authentication') ||
        errorMessage.includes('token')) {
      return 'AuthenticationError';
    }

    // Validation errors
    if (httpStatus === 400 ||
        errorMessage.includes('validation') ||
        errorMessage.includes('invalid') ||
        errorMessage.includes('schema')) {
      return 'ValidationError';
    }

    // Server errors
    if (httpStatus >= 500 ||
        errorMessage.includes('server error') ||
        errorMessage.includes('internal error')) {
      return 'ServerError';
    }

    // Configuration errors
    if (errorMessage.includes('config') ||
        errorMessage.includes('configuration') ||
        errorMessage.includes('setup')) {
      return 'ConfigurationError';
    }

    // Default to unknown
    return 'UnknownError';
  }

  /**
   * Record error statistics
   */
  recordError(dataSourceId, error, errorType, context) {
    this.errorStats.totalErrors++;

    // Count by error type
    const typeCount = this.errorStats.errorsByType.get(errorType) || 0;
    this.errorStats.errorsByType.set(errorType, typeCount + 1);

    // Count by data source
    const sourceCount = this.errorStats.errorsByDataSource.get(dataSourceId) || 0;
    this.errorStats.errorsByDataSource.set(dataSourceId, sourceCount + 1);

    // Keep recent errors for analysis
    const errorRecord = {
      dataSourceId,
      errorType,
      message: error.message,
      timestamp: new Date(),
      context: {
        retryCount: context.retryCount || 0,
        operation: context.operation || 'unknown',
        ...context
      }
    };

    this.errorStats.recentErrors.push(errorRecord);

    // Limit recent errors to prevent memory growth
    if (this.errorStats.recentErrors.length > 1000) {
      this.errorStats.recentErrors = this.errorStats.recentErrors.slice(-500);
    }
  }

  /**
   * Get retry policy for error type
   */
  getRetryPolicy(errorType) {
    return this.retryPolicies.get(errorType) || this.retryPolicies.get('UnknownError');
  }

  /**
   * Determine if error should be retried
   */
  shouldRetryError(error, retryPolicy, context) {
    if (!retryPolicy.shouldRetry) {
      return false;
    }

    const retryCount = context.retryCount || 0;
    return retryCount < retryPolicy.maxRetries;
  }

  /**
   * Calculate retry delay with exponential backoff
   */
  calculateRetryDelay(retryPolicy, retryCount) {
    if (!retryPolicy.shouldRetry) {
      return 0;
    }

    const delay = retryPolicy.baseDelay * Math.pow(retryPolicy.backoffMultiplier, retryCount);
    return Math.min(delay, retryPolicy.maxDelay);
  }

  /**
   * Check if error thresholds have been exceeded
   */
  async checkErrorThresholds(dataSourceId) {
    try {
      const now = Date.now();
      const windowStart = now - this.alertThresholds.timeWindow;

      // Get recent errors for this data source
      const recentErrors = this.errorStats.recentErrors.filter(error => 
        error.dataSourceId === dataSourceId && 
        error.timestamp.getTime() > windowStart
      );

      // Check error count threshold
      if (recentErrors.length >= this.alertThresholds.errorCount) {
        await this.sendErrorAlert(dataSourceId, 'HIGH_ERROR_COUNT', {
          errorCount: recentErrors.length,
          timeWindow: this.alertThresholds.timeWindow / 60000 // minutes
        });
      }

      // Check error rate if we have enough data
      const totalOperations = this.getTotalOperations(dataSourceId, windowStart);
      if (totalOperations > 10) {
        const errorRate = recentErrors.length / totalOperations;
        if (errorRate >= this.alertThresholds.errorRate) {
          await this.sendErrorAlert(dataSourceId, 'HIGH_ERROR_RATE', {
            errorRate: Math.round(errorRate * 100),
            errorCount: recentErrors.length,
            totalOperations
          });
        }
      }
    } catch (error) {
      logger.error('Failed to check error thresholds:', error);
    }
  }

  /**
   * Get total operations count for rate calculation
   */
  getTotalOperations(dataSourceId, windowStart) {
    // This would typically come from metrics or operation logs
    // For now, estimate based on error count and assumed success rate
    const errorCount = this.errorStats.recentErrors.filter(error => 
      error.dataSourceId === dataSourceId && 
      error.timestamp.getTime() > windowStart
    ).length;

    // Assume 90% success rate for estimation
    return Math.round(errorCount / 0.1);
  }

  /**
   * Send error alert
   */
  async sendErrorAlert(dataSourceId, alertType, details) {
    try {
      const NotificationService = require('../notifications/NotificationService');
      
      await NotificationService.sendErrorAlert({
        dataSourceId,
        alertType,
        details,
        timestamp: new Date()
      });

      logger.info(`Sent error alert for ${dataSourceId}: ${alertType}`);
    } catch (error) {
      logger.error('Failed to send error alert:', error);
    }
  }

  /**
   * Log error handling decision
   */
  logErrorHandling(dataSourceId, error, errorType, shouldRetry, retryDelay) {
    const logData = {
      dataSourceId,
      errorType,
      message: error.message,
      shouldRetry,
      retryDelay: retryDelay ? `${retryDelay}ms` : 'N/A'
    };

    if (shouldRetry) {
      logger.warn(`Error will be retried for ${dataSourceId}:`, logData);
    } else {
      logger.error(`Error will NOT be retried for ${dataSourceId}:`, logData);
    }
  }

  /**
   * Register custom retry policy
   */
  registerRetryPolicy(errorType, policy) {
    this.retryPolicies.set(errorType, policy);
    logger.info(`Registered custom retry policy for ${errorType}`);
  }

  /**
   * Update alert thresholds
   */
  updateAlertThresholds(thresholds) {
    this.alertThresholds = { ...this.alertThresholds, ...thresholds };
    logger.info('Updated error alert thresholds');
  }

  /**
   * Get error statistics
   */
  getErrorStatistics() {
    const now = Date.now();
    const oneHourAgo = now - 3600000;
    const oneDayAgo = now - 86400000;

    const recentHourErrors = this.errorStats.recentErrors.filter(
      error => error.timestamp.getTime() > oneHourAgo
    );

    const recentDayErrors = this.errorStats.recentErrors.filter(
      error => error.timestamp.getTime() > oneDayAgo
    );

    return {
      total: this.errorStats.totalErrors,
      lastHour: recentHourErrors.length,
      lastDay: recentDayErrors.length,
      byType: Object.fromEntries(this.errorStats.errorsByType),
      byDataSource: Object.fromEntries(this.errorStats.errorsByDataSource),
      recentErrorsCount: this.errorStats.recentErrors.length,
      alertThresholds: this.alertThresholds,
      timestamp: new Date()
    };
  }

  /**
   * Get error details for a specific data source
   */
  getDataSourceErrors(dataSourceId, limit = 50) {
    return this.errorStats.recentErrors
      .filter(error => error.dataSourceId === dataSourceId)
      .slice(-limit)
      .reverse();
  }

  /**
   * Get errors by type
   */
  getErrorsByType(errorType, limit = 50) {
    return this.errorStats.recentErrors
      .filter(error => error.errorType === errorType)
      .slice(-limit)
      .reverse();
  }

  /**
   * Clear error statistics
   */
  clearErrorStatistics() {
    this.errorStats = {
      totalErrors: 0,
      errorsByType: new Map(),
      errorsByDataSource: new Map(),
      recentErrors: []
    };
    logger.info('Error statistics cleared');
  }

  /**
   * Get retry policies
   */
  getRetryPolicies() {
    const policies = {};
    for (const [errorType, policy] of this.retryPolicies) {
      policies[errorType] = policy;
    }
    return policies;
  }

  /**
   * Test error classification
   */
  testErrorClassification(error) {
    return {
      error: {
        message: error.message,
        code: error.code,
        status: error.status || error.statusCode
      },
      classification: this.classifyError(error),
      retryPolicy: this.getRetryPolicy(this.classifyError(error))
    };
  }

  /**
   * Simulate error for testing
   */
  simulateError(dataSourceId, errorType, context = {}) {
    const errorMessages = {
      NetworkError: new Error('ECONNREFUSED: Connection refused'),
      RateLimitError: new Error('Rate limit exceeded: Too many requests'),
      AuthenticationError: new Error('Unauthorized: Invalid token'),
      ValidationError: new Error('Validation failed: Invalid data format'),
      ConfigurationError: new Error('Configuration error: Missing required field'),
      ServerError: new Error('Internal server error'),
      UnknownError: new Error('Unknown error occurred')
    };

    const error = errorMessages[errorType] || errorMessages.UnknownError;
    return this.handleError(dataSourceId, error, context);
  }
}

module.exports = ErrorHandler;