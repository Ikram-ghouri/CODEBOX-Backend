const mongoose = require('mongoose');
const { logger } = require('../middleware/logger');
const { cacheService, CACHE_KEYS, CACHE_TTL } = require('./CacheService');

class DatabaseOptimizationService {
  constructor() {
    this.queryStats = new Map();
    this.slowQueryThreshold = 1000; // 1 second
    this.enableQueryLogging = process.env.NODE_ENV === 'development';
  }

  /**
   * Initialize database optimization features
   */
  async initialize() {
    try {
      // Set up connection pool optimization
      this.setupConnectionPooling();
      
      // Set up query monitoring
      this.setupQueryMonitoring();
      
      // Set up index monitoring
      this.setupIndexMonitoring();
      
      // Initialize query optimization
      this.initializeQueryOptimization();
      
      logger.info('Database optimization service initialized');
    } catch (error) {
      logger.error('Failed to initialize database optimization service:', error);
    }
  }

  /**
   * Configure MongoDB connection pooling for optimal performance
   */
  setupConnectionPooling() {
    const poolOptions = {
      maxPoolSize: parseInt(process.env.MONGO_MAX_POOL_SIZE) || 10,
      minPoolSize: parseInt(process.env.MONGO_MIN_POOL_SIZE) || 1,
      maxIdleTimeMS: parseInt(process.env.MONGO_MAX_IDLE_TIME) || 30000,
      serverSelectionTimeoutMS: parseInt(process.env.MONGO_SERVER_SELECTION_TIMEOUT) || 5000,
      socketTimeoutMS: parseInt(process.env.MONGO_SOCKET_TIMEOUT) || 45000,
      bufferMaxEntries: 0,
      bufferCommands: false,
      readPreference: 'secondary', // Use secondary reads for scalability
      writeConcern: {
        w: 'majority',
        j: true,
        wtimeout: 5000
      }
    };

    mongoose.connection.on('connected', () => {
      logger.info(`MongoDB connected with pool size: ${poolOptions.maxPoolSize}`);
    });

    mongoose.connection.on('error', (err) => {
      logger.error('MongoDB connection error:', err);
    });

    mongoose.connection.on('disconnected', () => {
      logger.warn('MongoDB disconnected');
    });

    return poolOptions;
  }

  /**
   * Set up query performance monitoring
   */
  setupQueryMonitoring() {
    if (this.enableQueryLogging) {
      mongoose.set('debug', (collectionName, method, query, doc) => {
        const queryKey = `${collectionName}.${method}`;
        const startTime = Date.now();
        
        // Log slow queries
        setTimeout(() => {
          const duration = Date.now() - startTime;
          if (duration > this.slowQueryThreshold) {
            logger.warn('Slow query detected:', {
              collection: collectionName,
              method,
              query: JSON.stringify(query).substring(0, 200),
              duration: `${duration}ms`
            });
            
            // Track query statistics
            this.trackQueryStats(queryKey, duration);
          }
        }, 0);
      });
    }
  }

  /**
   * Track query performance statistics
   */
  trackQueryStats(queryKey, duration) {
    if (!this.queryStats.has(queryKey)) {
      this.queryStats.set(queryKey, {
        count: 0,
        totalTime: 0,
        maxTime: 0,
        minTime: Infinity,
        avgTime: 0
      });
    }

    const stats = this.queryStats.get(queryKey);
    stats.count++;
    stats.totalTime += duration;
    stats.maxTime = Math.max(stats.maxTime, duration);
    stats.minTime = Math.min(stats.minTime, duration);
    stats.avgTime = stats.totalTime / stats.count;

    this.queryStats.set(queryKey, stats);
  }

