const redis = require('redis');
const { logger } = require('../middleware/logger');

class CacheService {
  constructor() {
    this.client = null;
    this.isConnected = false;
    this.defaultTTL = 3600; // 1 hour default TTL
    this.retryAttempts = 0;
    this.maxRetries = 5;
  }

  /**
   * Initialize Redis connection
   */
  async initialize() {
    // Check if Redis is enabled
    if (process.env.REDIS_ENABLED !== 'true') {
      console.log('Cache Service: Redis disabled, using in-memory fallback');
      return;
    }

    try {
      const redisConfig = {
        host: process.env.REDIS_HOST || 'localhost',
        port: process.env.REDIS_PORT || 6379,
        password: process.env.REDIS_PASSWORD || undefined,
        db: process.env.REDIS_DB || 0,
        retryDelayOnFailover: 100,
        enableReadyCheck: true,
        maxRetriesPerRequest: 3,
      };

      // Add Redis Cluster support if configured
      if (process.env.REDIS_CLUSTER_NODES) {
        const Redis = require('ioredis');
        const clusterNodes = process.env.REDIS_CLUSTER_NODES.split(',').map(node => {
          const [host, port] = node.trim().split(':');
          return { host, port: parseInt(port) || 6379 };
        });
        
        this.client = new Redis.Cluster(clusterNodes, {
          redisOptions: {
            password: process.env.REDIS_PASSWORD,
          },
        });
      } else {
        // Single Redis instance
        this.client = redis.createClient(redisConfig);
      }

      // Event handlers
      this.client.on('connect', () => {
        logger.info('Redis client connected');
        this.isConnected = true;
        this.retryAttempts = 0;
      });

      this.client.on('ready', () => {
        logger.info('Redis client ready');
      });

      this.client.on('error', (err) => {
        logger.error('Redis client error:', err);
        this.isConnected = false;
        this.handleReconnection();
      });

      this.client.on('end', () => {
        logger.warn('Redis client connection ended');
        this.isConnected = false;
      });

      await this.client.connect();
      
      // Test connection
      await this.client.ping();
      logger.info('Redis cache service initialized successfully');
      
    } catch (error) {
      logger.error('Failed to initialize Redis cache service:', error);
      // Fall back to memory cache if Redis is not available
      this.initializeMemoryCache();
    }
  }

  /**
   * Fallback to in-memory cache if Redis is unavailable
   */
  initializeMemoryCache() {
    logger.warn('Falling back to in-memory cache');
    this.memoryCache = new Map();
    this.memoryCacheTimers = new Map();
  }

  /**
   * Handle Redis reconnection with exponential backoff
   */
  async handleReconnection() {
    if (this.retryAttempts >= this.maxRetries) {
      logger.error('Max Redis retry attempts reached, falling back to memory cache');
      this.initializeMemoryCache();
      return;
    }

    const delay = Math.min(1000 * Math.pow(2, this.retryAttempts), 30000);
    this.retryAttempts++;
    
    logger.info(`Attempting Redis reconnection in ${delay}ms (attempt ${this.retryAttempts}/${this.maxRetries})`);
    
    setTimeout(() => {
      this.initialize();
    }, delay);
  }

  /**
   * Get cached value
   */
  async get(key) {
    try {
      if (this.isConnected && this.client) {
        const value = await this.client.get(this.formatKey(key));
        return value ? JSON.parse(value) : null;
      } else if (this.memoryCache) {
        return this.memoryCache.get(key) || null;
      }
      return null;
    } catch (error) {
      logger.error('Cache get error:', error);
      return null;
    }
  }

  /**
   * Set cached value with TTL
   */
  async set(key, value, ttl = this.defaultTTL) {
    try {
      const serializedValue = JSON.stringify(value);
      
      if (this.isConnected && this.client) {
        await this.client.setEx(this.formatKey(key), ttl, serializedValue);
      } else if (this.memoryCache) {
        this.memoryCache.set(key, value);
        
        // Set expiration timer for memory cache
        if (this.memoryCacheTimers.has(key)) {
          clearTimeout(this.memoryCacheTimers.get(key));
        }
        
        const timer = setTimeout(() => {
          this.memoryCache.delete(key);
          this.memoryCacheTimers.delete(key);
        }, ttl * 1000);
        
        this.memoryCacheTimers.set(key, timer);
      }
      
      return true;
    } catch (error) {
      logger.error('Cache set error:', error);
      return false;
    }
  }

  /**
   * Delete cached value
   */
  async del(key) {
    try {
      if (this.isConnected && this.client) {
        await this.client.del(this.formatKey(key));
      } else if (this.memoryCache) {
        this.memoryCache.delete(key);
        if (this.memoryCacheTimers.has(key)) {
          clearTimeout(this.memoryCacheTimers.get(key));
          this.memoryCacheTimers.delete(key);
        }
      }
      return true;
    } catch (error) {
      logger.error('Cache delete error:', error);
      return false;
    }
  }

