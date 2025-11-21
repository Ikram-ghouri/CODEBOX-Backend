const Joi = require('joi');
const logger = require('../../utils/logger');

/**
 * Data validation for ingestion pipeline
 */
class DataValidator {
  constructor() {
    this.schemas = new Map();
    this.validationCache = new Map();
    this.validationStats = {
      totalValidations: 0,
      successfulValidations: 0,
      failedValidations: 0,
      cacheHits: 0
    };
  }

  /**
   * Initialize validator with schemas
   */
  async initialize() {
    this.registerDefaultSchemas();
    logger.info('Data Validator initialized');
  }

  /**
   * Register default validation schemas
   */
  registerDefaultSchemas() {
    // Data source configuration schema
    this.schemas.set('dataSourceConfig', Joi.object({
      id: Joi.string().required(),
      name: Joi.string().required(),
      type: Joi.string().valid('jira', 'github', 'gitlab').required(),
      enabled: Joi.boolean().default(true),
      config: Joi.object().required()
    }));

    // Jira data schemas
    this.schemas.set('jiraIssue', Joi.object({
      id: Joi.string().required(),
      key: Joi.string().required(),
      summary: Joi.string().required(),
      description: Joi.string().allow(null, ''),
      issueType: Joi.object({
        id: Joi.string().required(),
        name: Joi.string().required(),
        iconUrl: Joi.string().uri().allow(null)
      }).allow(null),
      status: Joi.object({
        id: Joi.string().required(),
        name: Joi.string().required(),
        categoryId: Joi.string().allow(null),
        categoryName: Joi.string().allow(null)
      }).allow(null),
      priority: Joi.object({
        id: Joi.string().required(),
        name: Joi.string().required(),
        iconUrl: Joi.string().uri().allow(null)
      }).allow(null),
      assignee: Joi.object({
        accountId: Joi.string().required(),
        displayName: Joi.string().required(),
        emailAddress: Joi.string().email().allow(null)
      }).allow(null),
      reporter: Joi.object({
        accountId: Joi.string().required(),
        displayName: Joi.string().required(),
        emailAddress: Joi.string().email().allow(null)
      }).allow(null),
      project: Joi.object({
        id: Joi.string().required(),
        key: Joi.string().required(),
        name: Joi.string().required()
      }).allow(null),
      created: Joi.string().isoDate().required(),
      updated: Joi.string().isoDate().required(),
      resolutionDate: Joi.string().isoDate().allow(null),
      storyPoints: Joi.number().allow(null),
      timeTracking: Joi.object().allow(null),
      sprints: Joi.array().items(Joi.object()).default([]),
      fixVersions: Joi.array().items(Joi.object()).default([]),
      components: Joi.array().items(Joi.object()).default([]),
      changelog: Joi.array().items(Joi.object()).default([])
    }));

    // GitHub data schemas
    this.schemas.set('githubIssue', Joi.object({
      id: Joi.number().required(),
      number: Joi.number().required(),
      title: Joi.string().required(),
      body: Joi.string().allow(null, ''),
      state: Joi.string().valid('open', 'closed').required(),
      locked: Joi.boolean().required(),
      repository: Joi.string().required(),
      user: Joi.object({
        login: Joi.string().required(),
        id: Joi.number().required()
      }).required(),
      assignees: Joi.array().items(Joi.object({
        login: Joi.string().required(),
        id: Joi.number().required()
      })).default([]),
      labels: Joi.array().items(Joi.object({
        id: Joi.number().required(),
        name: Joi.string().required(),
        color: Joi.string().required(),
        description: Joi.string().allow(null, '')
      })).default([]),
      milestone: Joi.object().allow(null),
      createdAt: Joi.string().isoDate().required(),
      updatedAt: Joi.string().isoDate().required(),
      closedAt: Joi.string().isoDate().allow(null),
      commentsCount: Joi.number().default(0)
    }));

    this.schemas.set('githubPullRequest', Joi.object({
      id: Joi.number().required(),
      number: Joi.number().required(),
      title: Joi.string().required(),
      body: Joi.string().allow(null, ''),
      state: Joi.string().valid('open', 'closed').required(),
      locked: Joi.boolean().required(),
      repository: Joi.string().required(),
      user: Joi.object({
        login: Joi.string().required(),
        id: Joi.number().required()
      }).required(),
      assignees: Joi.array().default([]),
      requestedReviewers: Joi.array().default([]),
      labels: Joi.array().default([]),
      milestone: Joi.object().allow(null),
      head: Joi.object({
        ref: Joi.string().required(),
        sha: Joi.string().required(),
        repo: Joi.string().allow(null)
      }).required(),
      base: Joi.object({
        ref: Joi.string().required(),
        sha: Joi.string().required(),
        repo: Joi.string().required()
      }).required(),
      merged: Joi.boolean().required(),
      mergeable: Joi.boolean().allow(null),
      mergedAt: Joi.string().isoDate().allow(null),
      createdAt: Joi.string().isoDate().required(),
      updatedAt: Joi.string().isoDate().required(),
      closedAt: Joi.string().isoDate().allow(null)
    }));

    // GitLab data schemas
    this.schemas.set('gitlabIssue', Joi.object({
      id: Joi.number().required(),
      iid: Joi.number().required(),
      projectId: Joi.number().required(),
      title: Joi.string().required(),
      description: Joi.string().allow(null, ''),
      state: Joi.string().valid('opened', 'closed').required(),
      createdAt: Joi.string().isoDate().required(),
      updatedAt: Joi.string().isoDate().required(),
      closedAt: Joi.string().isoDate().allow(null),
      dueDate: Joi.string().isoDate().allow(null),
      confidential: Joi.boolean().default(false),
      discussionLocked: Joi.boolean().default(false),
      webUrl: Joi.string().uri().required(),
      author: Joi.object({
        id: Joi.number().required(),
        username: Joi.string().required(),
        name: Joi.string().required()
      }).required(),
      assignees: Joi.array().default([]),
      assignee: Joi.object().allow(null),
      labels: Joi.array().default([]),
      milestone: Joi.object().allow(null),
      timeStats: Joi.object().default({}),
      weight: Joi.number().allow(null),
      userNotesCount: Joi.number().default(0)
    }));

    // Common schemas
    this.schemas.set('ingestedData', Joi.object({
      dataSourceId: Joi.string().required(),
      data: Joi.alternatives().try(
        Joi.array().items(Joi.object()),
        Joi.object()
      ).required(),
      timestamp: Joi.date().required(),
      metadata: Joi.object({
        originalSize: Joi.number().required(),
        transformedSize: Joi.number().required(),
        processingTime: Joi.number().required()
      }).required()
    }));

    logger.debug(`Registered ${this.schemas.size} validation schemas`);
  }

