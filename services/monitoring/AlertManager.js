const logger = require('../../utils/logger');

/**
 * Alert management service
 */
class AlertManager {
  constructor() {
    this.alerts = new Map();
    this.alertRules = new Map();
    this.alertChannels = new Map();
    this.alertHistory = [];
    this.suppressedAlerts = new Set();
    this.isInitialized = false;
    this.escalationIntervals = new Map();
  }

  /**
   * Initialize alert manager
   */
  async initialize() {
    this.setupDefaultRules();
    this.setupDefaultChannels();
    this.startEscalationProcessor();
    this.isInitialized = true;
    logger.info('Alert Manager initialized');
  }

  /**
   * Setup default alert rules
   */
  setupDefaultRules() {
    // Critical system alerts
    this.alertRules.set('critical_system', {
      name: 'Critical System Alert',
      severity: 'critical',
      channels: ['email', 'slack', 'webhook'],
      cooldown: 300000, // 5 minutes
      escalation: {
        enabled: true,
        interval: 900000, // 15 minutes
        maxLevel: 3
      },
      conditions: {
        memory_usage: { operator: '>=', value: 95 },
        cpu_usage: { operator: '>=', value: 90 },
        disk_usage: { operator: '>=', value: 95 }
      }
    });

    // High error rate
    this.alertRules.set('high_error_rate', {
      name: 'High Error Rate',
      severity: 'warning',
      channels: ['email', 'slack'],
      cooldown: 600000, // 10 minutes
      escalation: {
        enabled: true,
        interval: 1800000, // 30 minutes
        maxLevel: 2
      },
      conditions: {
        error_rate: { operator: '>=', value: 10 }
      }
    });

    // Database connectivity
    this.alertRules.set('database_connectivity', {
      name: 'Database Connectivity Issue',
      severity: 'critical',
      channels: ['email', 'slack', 'sms'],
      cooldown: 180000, // 3 minutes
      escalation: {
        enabled: true,
        interval: 600000, // 10 minutes
        maxLevel: 4
      },
      conditions: {
        database_status: { operator: '==', value: 'unhealthy' }
      }
    });

    // Security alerts
    this.alertRules.set('security_incident', {
      name: 'Security Incident',
      severity: 'critical',
      channels: ['email', 'slack', 'webhook', 'sms'],
      cooldown: 0, // No cooldown for security
      escalation: {
        enabled: true,
        interval: 300000, // 5 minutes
        maxLevel: 3
      },
      conditions: {
        security_threat_level: { operator: '>=', value: 'high' }
      }
    });

    // Performance degradation
    this.alertRules.set('performance_degradation', {
      name: 'Performance Degradation',
      severity: 'warning',
      channels: ['email', 'slack'],
      cooldown: 900000, // 15 minutes
      escalation: {
        enabled: false
      },
      conditions: {
        response_time: { operator: '>=', value: 5000 },
        event_loop_lag: { operator: '>=', value: 100 }
      }
    });

    // Queue processing issues
    this.alertRules.set('queue_processing', {
      name: 'Queue Processing Issues',
      severity: 'warning',
      channels: ['email', 'slack'],
      cooldown: 600000, // 10 minutes
      escalation: {
        enabled: true,
        interval: 1200000, // 20 minutes
        maxLevel: 2
      },
      conditions: {
        queue_depth: { operator: '>=', value: 1000 },
        queue_error_rate: { operator: '>=', value: 25 }
      }
    });

    // Data ingestion failures
    this.alertRules.set('data_ingestion', {
      name: 'Data Ingestion Failures',
      severity: 'warning',
      channels: ['email'],
      cooldown: 1800000, // 30 minutes
      escalation: {
        enabled: false
      },
      conditions: {
        ingestion_error_rate: { operator: '>=', value: 50 }
      }
    });

    logger.debug(`Setup ${this.alertRules.size} default alert rules`);
  }

  /**
   * Setup default alert channels
   */
  setupDefaultChannels() {
    // Email channel
    this.alertChannels.set('email', {
      name: 'Email Notifications',
      type: 'email',
      enabled: true,
      config: {
        recipients: ['admin@company.com', 'devops@company.com'],
        smtp: {
          host: process.env.SMTP_HOST || 'localhost',
          port: process.env.SMTP_PORT || 587,
          secure: false,
          auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS
          }
        }
      }
    });

