const { cacheService, CACHE_KEYS, CACHE_TTL } = require('./CacheService');
const { dbOptimizationService } = require('./DatabaseOptimizationService');
const { logger } = require('../middleware/logger');

const MODEL_LOADERS = {
  Task: () => require('../models/task'),
  Project: () => require('../models/project'),
  User: () => require('../models/user'),
  Sprint: () => require('../models/sprint')
};

const loadModel = (modelName) => {
  const loader = MODEL_LOADERS[modelName];

  if (!loader) {
    logger.warn(`Model ${modelName} is not registered for advanced search`);
    return null;
  }

  try {
    return loader();
  } catch (error) {
    logger.error(`Failed to load model ${modelName}:`, error);
    return null;
  }
};

class AdvancedSearchService {
  constructor() {
    this.searchIndexes = new Map();
    this.searchStats = new Map();
    this.indexingQueue = [];
    this.isIndexing = false;
  }

  /**
   * Initialize search service
   */
  async initialize() {
    try {
      await this.createSearchIndexes();
      await this.buildSearchCache();
      logger.info('Advanced search service initialized');
    } catch (error) {
      logger.error('Failed to initialize search service:', error);
    }
  }

  /**
   * Create text indexes for better search performance
   */
  async createSearchIndexes(targetModels = null) {
    const searchSchemas = [
      {
        model: 'Task',
        indexes: [
          // Text index already defined in Task model schema
          // { name: 'text', description: 'text', tags: 'text' },
          { projectId: 1, status: 1 },
          { assignedTo: 1, dueDate: 1 },
          { priority: 1, createdAt: -1 }
        ]
      },
      {
        model: 'Project',
        indexes: [
          // Text index already defined in Project model schema
          // { name: 'text', description: 'text' },
          { owner: 1, status: 1 },
          { createdAt: -1 },
          { tags: 1 }
        ]
      },
      {
        model: 'User',
        indexes: [
          // Text index already defined in User model schema
          // { name: 'text', email: 'text', username: 'text' },
          { role: 1, department: 1 },
          { isActive: 1, lastLogin: -1 }
        ]
      },
      {
        model: 'Sprint',
        indexes: [
          // Text index already defined in Sprint model schema
          // { name: 'text', goal: 'text' },
          { projectId: 1, status: 1 },
          { startDate: 1, endDate: 1 }
        ]
      }
    ];

    const summary = [];

    for (const schema of searchSchemas) {
      if (Array.isArray(targetModels) && targetModels.length > 0 && !targetModels.includes(schema.model)) {
        continue;
      }

      try {
        const Model = loadModel(schema.model);
        if (!Model) {
          summary.push({ model: schema.model, status: 'missing' });
          continue;
        }

        for (const index of schema.indexes) {
          await Model.collection.createIndex(index);
        }
        summary.push({ model: schema.model, status: 'indexed', indexesCreated: schema.indexes.length });
        logger.debug(`Created search indexes for ${schema.model}`);
      } catch (error) {
        summary.push({ model: schema.model, status: 'error', error: error.message });
        logger.error(`Failed to create indexes for ${schema.model}:`, error);
      }
    }

    return summary;
  }

  /**
   * Build search cache for frequently accessed data
   */
  async buildSearchCache() {
    try {
      // Cache popular search terms and results
      const popularSearches = [
        'urgent tasks',
        'overdue',
        'in progress',
        'high priority',
        'bug',
        'feature'
      ];

      for (const term of popularSearches) {
        await this.performSearch(term, { useCache: true, cacheTTL: CACHE_TTL.LONG });
      }

      logger.debug('Search cache built successfully');
    } catch (error) {
      logger.error('Failed to build search cache:', error);
    }
  }

