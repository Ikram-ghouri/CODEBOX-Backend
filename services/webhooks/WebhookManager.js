const QueueManager = require('../queue/QueueManager');
const logger = require('../../utils/logger');
const crypto = require('crypto');

/**
 * Advanced Webhook Manager
 * Handles webhooks from multiple agile tools with validation, rate limiting, and processing
 */
class WebhookManager {
  constructor() {
    this.processors = new Map();
    this.rateLimits = new Map();
    this.webhookSecrets = new Map();
    this.isInitialized = false;
  }

  /**
   * Initialize webhook manager
   */
  async initialize() {
    try {
      await this.setupProcessors();
      await this.loadWebhookSecrets();
      this.setupRateLimiting();
      
      this.isInitialized = true;
      logger.info('Webhook Manager initialized successfully');
      
      return true;
    } catch (error) {
      logger.error('Failed to initialize Webhook Manager:', error);
      return false;
    }
  }

  /**
   * Setup webhook processors for different platforms
   */
  async setupProcessors() {
    // GitLab processor
    this.processors.set('gitlab', {
      validator: this.validateGitLabWebhook.bind(this),
      processor: this.processGitLabWebhook.bind(this),
      events: ['push', 'merge_request', 'issue', 'pipeline', 'tag_push', 'wiki_page']
    });

    // GitHub processor
    this.processors.set('github', {
      validator: this.validateGitHubWebhook.bind(this),
      processor: this.processGitHubWebhook.bind(this),
      events: ['push', 'pull_request', 'issues', 'workflow_run', 'release', 'fork']
    });

    // Jira processor
    this.processors.set('jira', {
      validator: this.validateJiraWebhook.bind(this),
      processor: this.processJiraWebhook.bind(this),
      events: ['jira:issue_created', 'jira:issue_updated', 'jira:issue_deleted', 'jira:version_released']
    });

    // Trello processor
    this.processors.set('trello', {
      validator: this.validateTrelloWebhook.bind(this),
      processor: this.processTrelloWebhook.bind(this),
      events: ['createCard', 'updateCard', 'deleteCard', 'moveCard']
    });

    // Asana processor
    this.processors.set('asana', {
      validator: this.validateAsanaWebhook.bind(this),
      processor: this.processAsanaWebhook.bind(this),
      events: ['task_created', 'task_updated', 'task_deleted', 'project_updated']
    });

    // Slack processor (for notifications and commands)
    this.processors.set('slack', {
      validator: this.validateSlackWebhook.bind(this),
      processor: this.processSlackWebhook.bind(this),
      events: ['message', 'slash_command', 'interactive_component']
    });

    logger.info('Webhook processors setup complete');
  }

  /**
   * Load webhook secrets from environment or database
   */
  async loadWebhookSecrets() {
    // Load secrets for webhook validation
    this.webhookSecrets.set('gitlab', process.env.GITLAB_WEBHOOK_SECRET || '');
    this.webhookSecrets.set('github', process.env.GITHUB_WEBHOOK_SECRET || '');
    this.webhookSecrets.set('jira', process.env.JIRA_WEBHOOK_SECRET || '');
    this.webhookSecrets.set('trello', process.env.TRELLO_WEBHOOK_SECRET || '');
    this.webhookSecrets.set('asana', process.env.ASANA_WEBHOOK_SECRET || '');
    this.webhookSecrets.set('slack', process.env.SLACK_WEBHOOK_SECRET || '');

    logger.info('Webhook secrets loaded');
  }

  /**
   * Setup rate limiting for webhook endpoints
   */
  setupRateLimiting() {
    // Configure rate limits per platform
    this.rateLimits.set('gitlab', { requests: 100, window: 60000 }); // 100 requests per minute
    this.rateLimits.set('github', { requests: 100, window: 60000 });
    this.rateLimits.set('jira', { requests: 50, window: 60000 });
    this.rateLimits.set('trello', { requests: 30, window: 60000 });
    this.rateLimits.set('asana', { requests: 30, window: 60000 });
    this.rateLimits.set('slack', { requests: 200, window: 60000 });

    logger.info('Rate limiting configured');
  }