  /**
   * Validate data source configuration
   */
  async validateDataSourceConfig(config) {
    try {
      const schema = this.schemas.get('dataSourceConfig');
      const { error, value } = schema.validate(config, { allowUnknown: true });
      
      if (error) {
        throw new Error(`Data source config validation failed: ${error.details.map(d => d.message).join(', ')}`);
      }

      // Type-specific validation
      await this.validateTypeSpecificConfig(value);

      this.validationStats.totalValidations++;
      this.validationStats.successfulValidations++;

      logger.debug(`Validated data source config: ${value.id}`);
      return value;
    } catch (error) {
      this.validationStats.totalValidations++;
      this.validationStats.failedValidations++;
      logger.error('Data source config validation failed:', error);
      throw error;
    }
  }

  /**
   * Validate type-specific configuration
   */
  async validateTypeSpecificConfig(config) {
    switch (config.type) {
      case 'jira':
        this.validateJiraConfig(config.config);
        break;
      case 'github':
        this.validateGitHubConfig(config.config);
        break;
      case 'gitlab':
        this.validateGitLabConfig(config.config);
        break;
      default:
        throw new Error(`Unsupported data source type: ${config.type}`);
    }
  }

  /**
   * Validate Jira configuration
   */
  validateJiraConfig(config) {
    const schema = Joi.object({
      baseUrl: Joi.string().uri().required(),
      apiToken: Joi.string().required(),
      email: Joi.string().email(),
      projectKeys: Joi.array().items(Joi.string()),
      defaultPollInterval: Joi.number().min(60000).default(300000), // Minimum 1 minute
      rateLimit: Joi.object({
        requests: Joi.number().positive().required(),
        window: Joi.number().positive().required()
      })
    });

    const { error, value } = schema.validate(config);
    if (error) {
      throw new Error(`Jira config validation failed: ${error.details.map(d => d.message).join(', ')}`);
    }

    return value;
  }