  /**
   * Delete multiple keys by pattern
   */
  async delPattern(pattern) {
    try {
      if (this.isConnected && this.client) {
        const keys = await this.client.keys(this.formatKey(pattern));
        if (keys.length > 0) {
          await this.client.del(keys);
        }
      } else if (this.memoryCache) {
        const regex = new RegExp(pattern.replace('*', '.*'));
        for (const key of this.memoryCache.keys()) {
          if (regex.test(key)) {
            this.memoryCache.delete(key);
            if (this.memoryCacheTimers.has(key)) {
              clearTimeout(this.memoryCacheTimers.get(key));
              this.memoryCacheTimers.delete(key);
            }
          }
        }
      }
      return true;
    } catch (error) {
      logger.error('Cache pattern delete error:', error);
      return false;
    }
  }

  /**
   * Check if key exists
   */
  async exists(key) {
    try {
      if (this.isConnected && this.client) {
        return await this.client.exists(this.formatKey(key));
      } else if (this.memoryCache) {
        return this.memoryCache.has(key);
      }
      return false;
    } catch (error) {
      logger.error('Cache exists error:', error);
      return false;
    }
  }

  /**
   * Increment counter
   */
  async incr(key, ttl = this.defaultTTL) {
    try {
      if (this.isConnected && this.client) {
        const result = await this.client.incr(this.formatKey(key));
        await this.client.expire(this.formatKey(key), ttl);
        return result;
      } else if (this.memoryCache) {
        const current = this.memoryCache.get(key) || 0;
        const newValue = current + 1;
        await this.set(key, newValue, ttl);
        return newValue;
      }
      return 1;
    } catch (error) {
      logger.error('Cache increment error:', error);
      return 1;
    }
  }

  /**
   * Cache middleware for Express routes
   */
  middleware(options = {}) {
    const {
      ttl = this.defaultTTL,
      keyGenerator = (req) => `${req.method}:${req.originalUrl}`,
      condition = () => true,
      skipCache = () => false
    } = options;

    return async (req, res, next) => {
      // Skip cache for certain conditions
      if (skipCache(req) || !condition(req)) {
        return next();
      }

      const cacheKey = keyGenerator(req);
      
      try {
        // Check if response is cached
        const cachedResponse = await this.get(cacheKey);
        
        if (cachedResponse) {
          logger.debug(`Cache hit: ${cacheKey}`);
          return res.json(cachedResponse);
        }

        // Cache miss - intercept response
        logger.debug(`Cache miss: ${cacheKey}`);
        const originalSend = res.json;
        
        res.json = function(data) {
          // Only cache successful responses
          if (res.statusCode === 200) {
            cacheService.set(cacheKey, data, ttl).catch(err => {
              logger.error('Failed to cache response:', err);
            });
          }
          
          return originalSend.call(this, data);
        };

        next();
      } catch (error) {
        logger.error('Cache middleware error:', error);
        next();
      }
    };
  }

  /**
   * Format cache key with prefix
   */
  formatKey(key) {
    const prefix = process.env.REDIS_KEY_PREFIX || 'scrum_app:';
    return `${prefix}${key}`;
  }

  /**
   * Get cache statistics
   */
  async getStats() {
    try {
      if (this.isConnected && this.client) {
        const info = await this.client.info('memory');
        const keyspace = await this.client.info('keyspace');
        return {
          connected: true,
          memory: info,
          keyspace: keyspace,
          type: 'redis'
        };
      } else if (this.memoryCache) {
        return {
          connected: false,
          keys: this.memoryCache.size,
          type: 'memory',
          timers: this.memoryCacheTimers.size
        };
      }
      return { connected: false, type: 'none' };
    } catch (error) {
      logger.error('Failed to get cache stats:', error);
      return { connected: false, error: error.message };
    }
  }

  /**
   * Flush all cache
   */
  async flush() {
    try {
      if (this.isConnected && this.client) {
        await this.client.flushDb();
      } else if (this.memoryCache) {
        this.memoryCache.clear();
        for (const timer of this.memoryCacheTimers.values()) {
          clearTimeout(timer);
        }
        this.memoryCacheTimers.clear();
      }
      logger.info('Cache flushed successfully');
      return true;
    } catch (error) {
      logger.error('Cache flush error:', error);
      return false;
    }
  }

  /**
   * Close connections
   */
  async close() {
    try {
      if (this.client) {
        await this.client.quit();
      }
      if (this.memoryCacheTimers) {
        for (const timer of this.memoryCacheTimers.values()) {
          clearTimeout(timer);
        }
      }
      logger.info('Cache service closed');
    } catch (error) {
      logger.error('Error closing cache service:', error);
    }
  }
}

// Singleton instance
const cacheService = new CacheService();

// Common cache keys and TTL constants
const CACHE_KEYS = {
  USER_PROFILE: (userId) => `user:profile:${userId}`,
  PROJECT_TASKS: (projectId) => `project:tasks:${projectId}`,
  SPRINT_DATA: (sprintId) => `sprint:data:${sprintId}`,
  ANALYTICS: (projectId, type) => `analytics:${projectId}:${type}`,
  GITLAB_PROJECTS: (userId) => `gitlab:projects:${userId}`,
  RECOMMENDATIONS: (userId) => `recommendations:${userId}`,
  KANBAN_BOARD: (projectId) => `kanban:board:${projectId}`,
};

const CACHE_TTL = {
  SHORT: 300,    // 5 minutes
  MEDIUM: 1800,  // 30 minutes
  LONG: 3600,    // 1 hour
  VERY_LONG: 86400, // 24 hours
};

module.exports = {
  cacheService,
  CACHE_KEYS,
  CACHE_TTL
};