  /**
   * Set up index monitoring and suggestions
   */
  async setupIndexMonitoring() {
    try {
      // Get database instance
      const db = mongoose.connection.db;
      
      // Check if database connection is ready
      if (!db) {
        logger.warn('Database not connected yet, skipping index monitoring setup');
        return;
      }
      
      // Monitor index usage
      const collections = await db.listCollections().toArray();
      
      for (const collection of collections) {
        const collName = collection.name;
        
        try {
          const indexStats = await db.collection(collName).indexStats().toArray();
          
          // Log unused indexes
          const unusedIndexes = indexStats.filter(stat => 
            stat.accesses.ops === 0 && stat.name !== '_id_'
          );
          
          if (unusedIndexes.length > 0) {
            logger.warn(`Unused indexes in ${collName}:`, unusedIndexes.map(idx => idx.name));
          }
        } catch (error) {
          // Some collections might not support index stats
          logger.debug(`Could not get index stats for ${collName}:`, error.message);
        }
      }
    } catch (error) {
      logger.error('Failed to monitor indexes:', error);
    }
  }

  /**
   * Initialize query optimization helpers
   */
  initializeQueryOptimization() {
    // Add lean() to all find queries by default for better performance
    mongoose.plugin(function(schema) {
      schema.pre(['find', 'findOne', 'findOneAndUpdate'], function() {
        if (!this.getOptions().lean) {
          this.lean();
        }
      });
    });

    // Add automatic population control
    mongoose.plugin(function(schema) {
      schema.pre(['find', 'findOne'], function() {
        // Limit population depth to prevent circular references
        if (this.getOptions().populate) {
          this.populate({ path: this.getOptions().populate, options: { lean: true } });
        }
      });
    });
  }

  /**
   * Paginated query helper with caching
   */
  async paginatedQuery(Model, query = {}, options = {}) {
    const {
      page = 1,
      limit = 10,
      sort = { createdAt: -1 },
      populate = null,
      select = null,
      cacheTTL = CACHE_TTL.MEDIUM,
      useCache = true
    } = options;

    const skip = (page - 1) * limit;
    const cacheKey = useCache ? `paginated:${Model.modelName}:${JSON.stringify({ query, page, limit, sort })}` : null;

    try {
      // Check cache first
      if (useCache && cacheKey) {
        const cached = await cacheService.get(cacheKey);
        if (cached) {
          logger.debug(`Cache hit for paginated query: ${Model.modelName}`);
          return cached;
        }
      }

      // Execute query with optimization
      let queryBuilder = Model.find(query)
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean();

      if (select) {
        queryBuilder = queryBuilder.select(select);
      }

      if (populate) {
        queryBuilder = queryBuilder.populate(populate);
      }

      const [documents, totalCount] = await Promise.all([
        queryBuilder.exec(),
        Model.countDocuments(query)
      ]);

      const result = {
        documents,
        pagination: {
          currentPage: page,
          totalPages: Math.ceil(totalCount / limit),
          totalItems: totalCount,
          itemsPerPage: limit,
          hasNextPage: skip + limit < totalCount,
          hasPrevPage: page > 1
        }
      };

      // Cache result
      if (useCache && cacheKey) {
        await cacheService.set(cacheKey, result, cacheTTL);
      }

      return result;
    } catch (error) {
      logger.error('Paginated query error:', error);
      throw error;
    }
  }

  /**
   * Aggregation pipeline with caching
   */
  async aggregateWithCache(Model, pipeline, options = {}) {
    const {
      cacheTTL = CACHE_TTL.MEDIUM,
      useCache = true,
      cacheKey: customCacheKey = null
    } = options;

    const cacheKey = useCache ? (customCacheKey || `aggregate:${Model.modelName}:${JSON.stringify(pipeline)}`) : null;

    try {
      // Check cache first
      if (useCache && cacheKey) {
        const cached = await cacheService.get(cacheKey);
        if (cached) {
          logger.debug(`Cache hit for aggregation: ${Model.modelName}`);
          return cached;
        }
      }

      // Execute aggregation
      const result = await Model.aggregate(pipeline).exec();

      // Cache result
      if (useCache && cacheKey) {
        await cacheService.set(cacheKey, result, cacheTTL);
      }

      return result;
    } catch (error) {
      logger.error('Aggregation query error:', error);
      throw error;
    }
  }

