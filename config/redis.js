const redis = require('redis');
const { logger } = require('../middleware/logger');

/**
 * Redis client configuration
 * Handles connection, error handling, and reconnection
 */
let redisClient = null;

/**
 * Create and configure Redis client
 */
const createRedisClient = () => {
  const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
  const suppliedPassword = process.env.REDIS_PASSWORD || (/redis:\/\/(.*?):(.*?)@/.test(redisUrl) ? 'true' : '');
  let warnedPassword = false;

  // Patch console.warn temporarily to suppress repeated library warnings about password not required
  const originalWarn = console.warn;
  console.warn = function(...args) {
    try {
      const msg = (args && args[0] ? String(args[0]) : '').toLowerCase();
      if (msg.includes('does not require a password') && warnedPassword) {
        return; // suppress duplicates
      }
      if (msg.includes('does not require a password')) {
        warnedPassword = true;
        originalWarn('[Redis] Password supplied but server has no auth requirement (suppressed duplicates)');
        return;
      }
    } catch(_) {}
    return originalWarn.apply(console, args);
  };

  redisClient = redis.createClient({
    url: redisUrl,
    socket: {
      connectTimeout: 60000,
      lazyConnect: true,
      retry_strategy: (options) => {
        if (!options || typeof options !== 'object') {
          // Legacy signature or invalid call: (times_connected, err)
          const attempt = arguments[0] || 0;
          return Math.min(attempt * 100, 3000);
        }

        const { error, attempt = 0, total_retry_time = 0 } = options;

        if (error?.code === 'ECONNREFUSED') {
          console.error('Redis connection refused:', error.message);
          return new Error('Redis server connection refused');
        }
        if (total_retry_time > 1000 * 60 * 60) {
          console.error('Redis retry time exhausted');
          return new Error('Retry time exhausted');
        }
        if (attempt > 10) {
          console.error('Redis max retry attempts reached');
          return undefined;
        }
        // Exponential backoff
        return Math.min(attempt * 100, 3000);
      }
    }
  });

  // Event handlers
  redisClient.on('error', (err) => {
    // Only log if there's an actual error message
    if (err && err.message) {
      console.error('Redis client error:', err.message);
    }
  });

  redisClient.on('connect', () => {
    console.log('Redis client connected');
  });

  redisClient.on('ready', () => {
    console.log('Redis client ready');
    // Restore console.warn after initial connection
    if (console.warn !== originalWarn) {
      console.warn = originalWarn;
    }
    if (suppliedPassword && !warnedPassword) {
      // Perform an INFO check to see if auth really required
      redisClient.info().then(info => {
        if (info && /requirepass|aclfile/i.test(info) === false) {
          console.log('[Redis] Server indicates no password needed; consider removing REDIS_PASSWORD to avoid overhead');
        }
      }).catch(()=>{});
    }
  });

  redisClient.on('end', () => {
    console.log('Redis client connection ended');
  });

  return redisClient;
};

/**
 * Connect to Redis
 */
const connectRedis = async () => {
  // Check if Redis is enabled
  if (process.env.REDIS_ENABLED !== 'true') {
    console.log('Redis is disabled in environment configuration');
    return null;
  }

  try {
    if (!redisClient) {
      redisClient = createRedisClient();
    }

    if (!redisClient.isOpen) {
      await redisClient.connect();
    }

    // Test connection
    await redisClient.ping();
    console.log('Redis connection established successfully');

    return redisClient;
  } catch (error) {
    // Handle the error more safely
    const errorMessage = error?.message || 'Unknown Redis connection error';
    const errorStack = error?.stack || 'No stack trace available';
    console.error('Failed to connect to Redis:', errorMessage);

    // Don't throw in development, just log
    if (process.env.NODE_ENV === 'production') {
      throw error;
    }

    return null;
  }
};

/**
 * Disconnect from Redis
 */
const disconnectRedis = async () => {
  try {
    if (redisClient && redisClient.isOpen) {
      await redisClient.quit();
      logger.info('Redis connection closed');
    }
  } catch (error) {
    logger.error('Error closing Redis connection', { error: error.message });
  }
};

/**
 * Get Redis client instance
 */
const getRedisClient = () => {
  return redisClient;
};

/**
 * Health check for Redis
 */
const checkRedisHealth = async () => {
  try {
    if (!redisClient || !redisClient.isOpen) {
      return { status: 'disconnected' };
    }

    const ping = await redisClient.ping();
    return {
      status: 'connected',
      response: ping,
      info: await redisClient.info()
    };
  } catch (error) {
    return {
      status: 'error',
      error: error.message
    };
  }
};

/**
 * Cache wrapper functions
 */
const cache = {
  /**
   * Get value from cache
   */
  get: async (key) => {
    try {
      if (!redisClient || !redisClient.isOpen) return null;
      const value = await redisClient.get(key);
      return value ? JSON.parse(value) : null;
    } catch (error) {
      logger.error('Cache get error', { key, error: error.message });
      return null;
    }
  },

  /**
   * Set value in cache with expiration
   */
  set: async (key, value, expireInSeconds = 3600) => {
    try {
      if (!redisClient || !redisClient.isOpen) return false;
      await redisClient.setEx(key, expireInSeconds, JSON.stringify(value));
      return true;
    } catch (error) {
      logger.error('Cache set error', { key, error: error.message });
      return false;
    }
  },

  /**
   * Delete value from cache
   */
  del: async (key) => {
    try {
      if (!redisClient || !redisClient.isOpen) return false;
      await redisClient.del(key);
      return true;
    } catch (error) {
      logger.error('Cache delete error', { key, error: error.message });
      return false;
    }
  },

  /**
   * Set multiple values
   */
  mset: async (keyValuePairs) => {
    try {
      if (!redisClient || !redisClient.isOpen) return false;
      const pipeline = redisClient.multi();
      Object.entries(keyValuePairs).forEach(([key, value]) => {
        pipeline.set(key, JSON.stringify(value));
      });
      await pipeline.exec();
      return true;
    } catch (error) {
      logger.error('Cache mset error', { error: error.message });
      return false;
    }
  }
};

module.exports = {
  createRedisClient,
  connectRedis,
  disconnectRedis,
  getRedisClient,
  checkRedisHealth,
  cache
};