  /**
   * Perform advanced search across multiple models
   */
  async performSearch(query, options = {}) {
    const {
      models = ['Task', 'Project', 'User', 'Sprint'],
      filters = {},
      sort = { score: -1, updatedAt: -1 },
      limit = 50,
      page = 1,
      useCache = true,
      cacheTTL = CACHE_TTL.MEDIUM,
      fuzzySearch = true,
      includeHighlight = true
    } = options;

    const cacheKey = `search:${query}:${JSON.stringify({ models, filters, sort, limit, page })}`;

    try {
      // Check cache first
      if (useCache) {
        const cached = await cacheService.get(cacheKey);
        if (cached) {
          this.trackSearchStats(query, 'cache_hit');
          return cached;
        }
      }

      const searchResults = {
        query,
        results: [],
        totalResults: 0,
        searchTime: Date.now(),
        facets: {},
        suggestions: []
      };

      const searchPromises = models.map(modelName => 
        this.searchInModel(modelName, query, { ...options, filters: filters[modelName] || {} })
      );

      const modelResults = await Promise.all(searchPromises);

      // Combine and score results
      for (let i = 0; i < models.length; i++) {
        const modelName = models[i];
        const results = modelResults[i];
        
        if (results && results.length > 0) {
          searchResults.results.push({
            model: modelName,
            count: results.length,
            items: results.slice(0, 10) // Limit per model
          });
          searchResults.totalResults += results.length;
        }
      }

      // Generate search facets
      searchResults.facets = await this.generateSearchFacets(query, filters);

      // Generate search suggestions
      if (searchResults.totalResults === 0) {
        searchResults.suggestions = await this.generateSearchSuggestions(query);
      }

      searchResults.searchTime = Date.now() - searchResults.searchTime;

      // Cache results
      if (useCache) {
        await cacheService.set(cacheKey, searchResults, cacheTTL);
      }

      this.trackSearchStats(query, 'executed', searchResults.totalResults, searchResults.searchTime);
      return searchResults;

    } catch (error) {
      logger.error('Search error:', error);
      this.trackSearchStats(query, 'error');
      throw error;
    }
  }

  /**
   * Search within a specific model
   */
  async searchInModel(modelName, query, options = {}) {
    try {
      const Model = loadModel(modelName);
      if (!Model) {
        logger.warn(`Model ${modelName} not found`);
        return [];
      }

      const {
        filters = {},
        limit = 20,
        includeHighlight = true,
        fuzzySearch = true
      } = options;

      let searchQuery = {};
      let sortOptions = {};

      // Try text search first
      if (query && query.trim()) {
        try {
          // MongoDB text search
          searchQuery.$text = { $search: query };
          sortOptions.score = { $meta: 'textScore' };
          
          // Add filters
          Object.assign(searchQuery, filters);

          const results = await Model.find(searchQuery, { 
            score: { $meta: 'textScore' },
            ...(includeHighlight && { highlight: { $meta: 'textScore' } })
          })
          .sort(sortOptions)
          .limit(limit)
          .lean()
          .exec();

          return this.enrichSearchResults(results, modelName, query);

        } catch (textSearchError) {
          // Fallback to regex search
          return this.performRegexSearch(Model, query, { filters, limit, modelName });
        }
      } else {
        // No query - return filtered results
        const results = await Model.find(filters)
          .sort({ updatedAt: -1 })
          .limit(limit)
          .lean()
          .exec();

        return this.enrichSearchResults(results, modelName);
      }

    } catch (error) {
      logger.error(`Search error in model ${modelName}:`, error);
      return [];
    }
  }

  /**
   * Perform regex-based fuzzy search
   */
  async performRegexSearch(Model, query, options = {}) {
    const { filters = {}, limit = 20, modelName } = options;

    try {
      // Get searchable fields for the model
      const searchFields = this.getSearchableFields(modelName);
      
      // Create regex patterns for fuzzy matching
      const fuzzyPattern = query.split(' ').map(term => 
        `(?=.*${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`
      ).join('');

      const regexQuery = searchFields.map(field => ({
        [field]: { $regex: fuzzyPattern, $options: 'i' }
      }));

      const searchQuery = {
        $or: regexQuery,
        ...filters
      };

      const results = await Model.find(searchQuery)
        .sort({ updatedAt: -1 })
        .limit(limit)
        .lean()
        .exec();

      return this.enrichSearchResults(results, modelName, query);

    } catch (error) {
      logger.error(`Regex search error in ${modelName}:`, error);
      return [];
    }
  }

  /**
   * Get searchable fields for a model
   */
  getSearchableFields(modelName) {
    const fieldMap = {
      Task: ['name', 'description', 'tags'],
      Project: ['name', 'description', 'tags'],
      User: ['name', 'email', 'username', 'department'],
      Sprint: ['name', 'goal', 'description']
    };

    return fieldMap[modelName] || ['name', 'description'];
  }