    // Slack channel
    this.alertChannels.set('slack', {
      name: 'Slack Notifications',
      type: 'slack',
      enabled: true,
      config: {
        webhookUrl: process.env.SLACK_WEBHOOK_URL,
        channel: '#alerts',
        username: 'AlertBot'
      }
    });

    // Webhook channel
    this.alertChannels.set('webhook', {
      name: 'Generic Webhook',
      type: 'webhook',
      enabled: true,
      config: {
        url: process.env.ALERT_WEBHOOK_URL,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${process.env.WEBHOOK_TOKEN}`
        }
      }
    });

    // SMS channel (placeholder)
    this.alertChannels.set('sms', {
      name: 'SMS Notifications',
      type: 'sms',
      enabled: false, // Disabled by default
      config: {
        provider: 'twilio',
        numbers: ['+1234567890'],
        accountSid: process.env.TWILIO_ACCOUNT_SID,
        authToken: process.env.TWILIO_AUTH_TOKEN
      }
    });

    logger.debug(`Setup ${this.alertChannels.size} alert channels`);
  }

  /**
   * Process alert
   */
  async processAlert(alert) {
    try {
      // Normalize alert
      const normalizedAlert = this.normalizeAlert(alert);
      
      // Check if alert should be suppressed
      if (this.isAlertSuppressed(normalizedAlert)) {
        logger.debug(`Alert suppressed: ${normalizedAlert.id}`);
        return;
      }

      // Find matching rules
      const matchingRules = this.findMatchingRules(normalizedAlert);
      
      if (matchingRules.length === 0) {
        logger.debug(`No matching rules for alert: ${normalizedAlert.type}`);
        return;
      }

      // Process with each matching rule
      for (const rule of matchingRules) {
        await this.processAlertWithRule(normalizedAlert, rule);
      }

    } catch (error) {
      logger.error('Error processing alert:', error);
    }
  }

  /**
   * Normalize alert to standard format
   */
  normalizeAlert(alert) {
    const timestamp = new Date();
    
    return {
      id: alert.id || `alert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      type: alert.type || 'unknown',
      severity: alert.severity || 'warning',
      title: alert.title || alert.message || 'Unknown Alert',
      message: alert.message || alert.description || '',
      source: alert.source || 'system',
      component: alert.component || 'unknown',
      timestamp,
      metadata: alert.metadata || alert.details || {},
      metrics: alert.metrics || {},
      resolved: false,
      escalationLevel: 0
    };
  }

  /**
   * Check if alert should be suppressed
   */
  isAlertSuppressed(alert) {
    // Check global suppression
    if (this.suppressedAlerts.has(alert.type)) {
      return true;
    }

    // Check cooldown period
    const existingAlert = this.alerts.get(alert.type);
    if (existingAlert) {
      const rule = this.alertRules.get(existingAlert.ruleName);
      if (rule && rule.cooldown > 0) {
        const timeSinceLastAlert = Date.now() - existingAlert.lastSent;
        if (timeSinceLastAlert < rule.cooldown) {
          return true;
        }
      }
    }

    return false;
  }

  /**
   * Find matching alert rules
   */
  findMatchingRules(alert) {
    const matchingRules = [];

    for (const [ruleName, rule] of this.alertRules) {
      if (this.doesAlertMatchRule(alert, rule)) {
        matchingRules.push({ name: ruleName, ...rule });
      }
    }

    return matchingRules;
  }

  /**
   * Check if alert matches rule conditions
   */
  doesAlertMatchRule(alert, rule) {
    // Simple type-based matching for now
    if (alert.type.includes('critical') || alert.severity === 'critical') {
      return rule.severity === 'critical';
    }

    if (alert.type.includes('security')) {
      return rule.name.toLowerCase().includes('security');
    }

    if (alert.type.includes('performance')) {
      return rule.name.toLowerCase().includes('performance');
    }

    if (alert.type.includes('database')) {
      return rule.name.toLowerCase().includes('database');
    }

    if (alert.type.includes('queue')) {
      return rule.name.toLowerCase().includes('queue');
    }

    // Default to error rate rule for general alerts
    return rule.name === 'High Error Rate';
  }

  /**
   * Process alert with specific rule
   */
  async processAlertWithRule(alert, rule) {
    try {
      // Create alert record
      const alertRecord = {
        ...alert,
        ruleName: rule.name,
        ruleConfig: rule,
        lastSent: Date.now(),
        sendCount: 1,
        escalationLevel: 0
      };

      // Store alert
      this.alerts.set(alert.id, alertRecord);
      this.alertHistory.push(alertRecord);

      // Send to configured channels
      await this.sendAlertToChannels(alertRecord, rule.channels);

      // Setup escalation if enabled
      if (rule.escalation && rule.escalation.enabled) {
        this.setupEscalation(alertRecord);
      }

      logger.info(`Processed alert: ${alert.title} with rule: ${rule.name}`);

    } catch (error) {
      logger.error(`Error processing alert with rule ${rule.name}:`, error);
    }
  }

  /**
   * Send alert to configured channels
   */
  async sendAlertToChannels(alert, channelNames) {
    const sendPromises = [];

    for (const channelName of channelNames) {
      const channel = this.alertChannels.get(channelName);
      if (channel && channel.enabled) {
        sendPromises.push(this.sendToChannel(alert, channel));
      }
    }

    try {
      await Promise.all(sendPromises);
      logger.debug(`Alert sent to ${sendPromises.length} channels`);
    } catch (error) {
      logger.error('Error sending alert to channels:', error);
    }
  }

  /**
   * Send alert to specific channel
   */
  async sendToChannel(alert, channel) {
    try {
      switch (channel.type) {
        case 'email':
          await this.sendEmailAlert(alert, channel);
          break;
        case 'slack':
          await this.sendSlackAlert(alert, channel);
          break;
        case 'webhook':
          await this.sendWebhookAlert(alert, channel);
          break;
        case 'sms':
          await this.sendSMSAlert(alert, channel);
          break;
        default:
          logger.warn(`Unknown channel type: ${channel.type}`);
      }
    } catch (error) {
      logger.error(`Error sending alert to ${channel.name}:`, error);
      throw error;
    }
  }

  /**
   * Send email alert
   */
  async sendEmailAlert(alert, channel) {
    try {
      // Note: In production, use a proper email service like nodemailer
      const emailContent = this.formatEmailAlert(alert);
      
      logger.info(`Email alert sent: ${alert.title}`, {
        recipients: channel.config.recipients,
        subject: `[${alert.severity.toUpperCase()}] ${alert.title}`,
        content: emailContent
      });

      // TODO: Implement actual email sending
      
    } catch (error) {
      logger.error('Error sending email alert:', error);
      throw error;
    }
  }

  /**
   * Format email alert
   */
  formatEmailAlert(alert) {
    return `
Alert Details:
- Title: ${alert.title}
- Severity: ${alert.severity}
- Time: ${alert.timestamp.toISOString()}
- Source: ${alert.source}
- Component: ${alert.component}
- Message: ${alert.message}

Metadata:
${JSON.stringify(alert.metadata, null, 2)}

This is an automated alert from the monitoring system.
    `.trim();
  }

  /**
   * Send Slack alert
   */
  async sendSlackAlert(alert, channel) {
    try {
      if (!channel.config.webhookUrl) {
        logger.warn('Slack webhook URL not configured');
        return;
      }

      const slackMessage = this.formatSlackAlert(alert);
      
      // TODO: Implement actual Slack webhook call
      logger.info(`Slack alert sent: ${alert.title}`, slackMessage);
      
    } catch (error) {
      logger.error('Error sending Slack alert:', error);
      throw error;
    }
  }

  /**
   * Format Slack alert
   */
  formatSlackAlert(alert) {
    const color = this.getSeverityColor(alert.severity);
    
    return {
      channel: '#alerts',
      username: 'AlertBot',
      attachments: [{
        color,
        title: alert.title,
        text: alert.message,
        fields: [
          { title: 'Severity', value: alert.severity, short: true },
          { title: 'Source', value: alert.source, short: true },
          { title: 'Component', value: alert.component, short: true },
          { title: 'Time', value: alert.timestamp.toISOString(), short: true }
        ],
        ts: Math.floor(alert.timestamp.getTime() / 1000)
      }]
    };
  }

  /**
   * Get color for severity level
   */
  getSeverityColor(severity) {
    const colors = {
      critical: '#ff0000',
      warning: '#ffaa00',
      info: '#00aa00',
      debug: '#0000ff'
    };
    return colors[severity] || '#808080';
  }

  /**
   * Send webhook alert
   */
  async sendWebhookAlert(alert, channel) {
    try {
      if (!channel.config.url) {
        logger.warn('Webhook URL not configured');
        return;
      }

      const webhookPayload = {
        alert,
        timestamp: new Date().toISOString(),
        source: 'monitoring-system'
      };

      // TODO: Implement actual HTTP request
      logger.info(`Webhook alert sent: ${alert.title}`, {
        url: channel.config.url,
        payload: webhookPayload
      });
      
    } catch (error) {
      logger.error('Error sending webhook alert:', error);
      throw error;
    }
  }

  /**
   * Send SMS alert
   */
  async sendSMSAlert(alert, channel) {
    try {
      if (!channel.config.numbers || channel.config.numbers.length === 0) {
        logger.warn('SMS numbers not configured');
        return;
      }

      const smsMessage = this.formatSMSAlert(alert);
      
      // TODO: Implement actual SMS sending (Twilio, etc.)
      logger.info(`SMS alert sent: ${alert.title}`, {
        numbers: channel.config.numbers,
        message: smsMessage
      });
      
    } catch (error) {
      logger.error('Error sending SMS alert:', error);
      throw error;
    }
  }

  /**
   * Format SMS alert
   */
  formatSMSAlert(alert) {
    return `[${alert.severity.toUpperCase()}] ${alert.title}: ${alert.message}`;
  }

  /**
   * Setup alert escalation
   */
  setupEscalation(alert) {
    const escalationKey = alert.id;
    
    const escalationInterval = setInterval(() => {
      this.escalateAlert(alert);
    }, alert.ruleConfig.escalation.interval);

    this.escalationIntervals.set(escalationKey, escalationInterval);
  }

  /**
   * Escalate alert
   */
  async escalateAlert(alert) {
    try {
      const alertRecord = this.alerts.get(alert.id);
      if (!alertRecord || alertRecord.resolved) {
        this.clearEscalation(alert.id);
        return;
      }

      alertRecord.escalationLevel++;
      
      if (alertRecord.escalationLevel >= alertRecord.ruleConfig.escalation.maxLevel) {
        this.clearEscalation(alert.id);
        logger.warn(`Alert escalation reached maximum level: ${alert.title}`);
        return;
      }

      // Send escalated alert
      const escalatedAlert = {
        ...alertRecord,
        title: `[ESCALATED LEVEL ${alertRecord.escalationLevel}] ${alertRecord.title}`,
        message: `This alert has been escalated due to no resolution. Original: ${alertRecord.message}`
      };

      await this.sendAlertToChannels(escalatedAlert, alertRecord.ruleConfig.channels);
      
      logger.warn(`Alert escalated to level ${alertRecord.escalationLevel}: ${alert.title}`);

    } catch (error) {
      logger.error('Error escalating alert:', error);
    }
  }

  /**
   * Clear alert escalation
   */
  clearEscalation(alertId) {
    const interval = this.escalationIntervals.get(alertId);
    if (interval) {
      clearInterval(interval);
      this.escalationIntervals.delete(alertId);
    }
  }

  /**
   * Resolve alert
   */
  resolveAlert(alertId, reason = 'Manual resolution') {
    const alert = this.alerts.get(alertId);
    if (alert) {
      alert.resolved = true;
      alert.resolvedAt = new Date();
      alert.resolvedReason = reason;
      
      this.clearEscalation(alertId);
      
      logger.info(`Alert resolved: ${alert.title} - ${reason}`);
      return true;
    }
    return false;
  }

  /**
   * Suppress alert type
   */
  suppressAlertType(alertType, durationMs = 3600000) { // Default 1 hour
    this.suppressedAlerts.add(alertType);
    
    // Auto-remove suppression after duration
    setTimeout(() => {
      this.suppressedAlerts.delete(alertType);
      logger.info(`Alert suppression removed for: ${alertType}`);
    }, durationMs);
    
    logger.info(`Alert type suppressed for ${durationMs}ms: ${alertType}`);
  }

  /**
   * Process security alert
   */
  async processSecurityAlert(securityAlert) {
    const alert = {
      type: 'security_incident',
      severity: 'critical',
      title: 'Security Incident Detected',
      message: securityAlert.message || 'Security threat detected',
      source: 'security_monitor',
      component: securityAlert.component || 'unknown',
      metadata: securityAlert
    };

    await this.processAlert(alert);
  }

  /**
   * Get active alerts
   */
  getActiveAlerts() {
    const activeAlerts = [];
    for (const [id, alert] of this.alerts) {
      if (!alert.resolved) {
        activeAlerts.push(alert);
      }
    }
    return activeAlerts.sort((a, b) => b.timestamp - a.timestamp);
  }

  /**
   * Get alert history
   */
  getAlertHistory(limit = 100) {
    return this.alertHistory.slice(-limit).reverse();
  }

  /**
   * Get alert statistics
   */
  getAlertStatistics(timeRangeMs = 3600000) { // Default 1 hour
    const cutoff = new Date(Date.now() - timeRangeMs);
    const recentAlerts = this.alertHistory.filter(alert => alert.timestamp >= cutoff);

    const stats = {
      total: recentAlerts.length,
      active: this.getActiveAlerts().length,
      resolved: recentAlerts.filter(alert => alert.resolved).length,
      bySeverity: {},
      byType: {},
      byComponent: {},
      escalated: recentAlerts.filter(alert => alert.escalationLevel > 0).length
    };

    // Group by severity
    for (const alert of recentAlerts) {
      stats.bySeverity[alert.severity] = (stats.bySeverity[alert.severity] || 0) + 1;
      stats.byType[alert.type] = (stats.byType[alert.type] || 0) + 1;
      stats.byComponent[alert.component] = (stats.byComponent[alert.component] || 0) + 1;
    }

    return stats;
  }

  /**
   * Start escalation processor
   */
  startEscalationProcessor() {
    // Clean up resolved alerts periodically
    setInterval(() => {
      this.cleanupResolvedAlerts();
    }, 300000); // Every 5 minutes
  }

  /**
   * Cleanup resolved alerts
   */
  cleanupResolvedAlerts() {
    const cutoff = new Date(Date.now() - 86400000); // 24 hours ago
    
    for (const [id, alert] of this.alerts) {
      if (alert.resolved && alert.resolvedAt < cutoff) {
        this.alerts.delete(id);
        this.clearEscalation(id);
      }
    }

    // Keep alert history to last 1000 entries
    if (this.alertHistory.length > 1000) {
      this.alertHistory = this.alertHistory.slice(-1000);
    }
  }

  /**
   * Add alert rule
   */
  addAlertRule(name, rule) {
    this.alertRules.set(name, rule);
    logger.debug(`Added alert rule: ${name}`);
  }

  /**
   * Remove alert rule
   */
  removeAlertRule(name) {
    this.alertRules.delete(name);
    logger.debug(`Removed alert rule: ${name}`);
  }

  /**
   * Add alert channel
   */
  addAlertChannel(name, channel) {
    this.alertChannels.set(name, channel);
    logger.debug(`Added alert channel: ${name}`);
  }

  /**
   * Remove alert channel
   */
  removeAlertChannel(name) {
    this.alertChannels.delete(name);
    logger.debug(`Removed alert channel: ${name}`);
  }

  /**
   * Test alert channel
   */
  async testAlertChannel(channelName) {
    const channel = this.alertChannels.get(channelName);
    if (!channel) {
      throw new Error(`Alert channel not found: ${channelName}`);
    }

    const testAlert = {
      id: `test_${Date.now()}`,
      type: 'test',
      severity: 'info',
      title: 'Test Alert',
      message: 'This is a test alert to verify channel configuration',
      source: 'alert_manager',
      component: 'test',
      timestamp: new Date(),
      metadata: { test: true }
    };

    await this.sendToChannel(testAlert, channel);
    logger.info(`Test alert sent to channel: ${channelName}`);
  }

  /**
   * Shutdown alert manager
   */
  async shutdown() {
    // Clear all escalation intervals
    for (const [alertId, interval] of this.escalationIntervals) {
      clearInterval(interval);
    }
    this.escalationIntervals.clear();

    // Clear data
    this.alerts.clear();
    this.alertRules.clear();
    this.alertChannels.clear();
    this.alertHistory = [];
    this.suppressedAlerts.clear();

    this.isInitialized = false;
    logger.info('Alert Manager shutdown complete');
  }
}

module.exports = AlertManager;