  /**
   * Process incoming webhook
   */
  async processIncomingWebhook(platform, headers, body, query = {}) {
    if (!this.isInitialized) {
      throw new Error('Webhook Manager not initialized');
    }

    const processor = this.processors.get(platform);
    if (!processor) {
      throw new Error(`Unsupported platform: ${platform}`);
    }

    try {
      // Rate limiting check
      if (!this.checkRateLimit(platform, headers)) {
        throw new Error(`Rate limit exceeded for platform: ${platform}`);
      }

      // Validate webhook
      const isValid = await processor.validator(headers, body, query);
      if (!isValid) {
        throw new Error(`Webhook validation failed for platform: ${platform}`);
      }

      // Extract event type
      const eventType = this.extractEventType(platform, headers, body);
      
      // Check if event type is supported
      if (!processor.events.includes(eventType)) {
        logger.warn(`Unsupported event type '${eventType}' for platform '${platform}'`);
        return { status: 'ignored', reason: 'unsupported_event_type' };
      }

      // Queue webhook for processing
      const job = await QueueManager.addWebhookJob(platform, {
        eventType,
        headers,
        body,
        query,
        processedAt: new Date()
      });

      logger.info(`Webhook from ${platform} queued for processing (Job ID: ${job.id})`);

      return {
        status: 'queued',
        platform,
        eventType,
        jobId: job.id,
        timestamp: new Date()
      };

    } catch (error) {
      logger.error(`Failed to process webhook from ${platform}:`, error);
      throw error;
    }
  }

  /**
   * Check rate limit for platform
   */
  checkRateLimit(platform, headers) {
    // Implementation would include in-memory or Redis-based rate limiting
    // For now, returning true (rate limiting logic would be implemented here)
    return true;
  }

  /**
   * Extract event type from webhook
   */
  extractEventType(platform, headers, body) {
    switch (platform) {
      case 'gitlab':
        return headers['x-gitlab-event'] || 'unknown';
      case 'github':
        return headers['x-github-event'] || 'unknown';
      case 'jira':
        return body.webhookEvent || 'unknown';
      case 'trello':
        return body.action?.type || 'unknown';
      case 'asana':
        return body.events?.[0]?.type || 'unknown';
      case 'slack':
        return body.type || headers['x-slack-request-type'] || 'unknown';
      default:
        return 'unknown';
    }
  }

  // ==================== WEBHOOK VALIDATORS ====================

  /**
   * Validate GitLab webhook
   */
  async validateGitLabWebhook(headers, body, query) {
    const secret = this.webhookSecrets.get('gitlab');
    if (!secret) {
      logger.warn('GitLab webhook secret not configured');
      return true; // Allow if no secret configured
    }

    const signature = headers['x-gitlab-token'];
    return signature === secret;
  }