  /**
   * Enrich search results with additional metadata
   */
  enrichSearchResults(results, modelName, query = '') {
    return results.map(result => ({
      ...result,
      _modelName: modelName,
      _relevanceScore: this.calculateRelevanceScore(result, query, modelName),
      _highlight: this.generateHighlight(result, query, modelName),
      _url: this.generateResultUrl(result, modelName)
    }));
  }

  /**
   * Calculate relevance score for search results
   */
  calculateRelevanceScore(result, query, modelName) {
    if (!query) return 1;

    let score = 0;
    const queryTerms = query.toLowerCase().split(' ');
    const searchFields = this.getSearchableFields(modelName);

    for (const field of searchFields) {
      const fieldValue = (result[field] || '').toString().toLowerCase();
      
      for (const term of queryTerms) {
        if (fieldValue.includes(term)) {
          // Exact match gets higher score
          if (fieldValue === term) score += 10;
          // Field starts with term gets medium score
          else if (fieldValue.startsWith(term)) score += 5;
          // Contains term gets base score
          else score += 1;
        }
      }
    }

    // Boost score based on recency
    if (result.updatedAt) {
      const daysSinceUpdate = (Date.now() - new Date(result.updatedAt)) / (1000 * 60 * 60 * 24);
      score += Math.max(0, 5 - daysSinceUpdate); // Recent updates get higher score
    }

    return score;
  }

  /**
   * Generate highlighted text for search results
   */
  generateHighlight(result, query, modelName) {
    if (!query) return {};

    const highlights = {};
    const queryTerms = query.toLowerCase().split(' ');
    const searchFields = this.getSearchableFields(modelName);

    for (const field of searchFields) {
      const fieldValue = (result[field] || '').toString();
      let highlightedValue = fieldValue;

      for (const term of queryTerms) {
        const regex = new RegExp(`(${term})`, 'gi');
        highlightedValue = highlightedValue.replace(regex, '<mark>$1</mark>');
      }

      if (highlightedValue !== fieldValue) {
        highlights[field] = highlightedValue;
      }
    }

    return highlights;
  }

  /**
   * Generate URL for search result
   */
  generateResultUrl(result, modelName) {
    const urlMap = {
      Task: `/tasks/${result._id}`,
      Project: `/projects/${result._id}`,
      User: `/users/${result._id}`,
      Sprint: `/sprints/${result._id}`
    };

    return urlMap[modelName] || '#';
  }

  /**
   * Generate search facets for filtering
   */
  async generateSearchFacets(query, filters) {
    try {
      const facets = {};

      // Task facets
  const Task = loadModel('Task');
      if (Task) {
        const taskFacets = await Task.aggregate([
          { $match: filters.Task || {} },
          {
            $facet: {
              status: [
                { $group: { _id: '$status', count: { $sum: 1 } } },
                { $sort: { count: -1 } }
              ],
              priority: [
                { $group: { _id: '$priority', count: { $sum: 1 } } },
                { $sort: { count: -1 } }
              ],
              assignedTo: [
                { $group: { _id: '$assignedTo', count: { $sum: 1 } } },
                { $sort: { count: -1 } },
                { $limit: 10 }
              ]
            }
          }
        ]);

        if (taskFacets.length > 0) {
          facets.tasks = taskFacets[0];
        }
      }

      // Project facets
  const Project = loadModel('Project');
      if (Project) {
        const projectFacets = await Project.aggregate([
          { $match: filters.Project || {} },
          {
            $facet: {
              status: [
                { $group: { _id: '$status', count: { $sum: 1 } } },
                { $sort: { count: -1 } }
              ],
              owner: [
                { $group: { _id: '$owner', count: { $sum: 1 } } },
                { $sort: { count: -1 } },
                { $limit: 10 }
              ]
            }
          }
        ]);

        if (projectFacets.length > 0) {
          facets.projects = projectFacets[0];
        }
      }

      return facets;
    } catch (error) {
      logger.error('Failed to generate search facets:', error);
      return {};
    }
  }

