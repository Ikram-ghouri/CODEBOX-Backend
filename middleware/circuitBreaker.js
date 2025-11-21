const CircuitBreaker = require('opossum');
const { logger } = require('./logger');

/**
 * Circuit Breaker implementation for external service calls
 * Prevents cascading failures and provides resilience
 */

class ServiceCircuitBreaker {
  constructor(serviceName, options = {}) {
    this.serviceName = serviceName;
    this.options = {
      timeout: options.timeout || 5000, // 5 seconds
      errorThresholdPercentage: options.errorThresholdPercentage || 50,
      resetTimeout: options.resetTimeout || 30000, // 30 seconds
      rollingCountTimeout: options.rollingCountTimeout || 10000, // 10 seconds
      rollingCountBuckets: options.rollingCountBuckets || 10,
      capacity: options.capacity || 10,
      ...options
    };

    this.breaker = null;
    this.metrics = {
      calls: 0,
      successes: 0,
      failures: 0,
      timeouts: 0,
      rejects: 0
    };

    this.initializeBreaker();
  }

  initializeBreaker() {
    this.breaker = new CircuitBreaker(this.execute.bind(this), this.options);

    // Event handlers
    this.breaker.on('open', () => {
      logger.warn(`Circuit breaker opened for ${this.serviceName}`, {
        service: this.serviceName,
        state: 'open'
      });
    });

    this.breaker.on('close', () => {
      logger.info(`Circuit breaker closed for ${this.serviceName}`, {
        service: this.serviceName,
        state: 'close'
      });
    });

    this.breaker.on('halfOpen', () => {
      logger.info(`Circuit breaker half-open for ${this.serviceName}`, {
        service: this.serviceName,
        state: 'half-open'
      });
    });

    this.breaker.on('success', (result) => {
      this.metrics.successes++;
      logger.debug(`Circuit breaker success for ${this.serviceName}`, {
        service: this.serviceName,
        result: typeof result
      });
    });

    this.breaker.on('failure', (error) => {
      this.metrics.failures++;
      logger.warn(`Circuit breaker failure for ${this.serviceName}`, {
        service: this.serviceName,
        error: error.message
      });
    });

    this.breaker.on('timeout', () => {
      this.metrics.timeouts++;
      logger.warn(`Circuit breaker timeout for ${this.serviceName}`, {
        service: this.serviceName
      });
    });

    this.breaker.on('reject', () => {
      this.metrics.rejects++;
      logger.warn(`Circuit breaker reject for ${this.serviceName}`, {
        service: this.serviceName
      });
    });
  }

  async execute(asyncFunction, ...args) {
    this.metrics.calls++;
    return await asyncFunction(...args);
  }

  async call(asyncFunction, ...args) {
    try {
      return await this.breaker.fire(asyncFunction, ...args);
    } catch (error) {
      // If circuit is open, throw a specific error
      if (this.breaker.opened) {
        throw new Error(`Service ${this.serviceName} is currently unavailable (circuit breaker open)`);
      }
      throw error;
    }
  }

  getStats() {
    return {
      service: this.serviceName,
      state: this.breaker.stats,
      metrics: this.metrics,
      config: this.options
    };
  }

  shutdown() {
    if (this.breaker) {
      this.breaker.shutdown();
    }
  }
}

// Pre-configured circuit breakers for common services
const circuitBreakers = {
  gitlab: new ServiceCircuitBreaker('gitlab', {
    timeout: 10000, // 10 seconds for external API
    errorThresholdPercentage: 60,
    resetTimeout: 60000 // 1 minute
  }),

  database: new ServiceCircuitBreaker('database', {
    timeout: 30000, // 30 seconds for DB operations
    errorThresholdPercentage: 70,
    resetTimeout: 30000 // 30 seconds
  }),

  redis: new ServiceCircuitBreaker('redis', {
    timeout: 5000, // 5 seconds for cache operations
    errorThresholdPercentage: 50,
    resetTimeout: 20000 // 20 seconds
  }),

  externalApi: new ServiceCircuitBreaker('external-api', {
    timeout: 8000, // 8 seconds for general external APIs
    errorThresholdPercentage: 50,
    resetTimeout: 45000 // 45 seconds
  })
};

/**
 * Middleware to wrap external service calls with circuit breaker
 */
const withCircuitBreaker = (serviceName) => {
  return (req, res, next) => {
    req.circuitBreaker = circuitBreakers[serviceName] || circuitBreakers.externalApi;
    next();
  };
};

/**
 * Circuit breaker health check endpoint
 */
const getCircuitBreakerStatus = (req, res) => {
  const status = {};

  Object.keys(circuitBreakers).forEach(service => {
    status[service] = circuitBreakers[service].getStats();
  });

  res.json({
    status: 'success',
    circuitBreakers: status,
    timestamp: new Date().toISOString()
  });
};

/**
 * Graceful shutdown for all circuit breakers
 */
const shutdownCircuitBreakers = () => {
  logger.info('Shutting down circuit breakers...');
  Object.values(circuitBreakers).forEach(breaker => {
    breaker.shutdown();
  });
};

// Handle process termination
process.on('SIGTERM', shutdownCircuitBreakers);
process.on('SIGINT', shutdownCircuitBreakers);

module.exports = {
  ServiceCircuitBreaker,
  circuitBreakers,
  withCircuitBreaker,
  getCircuitBreakerStatus,
  shutdownCircuitBreakers
};