  /**
   * Validate GitHub configuration
   */
  validateGitHubConfig(config) {
    const schema = Joi.object({
      token: Joi.string().required(),
      repositories: Joi.array().items(Joi.string().pattern(/^[^\/]+\/[^\/]+$/)),
      organization: Joi.string(),
      defaultPollInterval: Joi.number().min(60000).default(600000), // Minimum 1 minute
      rateLimit: Joi.object({
        requests: Joi.number().positive().required(),
        window: Joi.number().positive().required()
      })
    });

    const { error, value } = schema.validate(config);
    if (error) {
      throw new Error(`GitHub config validation failed: ${error.details.map(d => d.message).join(', ')}`);
    }

    return value;
  }

  /**
   * Validate GitLab configuration
   */
  validateGitLabConfig(config) {
    const schema = Joi.object({
      baseUrl: Joi.string().uri().default('https://gitlab.com'),
      token: Joi.string().required(),
      projectIds: Joi.array().items(Joi.number().positive()),
      groupIds: Joi.array().items(Joi.number().positive()),
      defaultPollInterval: Joi.number().min(60000).default(600000), // Minimum 1 minute
      rateLimit: Joi.object({
        requests: Joi.number().positive().required(),
        window: Joi.number().positive().required()
      })
    });

    const { error, value } = schema.validate(config);
    if (error) {
      throw new Error(`GitLab config validation failed: ${error.details.map(d => d.message).join(', ')}`);
    }

    return value;
  }

  /**
   * Validate incoming data from data sources
   */
  async validateIncomingData(dataSourceId, data) {
    try {
      // Generate cache key
      const cacheKey = this.generateCacheKey(dataSourceId, data);
      
      // Check cache first
      if (this.validationCache.has(cacheKey)) {
        this.validationStats.cacheHits++;
        return this.validationCache.get(cacheKey);
      }

      const dataSource = this.getDataSourceType(dataSourceId);
      let validatedData = data;

      if (Array.isArray(data)) {
        validatedData = await this.validateDataArray(dataSource, data);
      } else if (typeof data === 'object' && data !== null) {
        validatedData = await this.validateDataObject(dataSource, data);
      } else {
        throw new Error(`Invalid data format for ${dataSourceId}`);
      }

      // Cache the result
      this.cacheValidationResult(cacheKey, validatedData);

      this.validationStats.totalValidations++;
      this.validationStats.successfulValidations++;

      logger.debug(`Validated incoming data for ${dataSourceId}: ${Array.isArray(data) ? data.length : 1} items`);
      return validatedData;
    } catch (error) {
      this.validationStats.totalValidations++;
      this.validationStats.failedValidations++;
      logger.error(`Data validation failed for ${dataSourceId}:`, error);
      throw error;
    }
  }

  /**
   * Validate array of data objects
   */
  async validateDataArray(dataSourceType, dataArray) {
    const validatedItems = [];
    const errors = [];

    for (let i = 0; i < dataArray.length; i++) {
      try {
        const validatedItem = await this.validateDataObject(dataSourceType, dataArray[i]);
        validatedItems.push(validatedItem);
      } catch (error) {
        errors.push({ index: i, error: error.message, item: dataArray[i] });
        logger.warn(`Validation failed for item ${i}:`, error.message);
      }
    }

    // If too many errors, reject the entire batch
    const errorRate = errors.length / dataArray.length;
    if (errorRate > 0.1) { // More than 10% errors
      throw new Error(`High validation error rate: ${errors.length}/${dataArray.length} items failed validation`);
    }

    if (errors.length > 0) {
      logger.warn(`Validation completed with ${errors.length} errors out of ${dataArray.length} items`);
    }

    return validatedItems;
  }

