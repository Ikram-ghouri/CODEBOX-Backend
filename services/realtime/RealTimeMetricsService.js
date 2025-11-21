const WebSocket = require('ws');
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const QueueManager = require('../queue/QueueManager');
const AnalyticsProcessor = require('../analytics/AnalyticsProcessor');
const MetricsDataProvider = require('./MetricsDataProvider');
const logger = require('../../utils/logger');

/**
 * Real-time Metrics Service
 * Handles WebSocket connections and real-time data streaming for dashboards
 */
class RealTimeMetricsService {
  constructor() {
    this.io = null;
    this.connectedClients = new Map();
    this.subscriptions = new Map();
    this.metricsCache = new Map();
    this.updateIntervals = new Map();
    this.isInitialized = false;
  }

  /**
   * Initialize real-time metrics service
   */
  async initialize(server) {
    try {
      // Initialize Socket.IO
      this.io = new Server(server, {
        cors: {
          origin: process.env.FRONTEND_URL || "http://localhost:3000",
          methods: ["GET", "POST"],
          credentials: true
        },
        transports: ['websocket', 'polling']
      });

      // Setup Socket.IO event handlers
      this.setupSocketHandlers();
      
      // Setup real-time data streams
      this.setupDataStreams();
      
      // Start background metric updates
      this.startMetricUpdates();

      this.isInitialized = true;
      logger.info('Real-time Metrics Service initialized successfully');
      
      return true;
    } catch (error) {
      logger.error('Failed to initialize Real-time Metrics Service:', error);
      return false;
    }
  }