  /**
   * Bulk operations helper
   */
  async bulkWrite(Model, operations, options = {}) {
    const {
      ordered = false,
      bypassDocumentValidation = false,
      batchSize = 1000
    } = options;

    try {
      // Split operations into batches for better performance
      const batches = [];
      for (let i = 0; i < operations.length; i += batchSize) {
        batches.push(operations.slice(i, i + batchSize));
      }

      const results = [];
      for (const batch of batches) {
        const result = await Model.bulkWrite(batch, {
          ordered,
          bypassDocumentValidation
        });
        results.push(result);
      }

      // Combine results
      const combinedResult = {
        acknowledged: true,
        insertedCount: results.reduce((sum, r) => sum + (r.insertedCount || 0), 0),
        modifiedCount: results.reduce((sum, r) => sum + (r.modifiedCount || 0), 0),
        deletedCount: results.reduce((sum, r) => sum + (r.deletedCount || 0), 0),
        upsertedCount: results.reduce((sum, r) => sum + (r.upsertedCount || 0), 0),
        matchedCount: results.reduce((sum, r) => sum + (r.matchedCount || 0), 0)
      };

      logger.info(`Bulk operation completed on ${Model.modelName}:`, combinedResult);
      return combinedResult;
    } catch (error) {
      logger.error('Bulk write error:', error);
      throw error;
    }
  }

  /**
   * Search with full-text indexing and caching
   */
  async textSearch(Model, searchTerm, options = {}) {
    const {
      fields = [],
      limit = 20,
      cacheTTL = CACHE_TTL.SHORT,
      useCache = true
    } = options;

    const cacheKey = useCache ? `search:${Model.modelName}:${searchTerm}:${JSON.stringify(options)}` : null;

    try {
      // Check cache first
      if (useCache && cacheKey) {
        const cached = await cacheService.get(cacheKey);
        if (cached) {
          return cached;
        }
      }

      let query;
      
      // Use MongoDB text search if available
      try {
        query = Model.find({ $text: { $search: searchTerm } }, { score: { $meta: 'textScore' } })
          .sort({ score: { $meta: 'textScore' } })
          .limit(limit)
          .lean();
      } catch (textSearchError) {
        // Fallback to regex search on specified fields
        const regexQuery = fields.map(field => ({
          [field]: { $regex: searchTerm, $options: 'i' }
        }));
        
        query = Model.find({ $or: regexQuery })
          .limit(limit)
          .lean();
      }

      const results = await query.exec();

      // Cache results
      if (useCache && cacheKey) {
        await cacheService.set(cacheKey, results, cacheTTL);
      }

      return results;
    } catch (error) {
      logger.error('Text search error:', error);
      throw error;
    }
  }

  /**
   * Get query performance statistics
   */
  getQueryStats() {
    const stats = {};
    for (const [queryKey, data] of this.queryStats) {
      stats[queryKey] = {
        ...data,
        avgTime: Math.round(data.avgTime * 100) / 100
      };
    }
    return stats;
  }

  /**
   * Get list of slowest queries recorded
   */
  getSlowQueries(limit = 20) {
    const queries = Array.from(this.queryStats.entries()).map(([key, data]) => ({
      query: key,
      count: data.count,
      avgTime: Math.round(data.avgTime * 100) / 100,
      maxTime: data.maxTime,
      minTime: data.minTime,
      totalTime: data.totalTime
    }));

    return queries
      .sort((a, b) => b.avgTime - a.avgTime)
      .slice(0, limit);
  }

