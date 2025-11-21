const express = require('express');
const router = express.Router();
const WebhookManager = require('../services/webhooks/WebhookManager');
const logger = require('../utils/logger');

/**
 * Webhook Routes
 * Handles incoming webhooks from various platforms
 */

// ==================== WEBHOOK ENDPOINTS ====================

/**
 * @route   POST /api/webhooks/gitlab
 * @desc    Handle GitLab webhooks
 * @access  Public (with validation)
 */
router.post('/gitlab', async (req, res) => {
  try {
    const result = await WebhookManager.processIncomingWebhook(
      'gitlab',
      req.headers,
      req.body,
      req.query
    );

    res.status(200).json({
      success: true,
      ...result
    });
  } catch (error) {
    logger.error('GitLab webhook processing failed:', error);
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   POST /api/webhooks/github
 * @desc    Handle GitHub webhooks
 * @access  Public (with validation)
 */
router.post('/github', async (req, res) => {
  try {
    const result = await WebhookManager.processIncomingWebhook(
      'github',
      req.headers,
      req.body,
      req.query
    );

    res.status(200).json({
      success: true,
      ...result
    });
  } catch (error) {
    logger.error('GitHub webhook processing failed:', error);
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   POST /api/webhooks/jira
 * @desc    Handle Jira webhooks
 * @access  Public (with validation)
 */
router.post('/jira', async (req, res) => {
  try {
    const result = await WebhookManager.processIncomingWebhook(
      'jira',
      req.headers,
      req.body,
      req.query
    );

    res.status(200).json({
      success: true,
      ...result
    });
  } catch (error) {
    logger.error('Jira webhook processing failed:', error);
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   POST /api/webhooks/trello
 * @desc    Handle Trello webhooks
 * @access  Public (with validation)
 */
router.post('/trello', async (req, res) => {
  try {
    const result = await WebhookManager.processIncomingWebhook(
      'trello',
      req.headers,
      req.body,
      req.query
    );

    res.status(200).json({
      success: true,
      ...result
    });
  } catch (error) {
    logger.error('Trello webhook processing failed:', error);
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   POST /api/webhooks/asana
 * @desc    Handle Asana webhooks
 * @access  Public (with validation)
 */
router.post('/asana', async (req, res) => {
  try {
    const result = await WebhookManager.processIncomingWebhook(
      'asana',
      req.headers,
      req.body,
      req.query
    );

    res.status(200).json({
      success: true,
      ...result
    });
  } catch (error) {
    logger.error('Asana webhook processing failed:', error);
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   POST /api/webhooks/slack
 * @desc    Handle Slack webhooks
 * @access  Public (with validation)
 */
router.post('/slack', async (req, res) => {
  try {
    const result = await WebhookManager.processIncomingWebhook(
      'slack',
      req.headers,
      req.body,
      req.query
    );

    res.status(200).json({
      success: true,
      ...result
    });
  } catch (error) {
    logger.error('Slack webhook processing failed:', error);
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
});

// ==================== WEBHOOK MANAGEMENT ENDPOINTS ====================

/**
 * @route   GET /api/webhooks/stats
 * @desc    Get webhook statistics and configuration
 * @access  Private (Admin only)
 */
router.get('/stats', async (req, res) => {
  try {
    const stats = await WebhookManager.getWebhookStats();
    
    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    logger.error('Failed to get webhook stats:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve webhook statistics'
    });
  }
});

/**
 * @route   GET /api/webhooks/health
 * @desc    Webhook manager health check
 * @access  Private (Admin only)
 */
router.get('/health', async (req, res) => {
  try {
    const health = await WebhookManager.healthCheck();
    
    res.json({
      success: true,
      data: health
    });
  } catch (error) {
    logger.error('Webhook health check failed:', error);
    res.status(500).json({
      success: false,
      message: 'Health check failed'
    });
  }
});

/**
 * @route   GET /api/webhooks/supported
 * @desc    Get list of supported webhook platforms and events
 * @access  Public
 */
router.get('/supported', async (req, res) => {
  try {
    const stats = await WebhookManager.getWebhookStats();
    
    const supported = Object.entries(stats).map(([platform, config]) => ({
      platform,
      events: config.supportedEvents,
      endpoint: `/api/webhooks/${platform}`,
      rateLimit: config.rateLimit
    }));
    
    res.json({
      success: true,
      data: {
        platforms: supported,
        totalPlatforms: supported.length,
        totalEvents: supported.reduce((sum, p) => sum + p.events.length, 0)
      }
    });
  } catch (error) {
    logger.error('Failed to get supported webhooks:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve supported webhooks'
    });
  }
});

// ==================== WEBHOOK TESTING ENDPOINTS ====================

/**
 * @route   POST /api/webhooks/test/:platform
 * @desc    Test webhook processing for a specific platform
 * @access  Private (Admin only)
 */
router.post('/test/:platform', async (req, res) => {
  try {
    const { platform } = req.params;
    const { eventType, testData } = req.body;
    
    // Create test headers
    const testHeaders = {
      'content-type': 'application/json',
      'user-agent': `${platform}-webhook-test`,
      ...req.body.headers
    };
    
    const result = await WebhookManager.processIncomingWebhook(
      platform,
      testHeaders,
      testData || {},
      req.query
    );
    
    res.json({
      success: true,
      message: `Test webhook for ${platform} processed successfully`,
      data: result
    });
  } catch (error) {
    logger.error(`Test webhook failed for ${req.params.platform}:`, error);
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
});

// ==================== ERROR HANDLING ====================

/**
 * Global error handler for webhook routes
 */
router.use((error, req, res, next) => {
  logger.error('Webhook route error:', error);
  
  res.status(500).json({
    success: false,
    message: 'Internal webhook processing error',
    ...(process.env.NODE_ENV === 'development' && { stack: error.stack })
  });
});

module.exports = router;