  /**
   * Setup Socket.IO event handlers
   */
  setupSocketHandlers() {
    this.io.use(async (socket, next) => {
      try {
        // Authenticate socket connection
        const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.replace('Bearer ', '');
        
        if (!token) {
          return next(new Error('Authentication token required'));
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        socket.userId = decoded._id;
        socket.userRole = decoded.role;
        
        next();
      } catch (error) {
        logger.error('Socket authentication failed:', error);
        next(new Error('Authentication failed'));
      }
    });

    this.io.on('connection', (socket) => {
      this.handleClientConnection(socket);
    });
  }

  /**
   * Handle new client connection
   */
  handleClientConnection(socket) {
    const clientId = socket.id;
    const userId = socket.userId;
    
    logger.info(`Client connected: ${clientId} (User: ${userId})`);
    
    // Store client information
    this.connectedClients.set(clientId, {
      socket,
      userId,
      userRole: socket.userRole,
      connectedAt: new Date(),
      subscriptions: new Set()
    });

    // Setup client event handlers
    this.setupClientEventHandlers(socket);

    // Send initial connection data
    socket.emit('connected', {
      clientId,
      serverTime: new Date(),
      availableMetrics: this.getAvailableMetrics()
    });
  }

  /**
   * Setup event handlers for individual client
   */
  setupClientEventHandlers(socket) {
    const clientId = socket.id;

    // Subscribe to project metrics
    socket.on('subscribe:project', async (data) => {
      await this.handleProjectSubscription(clientId, data);
    });

    // Subscribe to sprint metrics
    socket.on('subscribe:sprint', async (data) => {
      await this.handleSprintSubscription(clientId, data);
    });

    // Subscribe to team metrics
    socket.on('subscribe:team', async (data) => {
      await this.handleTeamSubscription(clientId, data);
    });

    // Subscribe to dashboard overview
    socket.on('subscribe:dashboard', async (data) => {
      await this.handleDashboardSubscription(clientId, data);
    });

    // Unsubscribe from metrics
    socket.on('unsubscribe', (data) => {
      this.handleUnsubscribe(clientId, data);
    });

    // Request current data
    socket.on('request:current-data', async (data) => {
      await this.handleCurrentDataRequest(clientId, data);
    });

    // Handle disconnection
    socket.on('disconnect', () => {
      this.handleClientDisconnection(clientId);
    });

    // Handle errors
    socket.on('error', (error) => {
      logger.error(`Socket error for client ${clientId}:`, error);
    });
  }

  /**
   * Handle project metrics subscription
   */
  async handleProjectSubscription(clientId, data) {
    try {
      const { projectId, metrics = ['burndown', 'velocity', 'tasks'] } = data;
      const client = this.connectedClients.get(clientId);
      
      if (!client) return;

      // Verify user has access to project
      const hasAccess = await this.verifyProjectAccess(client.userId, projectId);
      if (!hasAccess) {
        client.socket.emit('error', { message: 'Access denied to project' });
        return;
      }

      // Add to subscriptions
      const subscriptionKey = `project:${projectId}`;
      this.addSubscription(clientId, subscriptionKey, { projectId, metrics });

      // Send current project data
      const currentData = await this.getProjectMetrics(projectId, metrics);
      client.socket.emit('project:data', {
        projectId,
        data: currentData,
        timestamp: new Date()
      });

      logger.info(`Client ${clientId} subscribed to project ${projectId} metrics`);
    } catch (error) {
      logger.error(`Failed to handle project subscription for client ${clientId}:`, error);
      const client = this.connectedClients.get(clientId);
      if (client) {
        client.socket.emit('error', { message: 'Failed to subscribe to project metrics' });
      }
    }
  }

  /**
   * Handle sprint metrics subscription
   */
  async handleSprintSubscription(clientId, data) {
    try {
      const { sprintId, projectId, metrics = ['burndown', 'progress', 'velocity'] } = data;
      const client = this.connectedClients.get(clientId);
      
      if (!client) return;

      // Verify access
      const hasAccess = await this.verifyProjectAccess(client.userId, projectId);
      if (!hasAccess) {
        client.socket.emit('error', { message: 'Access denied to project' });
        return;
      }

      // Add to subscriptions
      const subscriptionKey = `sprint:${sprintId}`;
      this.addSubscription(clientId, subscriptionKey, { sprintId, projectId, metrics });

      // Send current sprint data
      const currentData = await this.getSprintMetrics(sprintId, metrics);
      client.socket.emit('sprint:data', {
        sprintId,
        data: currentData,
        timestamp: new Date()
      });

      logger.info(`Client ${clientId} subscribed to sprint ${sprintId} metrics`);
    } catch (error) {
      logger.error(`Failed to handle sprint subscription for client ${clientId}:`, error);
      const client = this.connectedClients.get(clientId);
      if (client) {
        client.socket.emit('error', { message: 'Failed to subscribe to sprint metrics' });
      }
    }
  }

  /**
   * Handle team metrics subscription
   */
  async handleTeamSubscription(clientId, data) {
    try {
      const { projectId, metrics = ['performance', 'utilization', 'productivity'] } = data;
      const client = this.connectedClients.get(clientId);
      
      if (!client) return;

      // Verify access
      const hasAccess = await this.verifyProjectAccess(client.userId, projectId);
      if (!hasAccess) {
        client.socket.emit('error', { message: 'Access denied to project' });
        return;
      }

      // Add to subscriptions
      const subscriptionKey = `team:${projectId}`;
      this.addSubscription(clientId, subscriptionKey, { projectId, metrics });

      // Send current team data
      const currentData = await this.getTeamMetrics(projectId, metrics);
      client.socket.emit('team:data', {
        projectId,
        data: currentData,
        timestamp: new Date()
      });

      logger.info(`Client ${clientId} subscribed to team metrics for project ${projectId}`);
    } catch (error) {
      logger.error(`Failed to handle team subscription for client ${clientId}:`, error);
      const client = this.connectedClients.get(clientId);
      if (client) {
        client.socket.emit('error', { message: 'Failed to subscribe to team metrics' });
      }
    }
  }

  /**
   * Handle dashboard overview subscription
   */
  async handleDashboardSubscription(clientId, data) {
    try {
      const { projectIds = [], metrics = ['overview', 'alerts', 'summary'] } = data;
      const client = this.connectedClients.get(clientId);
      
      if (!client) return;

      // Verify access to all requested projects
      const accessibleProjects = [];
      for (const projectId of projectIds) {
        const hasAccess = await this.verifyProjectAccess(client.userId, projectId);
        if (hasAccess) {
          accessibleProjects.push(projectId);
        }
      }

      // Add to subscriptions
      const subscriptionKey = `dashboard:${client.userId}`;
      this.addSubscription(clientId, subscriptionKey, { projectIds: accessibleProjects, metrics });

      // Send current dashboard data
      const currentData = await this.getDashboardMetrics(accessibleProjects, metrics);
      client.socket.emit('dashboard:data', {
        data: currentData,
        timestamp: new Date()
      });

      logger.info(`Client ${clientId} subscribed to dashboard metrics`);
    } catch (error) {
      logger.error(`Failed to handle dashboard subscription for client ${clientId}:`, error);
      const client = this.connectedClients.get(clientId);
      if (client) {
        client.socket.emit('error', { message: 'Failed to subscribe to dashboard metrics' });
      }
    }
  }

  /**
   * Handle unsubscribe request
   */
  handleUnsubscribe(clientId, data) {
    const { subscriptionKey } = data;
    const client = this.connectedClients.get(clientId);
    
    if (!client) return;

    client.subscriptions.delete(subscriptionKey);
    
    // Remove from global subscriptions if no other clients are subscribed
    const subscription = this.subscriptions.get(subscriptionKey);
    if (subscription) {
      subscription.clients.delete(clientId);
      if (subscription.clients.size === 0) {
        this.subscriptions.delete(subscriptionKey);
      }
    }

    logger.info(`Client ${clientId} unsubscribed from ${subscriptionKey}`);
  }

  /**
   * Handle current data request
   */
  async handleCurrentDataRequest(clientId, data) {
    try {
      const { type, ...params } = data;
      const client = this.connectedClients.get(clientId);
      
      if (!client) return;

      let responseData = {};
      
      switch (type) {
        case 'project':
          responseData = await this.getProjectMetrics(params.projectId, params.metrics);
          break;
        case 'sprint':
          responseData = await this.getSprintMetrics(params.sprintId, params.metrics);
          break;
        case 'team':
          responseData = await this.getTeamMetrics(params.projectId, params.metrics);
          break;
        case 'dashboard':
          responseData = await this.getDashboardMetrics(params.projectIds, params.metrics);
          break;
        default:
          throw new Error(`Unknown data type: ${type}`);
      }

      client.socket.emit('current-data', {
        type,
        data: responseData,
        timestamp: new Date()
      });
    } catch (error) {
      logger.error(`Failed to handle current data request for client ${clientId}:`, error);
      const client = this.connectedClients.get(clientId);
      if (client) {
        client.socket.emit('error', { message: 'Failed to fetch current data' });
      }
    }
  }

  /**
   * Handle client disconnection
   */
  handleClientDisconnection(clientId) {
    const client = this.connectedClients.get(clientId);
    if (!client) return;

    // Remove all subscriptions for this client
    for (const subscriptionKey of client.subscriptions) {
      const subscription = this.subscriptions.get(subscriptionKey);
      if (subscription) {
        subscription.clients.delete(clientId);
        if (subscription.clients.size === 0) {
          this.subscriptions.delete(subscriptionKey);
        }
      }
    }

    // Remove client
    this.connectedClients.delete(clientId);
    
    logger.info(`Client disconnected: ${clientId} (User: ${client.userId})`);
  }

  /**
   * Add subscription for client
   */
  addSubscription(clientId, subscriptionKey, config) {
    const client = this.connectedClients.get(clientId);
    if (!client) return;

    // Add to client's subscriptions
    client.subscriptions.add(subscriptionKey);

    // Add to global subscriptions
    if (!this.subscriptions.has(subscriptionKey)) {
      this.subscriptions.set(subscriptionKey, {
        config,
        clients: new Set(),
        lastUpdate: null
      });
    }

    this.subscriptions.get(subscriptionKey).clients.add(clientId);
  }

  /**
   * Setup real-time data streams
   */
  setupDataStreams() {
    // Listen for analytics updates from queue
    const analyticsQueue = QueueManager.getQueue('analytics-processing');
    if (analyticsQueue) {
      analyticsQueue.on('completed', (job) => {
        this.handleAnalyticsUpdate(job);
      });
    }

    // Listen for data sync updates
    const dataSyncQueue = QueueManager.getQueue('data-sync');
    if (dataSyncQueue) {
      dataSyncQueue.on('completed', (job) => {
        this.handleDataSyncUpdate(job);
      });
    }
  }

  /**
   * Handle analytics update from queue
   */
  handleAnalyticsUpdate(job) {
    try {
      const { data } = job;
      
      // Determine which subscriptions need updates
      if (data.projectId) {
        this.broadcastProjectUpdate(data.projectId);
      }
      
      if (data.sprintId) {
        this.broadcastSprintUpdate(data.sprintId);
      }
    } catch (error) {
      logger.error('Failed to handle analytics update:', error);
    }
  }

  /**
   * Handle data sync update from queue
   */
  handleDataSyncUpdate(job) {
    try {
      const { data } = job;
      
      // Trigger real-time updates based on sync type
      switch (data.syncType) {
        case 'sync-task':
          this.handleTaskUpdate(data.entityId);
          break;
        case 'sync-sprint':
          this.handleSprintUpdate(data.entityId);
          break;
        case 'sync-project':
          this.handleProjectUpdate(data.entityId);
          break;
      }
    } catch (error) {
      logger.error('Failed to handle data sync update:', error);
    }
  }

  /**
   * Start periodic metric updates
   */
  startMetricUpdates() {
    // Update project metrics every 30 seconds
    this.updateIntervals.set('project', setInterval(async () => {
      await this.updateProjectMetrics();
    }, 30000));

    // Update sprint metrics every 15 seconds (more frequent for active sprints)
    this.updateIntervals.set('sprint', setInterval(async () => {
      await this.updateSprintMetrics();
    }, 15000));

    // Update team metrics every 60 seconds
    this.updateIntervals.set('team', setInterval(async () => {
      await this.updateTeamMetrics();
    }, 60000));

    // Update dashboard metrics every 45 seconds
    this.updateIntervals.set('dashboard', setInterval(async () => {
      await this.updateDashboardMetrics();
    }, 45000));

    logger.info('Started periodic metric updates');
  }

  /**
   * Update project metrics for all subscribed clients
   */
  async updateProjectMetrics() {
    for (const [subscriptionKey, subscription] of this.subscriptions) {
      if (subscriptionKey.startsWith('project:')) {
        try {
          const { projectId, metrics } = subscription.config;
          const data = await this.getProjectMetrics(projectId, metrics);
          
          this.broadcastToSubscribers(subscriptionKey, 'project:update', {
            projectId,
            data,
            timestamp: new Date()
          });
        } catch (error) {
          logger.error(`Failed to update project metrics for ${subscriptionKey}:`, error);
        }
      }
    }
  }

  /**
   * Update sprint metrics for all subscribed clients
   */
  async updateSprintMetrics() {
    for (const [subscriptionKey, subscription] of this.subscriptions) {
      if (subscriptionKey.startsWith('sprint:')) {
        try {
          const { sprintId, metrics } = subscription.config;
          const data = await this.getSprintMetrics(sprintId, metrics);
          
          this.broadcastToSubscribers(subscriptionKey, 'sprint:update', {
            sprintId,
            data,
            timestamp: new Date()
          });
        } catch (error) {
          logger.error(`Failed to update sprint metrics for ${subscriptionKey}:`, error);
        }
      }
    }
  }

  /**
   * Update team metrics for all subscribed clients
   */
  async updateTeamMetrics() {
    for (const [subscriptionKey, subscription] of this.subscriptions) {
      if (subscriptionKey.startsWith('team:')) {
        try {
          const { projectId, metrics } = subscription.config;
          const data = await this.getTeamMetrics(projectId, metrics);
          
          this.broadcastToSubscribers(subscriptionKey, 'team:update', {
            projectId,
            data,
            timestamp: new Date()
          });
        } catch (error) {
          logger.error(`Failed to update team metrics for ${subscriptionKey}:`, error);
        }
      }
    }
  }

  /**
   * Update dashboard metrics for all subscribed clients
   */
  async updateDashboardMetrics() {
    for (const [subscriptionKey, subscription] of this.subscriptions) {
      if (subscriptionKey.startsWith('dashboard:')) {
        try {
          const { projectIds, metrics } = subscription.config;
          const data = await this.getDashboardMetrics(projectIds, metrics);
          
          this.broadcastToSubscribers(subscriptionKey, 'dashboard:update', {
            data,
            timestamp: new Date()
          });
        } catch (error) {
          logger.error(`Failed to update dashboard metrics for ${subscriptionKey}:`, error);
        }
      }
    }
  }

  /**
   * Broadcast update to all subscribers of a subscription key
   */
  broadcastToSubscribers(subscriptionKey, event, data) {
    const subscription = this.subscriptions.get(subscriptionKey);
    if (!subscription) return;

    for (const clientId of subscription.clients) {
      const client = this.connectedClients.get(clientId);
      if (client && client.socket.connected) {
        client.socket.emit(event, data);
      }
    }
  }

  /**
   * Broadcast project update to relevant subscribers
   */
  async broadcastProjectUpdate(projectId) {
    const subscriptionKey = `project:${projectId}`;
    const subscription = this.subscriptions.get(subscriptionKey);
    
    if (subscription) {
      const data = await this.getProjectMetrics(projectId, subscription.config.metrics);
      this.broadcastToSubscribers(subscriptionKey, 'project:update', {
        projectId,
        data,
        timestamp: new Date()
      });
    }
  }

  /**
   * Broadcast sprint update to relevant subscribers
   */
  async broadcastSprintUpdate(sprintId) {
    const subscriptionKey = `sprint:${sprintId}`;
    const subscription = this.subscriptions.get(subscriptionKey);
    
    if (subscription) {
      const data = await this.getSprintMetrics(sprintId, subscription.config.metrics);
      this.broadcastToSubscribers(subscriptionKey, 'sprint:update', {
        sprintId,
        data,
        timestamp: new Date()
      });
    }
  }

  /**
   * Handle task update event
   */
  async handleTaskUpdate(taskId) {
    try {
      const Task = require('../../models/task');
      const task = await Task.findById(taskId);
      
      if (task) {
        // Update project metrics
        if (task.projectId) {
          await this.broadcastProjectUpdate(task.projectId);
        }
        
        // Update sprint metrics
        if (task.sprintId) {
          await this.broadcastSprintUpdate(task.sprintId);
        }
      }
    } catch (error) {
      logger.error(`Failed to handle task update for ${taskId}:`, error);
    }
  }

  /**
   * Handle sprint update event
   */
  async handleSprintUpdate(sprintId) {
    try {
      await this.broadcastSprintUpdate(sprintId);
      
      // Also update project metrics
      const Sprint = require('../../models/sprint');
      const sprint = await Sprint.findById(sprintId);
      if (sprint && sprint.projectId) {
        await this.broadcastProjectUpdate(sprint.projectId);
      }
    } catch (error) {
      logger.error(`Failed to handle sprint update for ${sprintId}:`, error);
    }
  }

  /**
   * Handle project update event
   */
  async handleProjectUpdate(projectId) {
    try {
      await this.broadcastProjectUpdate(projectId);
    } catch (error) {
      logger.error(`Failed to handle project update for ${projectId}:`, error);
    }
  }

  // ==================== DATA FETCHING METHODS ====================

  /**
   * Get project metrics
   */
  async getProjectMetrics(projectId, metrics) {
    return await MetricsDataProvider.getProjectMetrics(projectId, metrics);
  }

  /**
   * Get sprint metrics
   */
  async getSprintMetrics(sprintId, metrics) {
    return await MetricsDataProvider.getSprintMetrics(sprintId, metrics);
  }

  /**
   * Get team metrics
   */
  async getTeamMetrics(projectId, metrics) {
    return await MetricsDataProvider.getTeamMetrics(projectId, metrics);
  }

  /**
   * Get dashboard metrics
   */
  async getDashboardMetrics(projectIds, metrics) {
    return await MetricsDataProvider.getDashboardMetrics(projectIds, metrics);
  }

  // Placeholder methods for specific metric calculations have been moved to MetricsDataProvider
  // Methods removed: getProjectBurndown, getProjectVelocity, getProjectTasks, getProjectSprints,
  // getSprintBurndown, getSprintProgress, getSprintVelocity, getSprintTasks,
  // getTeamPerformance, getTeamUtilization, getTeamProductivity,
  // getDashboardOverview, getDashboardAlerts, getDashboardSummary

  /**
   * Verify user has access to project
   */
  async verifyProjectAccess(userId, projectId) {
    try {
      const Project = require('../../models/project');
      const project = await Project.findOne({
        _id: projectId,
        'members.user': userId
      });
      return !!project;
    } catch (error) {
      logger.error(`Failed to verify project access for user ${userId}:`, error);
      return false;
    }
  }

  /**
   * Get available metrics
   */
  getAvailableMetrics() {
    return {
      project: ['burndown', 'velocity', 'tasks', 'sprints'],
      sprint: ['burndown', 'progress', 'velocity', 'tasks'],
      team: ['performance', 'utilization', 'productivity'],
      dashboard: ['overview', 'alerts', 'summary']
    };
  }

  /**
   * Get connected clients count
   */
  getConnectedClientsCount() {
    return this.connectedClients.size;
  }

  /**
   * Get active subscriptions count
   */
  getActiveSubscriptionsCount() {
    return this.subscriptions.size;
  }

  /**
   * Health check
   */
  async healthCheck() {
    return {
      status: this.isInitialized ? 'healthy' : 'not_initialized',
      connectedClients: this.connectedClients.size,
      activeSubscriptions: this.subscriptions.size,
      updateIntervals: this.updateIntervals.size
    };
  }

  /**
   * Shutdown real-time service
   */
  async shutdown() {
    logger.info('Shutting down Real-time Metrics Service...');

    // Clear all intervals
    for (const [name, interval] of this.updateIntervals) {
      clearInterval(interval);
    }
    this.updateIntervals.clear();

    // Disconnect all clients
    for (const [clientId, client] of this.connectedClients) {
      client.socket.disconnect(true);
    }
    this.connectedClients.clear();

    // Clear subscriptions
    this.subscriptions.clear();

    // Close Socket.IO server
    if (this.io) {
      this.io.close();
    }

    this.isInitialized = false;
    logger.info('Real-time Metrics Service shutdown complete');
  }
}

module.exports = new RealTimeMetricsService();