  /**
   * Get database performance metrics
   */
  async getDatabaseMetrics() {
    try {
      const db = mongoose.connection.db;
      const admin = db.admin();
      
      const [serverStatus, dbStats] = await Promise.all([
        admin.serverStatus(),
        db.stats()
      ]);

      return {
        connections: {
          current: serverStatus.connections?.current || 0,
          available: serverStatus.connections?.available || 0,
          totalCreated: serverStatus.connections?.totalCreated || 0
        },
        memory: {
          resident: serverStatus.mem?.resident || 0,
          virtual: serverStatus.mem?.virtual || 0,
          mapped: serverStatus.mem?.mapped || 0
        },
        operations: {
          insert: serverStatus.opcounters?.insert || 0,
          query: serverStatus.opcounters?.query || 0,
          update: serverStatus.opcounters?.update || 0,
          delete: serverStatus.opcounters?.delete || 0
        },
        database: {
          collections: dbStats.collections || 0,
          objects: dbStats.objects || 0,
          avgObjSize: dbStats.avgObjSize || 0,
          dataSize: dbStats.dataSize || 0,
          storageSize: dbStats.storageSize || 0,
          indexes: dbStats.indexes || 0,
          indexSize: dbStats.indexSize || 0
        },
        queryStats: this.getQueryStats()
      };
    } catch (error) {
      logger.error('Failed to get database metrics:', error);
      return { error: error.message };
    }
  }

  /**
   * Optimize database collections
   */
  async optimizeCollections() {
    try {
      const db = mongoose.connection.db;
      const collections = await db.listCollections().toArray();
      
      const optimizations = [];
      
      for (const collection of collections) {
        const collName = collection.name;
        const coll = db.collection(collName);
        
        try {
          // Reindex collection
          await coll.reIndex();
          optimizations.push({ collection: collName, action: 'reindexed' });
          
          // Get collection stats
          const stats = await coll.stats();
          if (stats.size > 0 && stats.storageSize / stats.size > 2) {
            // Collection might benefit from compaction
            optimizations.push({ 
              collection: collName, 
              action: 'needs_compaction',
              ratio: stats.storageSize / stats.size 
            });
          }
        } catch (error) {
          optimizations.push({ 
            collection: collName, 
            action: 'error', 
            error: error.message 
          });
        }
      }
      
      logger.info('Database optimization completed:', optimizations);
      return optimizations;
    } catch (error) {
      logger.error('Database optimization failed:', error);
      throw error;
    }
  }

  /**
   * Run comprehensive optimization routine
   */
  async runOptimization() {
    try {
      const details = await this.optimizeCollections();
      const summary = {
        totalCollections: details.length,
        reindexed: details.filter(item => item.action === 'reindexed').length,
        needsCompaction: details.filter(item => item.action === 'needs_compaction').length,
        errors: details.filter(item => item.action === 'error').length
      };

      return { summary, details };
    } catch (error) {
      logger.error('Database runOptimization failed:', error);
      throw error;
    }
  }

  /**
   * Middleware for automatic query optimization
   */
  queryOptimizationMiddleware() {
    return (req, res, next) => {
      // Add query optimization hints to request
      req.dbOptions = {
        useCache: req.method === 'GET',
        cacheTTL: this.getCacheTTLForRoute(req.path),
        lean: true,
        limit: Math.min(parseInt(req.query.limit) || 10, 100) // Max 100 items
      };
      
      next();
    };
  }

  /**
   * Get appropriate cache TTL based on route
   */
  getCacheTTLForRoute(path) {
    if (path.includes('/analytics')) return CACHE_TTL.LONG;
    if (path.includes('/projects') || path.includes('/sprints')) return CACHE_TTL.MEDIUM;
    if (path.includes('/tasks') || path.includes('/users')) return CACHE_TTL.SHORT;
    return CACHE_TTL.MEDIUM;
  }
}

// Singleton instance
const dbOptimizationService = new DatabaseOptimizationService();

module.exports = {
  dbOptimizationService,
  DatabaseOptimizationService
};