  /**
   * Validate single data object
   */
  async validateDataObject(dataSourceType, dataObject) {
    // Determine the appropriate schema based on data source and object type
    const schemaName = this.getSchemaName(dataSourceType, dataObject);
    const schema = this.schemas.get(schemaName);

    if (!schema) {
      // If no specific schema, do basic validation
      return this.performBasicValidation(dataObject);
    }

    const { error, value } = schema.validate(dataObject, { 
      allowUnknown: true,
      stripUnknown: false 
    });

    if (error) {
      throw new Error(`Schema validation failed: ${error.details.map(d => d.message).join(', ')}`);
    }

    return value;
  }

  /**
   * Determine schema name based on data source and object structure
   */
  getSchemaName(dataSourceType, dataObject) {
    if (!dataObject || typeof dataObject !== 'object') {
      return null;
    }

    switch (dataSourceType) {
      case 'jira':
        if (dataObject.key && dataObject.fields) return 'jiraIssue';
        break;
      case 'github':
        if (dataObject.pull_request) return 'githubPullRequest';
        if (dataObject.number && dataObject.title) return 'githubIssue';
        break;
      case 'gitlab':
        if (dataObject.iid && dataObject.project_id) return 'gitlabIssue';
        break;
    }

    return null;
  }

  /**
   * Perform basic validation when no schema is available
   */
  performBasicValidation(dataObject) {
    if (!dataObject || typeof dataObject !== 'object') {
      throw new Error('Data must be a non-null object');
    }

    // Basic required fields check
    if (!dataObject.id && !dataObject.iid) {
      throw new Error('Data object must have an id or iid field');
    }

    // Date validation for common date fields
    const dateFields = ['created', 'updated', 'createdAt', 'updatedAt', 'created_at', 'updated_at'];
    for (const field of dateFields) {
      if (dataObject[field] && !this.isValidDate(dataObject[field])) {
        throw new Error(`Invalid date format for field: ${field}`);
      }
    }

    return dataObject;
  }

  /**
   * Validate date format
   */
  isValidDate(dateString) {
    const date = new Date(dateString);
    return date instanceof Date && !isNaN(date.getTime());
  }

  /**
   * Get data source type from ID
   */
  getDataSourceType(dataSourceId) {
    // Simple heuristic based on common naming patterns
    if (dataSourceId.includes('jira')) return 'jira';
    if (dataSourceId.includes('github')) return 'github';
    if (dataSourceId.includes('gitlab')) return 'gitlab';
    
    // Default fallback
    return 'unknown';
  }

  /**
   * Generate cache key for validation result
   */
  generateCacheKey(dataSourceId, data) {
    const dataHash = require('crypto')
      .createHash('md5')
      .update(JSON.stringify(data))
      .digest('hex');
    
    return `${dataSourceId}:${dataHash}`;
  }

  /**
   * Cache validation result
   */
  cacheValidationResult(cacheKey, result) {
    // Limit cache size
    if (this.validationCache.size >= 1000) {
      const firstKey = this.validationCache.keys().next().value;
      this.validationCache.delete(firstKey);
    }

    this.validationCache.set(cacheKey, result);
  }

  /**
   * Register custom validation schema
   */
  registerSchema(name, schema) {
    this.schemas.set(name, schema);
    logger.debug(`Registered custom validation schema: ${name}`);
  }

  /**
   * Get validation statistics
   */
  getStatistics() {
    return {
      ...this.validationStats,
      cacheSize: this.validationCache.size,
      registeredSchemas: this.schemas.size,
      successRate: this.validationStats.totalValidations > 0 ? 
        (this.validationStats.successfulValidations / this.validationStats.totalValidations) * 100 : 0,
      cacheHitRate: this.validationStats.totalValidations > 0 ?
        (this.validationStats.cacheHits / this.validationStats.totalValidations) * 100 : 0
    };
  }

  /**
   * Clear validation cache
   */
  clearCache() {
    this.validationCache.clear();
    logger.info('Validation cache cleared');
  }

  /**
   * Reset statistics
   */
  resetStatistics() {
    this.validationStats = {
      totalValidations: 0,
      successfulValidations: 0,
      failedValidations: 0,
      cacheHits: 0
    };
    logger.info('Validation statistics reset');
  }
}

module.exports = DataValidator;