  /**
   * Validate GitHub webhook
   */
  async validateGitHubWebhook(headers, body, query) {
    const secret = this.webhookSecrets.get('github');
    if (!secret) {
      logger.warn('GitHub webhook secret not configured');
      return true;
    }

    const signature = headers['x-hub-signature-256'];
    if (!signature) {
      return false;
    }

    const expectedSignature = 'sha256=' + crypto
      .createHmac('sha256', secret)
      .update(JSON.stringify(body))
      .digest('hex');

    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expectedSignature)
    );
  }

  /**
   * Validate Jira webhook
   */
  async validateJiraWebhook(headers, body, query) {
    // Jira webhook validation logic
    const secret = this.webhookSecrets.get('jira');
    if (!secret) return true;

    // Implementation would depend on Jira's webhook security mechanism
    return true;
  }

  /**
   * Validate Trello webhook
   */
  async validateTrelloWebhook(headers, body, query) {
    // Trello webhook validation logic
    const secret = this.webhookSecrets.get('trello');
    if (!secret) return true;

    // Trello uses different validation mechanism
    return true;
  }

  /**
   * Validate Asana webhook
   */
  async validateAsanaWebhook(headers, body, query) {
    // Asana webhook validation logic
    const secret = this.webhookSecrets.get('asana');
    if (!secret) return true;

    const signature = headers['x-hook-signature'];
    if (!signature) return false;

    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(JSON.stringify(body))
      .digest('hex');

    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expectedSignature)
    );
  }

  /**
   * Validate Slack webhook
   */
  async validateSlackWebhook(headers, body, query) {
    // Slack webhook validation logic
    const secret = this.webhookSecrets.get('slack');
    if (!secret) return true;

    // Slack uses timestamp and signature validation
    const timestamp = headers['x-slack-request-timestamp'];
    const signature = headers['x-slack-signature'];

    if (!timestamp || !signature) return false;

    // Check timestamp (prevent replay attacks)
    const time = Math.floor(new Date().getTime() / 1000);
    if (Math.abs(time - timestamp) > 300) { // 5 minutes
      return false;
    }

    const sigBasestring = `v0:${timestamp}:${JSON.stringify(body)}`;
    const expectedSignature = 'v0=' + crypto
      .createHmac('sha256', secret)
      .update(sigBasestring)
      .digest('hex');

    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expectedSignature)
    );
  }

  // ==================== WEBHOOK PROCESSORS ====================

  /**
   * Process GitLab webhook
   */
  async processGitLabWebhook(eventType, data) {
    logger.debug(`Processing GitLab ${eventType} event`);
    
    switch (eventType) {
      case 'push':
        return await this.processGitLabPush(data);
      case 'merge_request':
        return await this.processGitLabMergeRequest(data);
      case 'issue':
        return await this.processGitLabIssue(data);
      case 'pipeline':
        return await this.processGitLabPipeline(data);
      default:
        logger.warn(`Unhandled GitLab event type: ${eventType}`);
        return { status: 'ignored', eventType };
    }
  }

  /**
   * Process GitHub webhook
   */
  async processGitHubWebhook(eventType, data) {
    logger.debug(`Processing GitHub ${eventType} event`);
    
    switch (eventType) {
      case 'push':
        return await this.processGitHubPush(data);
      case 'pull_request':
        return await this.processGitHubPullRequest(data);
      case 'issues':
        return await this.processGitHubIssue(data);
      case 'workflow_run':
        return await this.processGitHubWorkflow(data);
      default:
        logger.warn(`Unhandled GitHub event type: ${eventType}`);
        return { status: 'ignored', eventType };
    }
  }

  /**
   * Process Jira webhook
   */
  async processJiraWebhook(eventType, data) {
    logger.debug(`Processing Jira ${eventType} event`);
    
    switch (eventType) {
      case 'jira:issue_created':
      case 'jira:issue_updated':
      case 'jira:issue_deleted':
        return await this.processJiraIssue(eventType, data);
      case 'jira:version_released':
        return await this.processJiraRelease(data);
      default:
        logger.warn(`Unhandled Jira event type: ${eventType}`);
        return { status: 'ignored', eventType };
    }
  }

  /**
   * Process Trello webhook
   */
  async processTrelloWebhook(eventType, data) {
    logger.debug(`Processing Trello ${eventType} event`);
    
    switch (eventType) {
      case 'createCard':
      case 'updateCard':
      case 'deleteCard':
        return await this.processTrelloCard(eventType, data);
      case 'moveCard':
        return await this.processTrelloCardMove(data);
      default:
        logger.warn(`Unhandled Trello event type: ${eventType}`);
        return { status: 'ignored', eventType };
    }
  }

  /**
   * Process Asana webhook
   */
  async processAsanaWebhook(eventType, data) {
    logger.debug(`Processing Asana ${eventType} event`);
    
    switch (eventType) {
      case 'task_created':
      case 'task_updated':
      case 'task_deleted':
        return await this.processAsanaTask(eventType, data);
      case 'project_updated':
        return await this.processAsanaProject(data);
      default:
        logger.warn(`Unhandled Asana event type: ${eventType}`);
        return { status: 'ignored', eventType };
    }
  }

  /**
   * Process Slack webhook
   */
  async processSlackWebhook(eventType, data) {
    logger.debug(`Processing Slack ${eventType} event`);
    
    switch (eventType) {
      case 'message':
        return await this.processSlackMessage(data);
      case 'slash_command':
        return await this.processSlackCommand(data);
      case 'interactive_component':
        return await this.processSlackInteraction(data);
      default:
        logger.warn(`Unhandled Slack event type: ${eventType}`);
        return { status: 'ignored', eventType };
    }
  }

  // ==================== SPECIFIC EVENT PROCESSORS ====================

  async processGitLabPush(data) {
    // Extract relevant information and sync with tasks/sprints
    const commits = data.body.commits || [];
    const projectId = data.body.project?.id;
    
    // Find related tasks based on commit messages
    // Update task status, add commits info
    // Trigger analytics update
    
    return { status: 'processed', commits: commits.length, projectId };
  }

  async processGitLabMergeRequest(data) {
    // Process merge request events
    const mrData = data.body.object_attributes || {};
    
    // Update related tasks
    // Trigger code review metrics
    
    return { status: 'processed', mergeRequest: mrData.id };
  }

  async processGitLabIssue(data) {
    // Process GitLab issue events
    const issueData = data.body.object_attributes || {};
    
    // Sync with internal task system
    // Update analytics
    
    return { status: 'processed', issue: issueData.id };
  }

  async processGitLabPipeline(data) {
    // Process pipeline events
    const pipelineData = data.body.object_attributes || {};
    
    // Update CI/CD metrics
    // Link to related tasks
    
    return { status: 'processed', pipeline: pipelineData.id };
  }

  async processGitHubPush(data) {
    // Similar to GitLab push processing
    const commits = data.body.commits || [];
    
    return { status: 'processed', commits: commits.length };
  }

  async processGitHubPullRequest(data) {
    // Process GitHub pull request events
    const prData = data.body.pull_request || {};
    
    return { status: 'processed', pullRequest: prData.number };
  }

  async processGitHubIssue(data) {
    // Process GitHub issue events
    const issueData = data.body.issue || {};
    
    return { status: 'processed', issue: issueData.number };
  }

  async processGitHubWorkflow(data) {
    // Process GitHub Actions workflow events
    const workflowData = data.body.workflow_run || {};
    
    return { status: 'processed', workflow: workflowData.id };
  }

  async processJiraIssue(eventType, data) {
    // Process Jira issue events
    const issueData = data.body.issue || {};
    
    return { status: 'processed', eventType, issue: issueData.key };
  }

  async processJiraRelease(data) {
    // Process Jira release events
    const versionData = data.body.version || {};
    
    return { status: 'processed', version: versionData.name };
  }

  async processTrelloCard(eventType, data) {
    // Process Trello card events
    const cardData = data.body.action?.data?.card || {};
    
    return { status: 'processed', eventType, card: cardData.id };
  }

  async processTrelloCardMove(data) {
    // Process Trello card movement
    const cardData = data.body.action?.data?.card || {};
    const listData = data.body.action?.data?.list || {};
    
    return { status: 'processed', card: cardData.id, newList: listData.name };
  }

  async processAsanaTask(eventType, data) {
    // Process Asana task events
    const taskData = data.body.events?.[0]?.resource || {};
    
    return { status: 'processed', eventType, task: taskData.gid };
  }

  async processAsanaProject(data) {
    // Process Asana project events
    const projectData = data.body.events?.[0]?.resource || {};
    
    return { status: 'processed', project: projectData.gid };
  }

  async processSlackMessage(data) {
    // Process Slack message events
    const messageData = data.body.event || {};
    
    return { status: 'processed', message: messageData.ts };
  }

  async processSlackCommand(data) {
    // Process Slack slash commands
    const commandData = data.body;
    
    return { status: 'processed', command: commandData.command };
  }

  async processSlackInteraction(data) {
    // Process Slack interactive components
    const interactionData = data.body;
    
    return { status: 'processed', interaction: interactionData.type };
  }

  /**
   * Get webhook statistics
   */
  async getWebhookStats() {
    const stats = {};
    
    for (const [platform, processor] of this.processors) {
      stats[platform] = {
        supportedEvents: processor.events,
        rateLimit: this.rateLimits.get(platform),
        hasSecret: this.webhookSecrets.has(platform) && this.webhookSecrets.get(platform) !== ''
      };
    }
    
    return stats;
  }

  /**
   * Health check
   */
  async healthCheck() {
    return {
      status: this.isInitialized ? 'healthy' : 'not_initialized',
      platforms: Array.from(this.processors.keys()),
      secretsConfigured: Array.from(this.webhookSecrets.entries())
        .filter(([_, secret]) => secret !== '').length
    };
  }

  /**
   * Shutdown webhook manager
   */
  async shutdown() {
    this.isInitialized = false;
    logger.info('Webhook Manager shutdown');
  }
}

module.exports = new WebhookManager();