  /**
   * Generate search suggestions for empty results
   */
  async generateSearchSuggestions(query) {
    try {
      const suggestions = [];

      // Get popular search terms
      const popularTerms = Array.from(this.searchStats.keys())
        .sort((a, b) => (this.searchStats.get(b).count || 0) - (this.searchStats.get(a).count || 0))
        .slice(0, 5);

      suggestions.push(...popularTerms.map(term => ({
        type: 'popular',
        text: term,
        description: 'Popular search'
      })));

      // Generate fuzzy suggestions
      const fuzzyMatches = await this.findFuzzySuggestions(query);
      suggestions.push(...fuzzyMatches);

      return suggestions.slice(0, 10);
    } catch (error) {
      logger.error('Failed to generate suggestions:', error);
      return [];
    }
  }

  /**
   * Find fuzzy match suggestions
   */
  async findFuzzySuggestions(query) {
    // This is a simplified version - in production, you might use
    // a proper fuzzy search library like Levenshtein distance
    const suggestions = [];
    
    try {
      // Search for similar terms in task names
  const Task = loadModel('Task');
      if (Task) {
        const similarTasks = await Task.aggregate([
          {
            $match: {
              name: { $regex: query.substring(0, 3), $options: 'i' }
            }
          },
          {
            $group: {
              _id: '$name',
              count: { $sum: 1 }
            }
          },
          { $sort: { count: -1 } },
          { $limit: 5 }
        ]);

        suggestions.push(...similarTasks.map(task => ({
          type: 'fuzzy',
          text: task._id,
          description: 'Similar task name'
        })));
      }
    } catch (error) {
      logger.debug('Fuzzy suggestions error:', error);
    }

    return suggestions;
  }

  /**
   * Track search statistics
   */
  trackSearchStats(query, action, resultCount = 0, searchTime = 0) {
    const key = query.toLowerCase().trim();
    
    if (!this.searchStats.has(key)) {
      this.searchStats.set(key, {
        query: key,
        count: 0,
        totalResults: 0,
        avgSearchTime: 0,
        lastSearched: null
      });
    }

    const stats = this.searchStats.get(key);
    
    if (action === 'executed') {
      stats.count++;
      stats.totalResults += resultCount;
      stats.avgSearchTime = ((stats.avgSearchTime * (stats.count - 1)) + searchTime) / stats.count;
      stats.lastSearched = new Date();
    }

    this.searchStats.set(key, stats);
  }

  /**
   * Get search analytics
   */
  getSearchAnalytics() {
    const analytics = {
      totalSearches: 0,
      uniqueQueries: this.searchStats.size,
      popularQueries: [],
      avgSearchTime: 0,
      zeroResultQueries: []
    };

    let totalTime = 0;
    const sortedQueries = Array.from(this.searchStats.values())
      .sort((a, b) => b.count - a.count);

    for (const stats of sortedQueries) {
      analytics.totalSearches += stats.count;
      totalTime += stats.avgSearchTime * stats.count;
      
      if (stats.totalResults === 0) {
        analytics.zeroResultQueries.push(stats.query);
      }
    }

    analytics.avgSearchTime = analytics.totalSearches > 0 ? totalTime / analytics.totalSearches : 0;
    analytics.popularQueries = sortedQueries.slice(0, 10);

    return analytics;
  }

  /**
   * Optimize search indexes
   */
  async optimizeSearchIndexes() {
    try {
      const optimization = await dbOptimizationService.optimizeCollections();
      logger.info('Search indexes optimized:', optimization);
      return optimization;
    } catch (error) {
      logger.error('Failed to optimize search indexes:', error);
      throw error;
    }
  }

  /**
   * Rebuild search indexes and refresh caches
   */
  async rebuildIndexes(collections) {
    try {
      const targetModels = Array.isArray(collections) && collections.length > 0
        ? collections
        : null;

      const indexResults = await this.createSearchIndexes(targetModels);
      await this.buildSearchCache();

      return {
        timestamp: new Date(),
        modelsProcessed: indexResults,
        cacheRebuilt: true
      };
    } catch (error) {
      logger.error('Failed to rebuild search indexes:', error);
      throw error;
    }
  }
}

// Singleton instance
const searchService = new AdvancedSearchService();

// Provide both legacy and new naming conventions
const advancedSearchService = searchService;

module.exports = {
  searchService,
  advancedSearchService,
  AdvancedSearchService
};