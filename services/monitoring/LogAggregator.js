const logger = require('../../utils/logger');
const fs = require('fs').promises;
const path = require('path');

/**
 * Log aggregation and analysis service
 */
class LogAggregator {
  constructor() {
    this.logBuffer = [];
    this.logStats = new Map();
    this.logPatterns = new Map();
    this.logSources = new Set();
    this.aggregationRules = new Map();
    this.isInitialized = false;
    this.bufferFlushInterval = 30000; // 30 seconds
    this.maxBufferSize = 1000;
    this.logRetentionDays = 30;
  }

  /**
   * Initialize log aggregator
   */
  async initialize() {
    this.setupDefaultPatterns();
    this.setupDefaultRules();
    this.startBufferFlush();
    this.isInitialized = true;
    logger.info('Log Aggregator initialized');
  }

  /**
   * Setup default log patterns for analysis
   */
  setupDefaultPatterns() {
    // Error patterns
    this.logPatterns.set('error_patterns', [
      /error/i,
      /exception/i,
      /failed/i,
      /timeout/i,
      /connection.*refused/i,
      /cannot.*connect/i,
      /permission.*denied/i
    ]);

    // Warning patterns
    this.logPatterns.set('warning_patterns', [
      /warning/i,
      /deprecated/i,
      /slow.*query/i,
      /high.*memory/i,
      /rate.*limit/i
    ]);

    // Security patterns
    this.logPatterns.set('security_patterns', [
      /unauthorized/i,
      /authentication.*failed/i,
      /invalid.*token/i,
      /suspicious.*activity/i,
      /malformed.*request/i,
      /csrf.*attack/i,
      /sql.*injection/i
    ]);

    // Performance patterns
    this.logPatterns.set('performance_patterns', [
      /slow.*response/i,
      /high.*latency/i,
      /memory.*leak/i,
      /cpu.*spike/i,
      /queue.*full/i
    ]);

    // Business patterns
    this.logPatterns.set('business_patterns', [
      /user.*login/i,
      /user.*logout/i,
      /project.*created/i,
      /task.*completed/i,
      /report.*generated/i,
      /sprint.*started/i,
      /sprint.*completed/i
    ]);

    logger.debug(`Setup ${this.logPatterns.size} log pattern categories`);
  }

  /**
   * Setup default aggregation rules
   */
  setupDefaultRules() {
    // Error aggregation
    this.aggregationRules.set('error_aggregation', {
      pattern: /error/i,
      groupBy: ['level', 'component'],
      timeWindow: 300000, // 5 minutes
      threshold: 10,
      action: 'alert'
    });

    // Authentication failures
    this.aggregationRules.set('auth_failures', {
      pattern: /authentication.*failed/i,
      groupBy: ['ip', 'user'],
      timeWindow: 600000, // 10 minutes
      threshold: 5,
      action: 'security_alert'
    });

    // High latency requests
    this.aggregationRules.set('high_latency', {
      pattern: /response.*time.*\d{4,}/i, // 1000ms or higher
      groupBy: ['endpoint'],
      timeWindow: 300000, // 5 minutes
      threshold: 20,
      action: 'performance_alert'
    });

    // Queue processing errors
    this.aggregationRules.set('queue_errors', {
      pattern: /queue.*error/i,
      groupBy: ['queue'],
      timeWindow: 300000, // 5 minutes
      threshold: 15,
      action: 'alert'
    });

    logger.debug(`Setup ${this.aggregationRules.size} aggregation rules`);
  }

  /**
   * Aggregate log entry
   */
  aggregateLog(logEntry) {
    try {
      // Normalize log entry
      const normalizedEntry = this.normalizeLogEntry(logEntry);
      
      // Add to buffer
      this.logBuffer.push(normalizedEntry);
      
      // Analyze log entry
      this.analyzeLogEntry(normalizedEntry);
      
      // Update statistics
      this.updateLogStats(normalizedEntry);
      
      // Check buffer size
      if (this.logBuffer.length >= this.maxBufferSize) {
        this.flushBuffer();
      }

    } catch (error) {
      logger.error('Error aggregating log entry:', error);
    }
  }

  /**
   * Normalize log entry to standard format
   */
  normalizeLogEntry(logEntry) {
    const timestamp = new Date();
    
    // Handle different log entry formats
    if (typeof logEntry === 'string') {
      return {
        timestamp,
        level: this.extractLogLevel(logEntry),
        message: logEntry,
        source: 'application',
        component: 'unknown',
        metadata: {}
      };
    }

    // Handle structured log entries
    return {
      timestamp: logEntry.timestamp || timestamp,
      level: logEntry.level || this.extractLogLevel(logEntry.message || ''),
      message: logEntry.message || JSON.stringify(logEntry),
      source: logEntry.source || 'application',
      component: logEntry.component || logEntry.module || 'unknown',
      metadata: logEntry.metadata || logEntry.data || {},
      userId: logEntry.userId,
      ip: logEntry.ip,
      endpoint: logEntry.endpoint,
      responseTime: logEntry.responseTime,
      error: logEntry.error
    };
  }

  /**
   * Extract log level from message
   */
  extractLogLevel(message) {
    const levelPatterns = {
      error: /error|err|exception|fail/i,
      warn: /warn|warning|deprecated/i,
      info: /info|information/i,
      debug: /debug|trace/i
    };

    for (const [level, pattern] of Object.entries(levelPatterns)) {
      if (pattern.test(message)) {
        return level;
      }
    }

    return 'info';
  }

  /**
   * Analyze log entry for patterns and rules
   */
  analyzeLogEntry(logEntry) {
    try {
      // Pattern analysis
      this.analyzePatterns(logEntry);
      
      // Rule-based analysis
      this.applyAggregationRules(logEntry);
      
      // Security analysis
      this.analyzeSecurityImplications(logEntry);
      
      // Performance analysis
      this.analyzePerformanceImplications(logEntry);

    } catch (error) {
      logger.error('Error analyzing log entry:', error);
    }
  }

  /**
   * Analyze log entry against known patterns
   */
  analyzePatterns(logEntry) {
    const message = logEntry.message.toLowerCase();
    
    for (const [category, patterns] of this.logPatterns) {
      for (const pattern of patterns) {
        if (pattern.test(message)) {
          this.recordPatternMatch(category, logEntry);
          break;
        }
      }
    }
  }

  /**
   * Record pattern match
   */
  recordPatternMatch(category, logEntry) {
    const key = `pattern_${category}`;
    
    if (!this.logStats.has(key)) {
      this.logStats.set(key, {
        count: 0,
        matches: [],
        lastMatch: null
      });
    }

    const stats = this.logStats.get(key);
    stats.count++;
    stats.lastMatch = logEntry.timestamp;
    
    // Keep only recent matches
    stats.matches.push({
      timestamp: logEntry.timestamp,
      message: logEntry.message,
      component: logEntry.component
    });
    
    if (stats.matches.length > 100) {
      stats.matches.shift();
    }
  }

  /**
   * Apply aggregation rules
   */
  applyAggregationRules(logEntry) {
    for (const [ruleName, rule] of this.aggregationRules) {
      if (rule.pattern.test(logEntry.message)) {
        this.processAggregationRule(ruleName, rule, logEntry);
      }
    }
  }

  /**
   * Process aggregation rule
   */
  processAggregationRule(ruleName, rule, logEntry) {
    const now = Date.now();
    const windowStart = now - rule.timeWindow;
    
    // Create aggregation key
    const groupKey = rule.groupBy.map(field => logEntry[field] || 'unknown').join('|');
    const aggregationKey = `${ruleName}|${groupKey}`;
    
    if (!this.logStats.has(aggregationKey)) {
      this.logStats.set(aggregationKey, {
        rule: ruleName,
        groupKey,
        count: 0,
        events: [],
        firstSeen: now,
        lastSeen: now
      });
    }

    const aggregation = this.logStats.get(aggregationKey);
    
    // Add current event
    aggregation.events.push({
      timestamp: now,
      entry: logEntry
    });
    aggregation.lastSeen = now;
    aggregation.count++;

    // Remove old events outside time window
    aggregation.events = aggregation.events.filter(event => event.timestamp >= windowStart);
    
    // Check threshold
    if (aggregation.events.length >= rule.threshold) {
      this.triggerAggregationAction(rule, aggregation);
    }
  }

  /**
   * Trigger aggregation action
   */
  triggerAggregationAction(rule, aggregation) {
    const alert = {
      type: rule.action,
      rule: rule,
      aggregation: {
        groupKey: aggregation.groupKey,
        count: aggregation.events.length,
        timeWindow: rule.timeWindow,
        firstSeen: aggregation.firstSeen,
        lastSeen: aggregation.lastSeen
      },
      timestamp: new Date()
    };

    // Send to appropriate handler
    if (rule.action === 'alert') {
      this.sendAlert(alert);
    } else if (rule.action === 'security_alert') {
      this.sendSecurityAlert(alert);
    } else if (rule.action === 'performance_alert') {
      this.sendPerformanceAlert(alert);
    }

    // Reset aggregation counter
    aggregation.events = [];
  }

  /**
   * Analyze security implications
   */
  analyzeSecurityImplications(logEntry) {
    const securityKeywords = [
      'unauthorized', 'authentication failed', 'invalid token',
      'suspicious activity', 'malformed request', 'csrf attack',
      'sql injection', 'xss attempt', 'brute force'
    ];

    const message = logEntry.message.toLowerCase();
    const hasSecurityImplication = securityKeywords.some(keyword => 
      message.includes(keyword)
    );

    if (hasSecurityImplication) {
      this.recordSecurityEvent(logEntry);
    }
  }

  /**
   * Record security event
   */
  recordSecurityEvent(logEntry) {
    const securityEvent = {
      timestamp: logEntry.timestamp,
      type: 'security_log',
      severity: this.assessSecuritySeverity(logEntry),
      source: logEntry.source,
      component: logEntry.component,
      message: logEntry.message,
      ip: logEntry.ip,
      userId: logEntry.userId,
      metadata: logEntry.metadata
    };

    // Store security events separately
    if (!this.logStats.has('security_events')) {
      this.logStats.set('security_events', []);
    }

    const securityEvents = this.logStats.get('security_events');
    securityEvents.push(securityEvent);

    // Keep only last 500 security events
    if (securityEvents.length > 500) {
      securityEvents.shift();
    }

    // Send immediate alert for high severity
    if (securityEvent.severity === 'high') {
      this.sendSecurityAlert({
        type: 'immediate_security_alert',
        event: securityEvent,
        timestamp: new Date()
      });
    }
  }

  /**
   * Assess security severity
   */
  assessSecuritySeverity(logEntry) {
    const message = logEntry.message.toLowerCase();
    
    const highSeverityPatterns = [
      'sql injection', 'xss attempt', 'csrf attack',
      'privilege escalation', 'data breach'
    ];
    
    const mediumSeverityPatterns = [
      'authentication failed', 'unauthorized access',
      'suspicious activity', 'malformed request'
    ];

    if (highSeverityPatterns.some(pattern => message.includes(pattern))) {
      return 'high';
    } else if (mediumSeverityPatterns.some(pattern => message.includes(pattern))) {
      return 'medium';
    }
    
    return 'low';
  }

  /**
   * Analyze performance implications
   */
  analyzePerformanceImplications(logEntry) {
    // Check response time
    if (logEntry.responseTime && logEntry.responseTime > 5000) { // 5 seconds
      this.recordPerformanceIssue('slow_response', logEntry);
    }

    // Check for performance keywords
    const performanceKeywords = [
      'slow query', 'high latency', 'memory leak',
      'cpu spike', 'queue full', 'timeout'
    ];

    const message = logEntry.message.toLowerCase();
    const hasPerformanceIssue = performanceKeywords.some(keyword => 
      message.includes(keyword)
    );

    if (hasPerformanceIssue) {
      this.recordPerformanceIssue('performance_keyword', logEntry);
    }
  }

  /**
   * Record performance issue
   */
  recordPerformanceIssue(type, logEntry) {
    const performanceIssue = {
      timestamp: logEntry.timestamp,
      type,
      component: logEntry.component,
      message: logEntry.message,
      responseTime: logEntry.responseTime,
      endpoint: logEntry.endpoint,
      metadata: logEntry.metadata
    };

    if (!this.logStats.has('performance_issues')) {
      this.logStats.set('performance_issues', []);
    }

    const performanceIssues = this.logStats.get('performance_issues');
    performanceIssues.push(performanceIssue);

    // Keep only last 200 performance issues
    if (performanceIssues.length > 200) {
      performanceIssues.shift();
    }
  }

  /**
   * Update log statistics
   */
  updateLogStats(logEntry) {
    const level = logEntry.level;
    const source = logEntry.source;
    const component = logEntry.component;

    // Update level stats
    const levelKey = `level_${level}`;
    this.incrementStat(levelKey);

    // Update source stats
    const sourceKey = `source_${source}`;
    this.incrementStat(sourceKey);
    this.logSources.add(source);

    // Update component stats
    const componentKey = `component_${component}`;
    this.incrementStat(componentKey);

    // Update hourly stats
    const hour = new Date().getHours();
    const hourlyKey = `hourly_${hour}`;
    this.incrementStat(hourlyKey);
  }

  /**
   * Increment statistic
   */
  incrementStat(key) {
    if (!this.logStats.has(key)) {
      this.logStats.set(key, 0);
    }
    this.logStats.set(key, this.logStats.get(key) + 1);
  }

  /**
   * Start buffer flush interval
   */
  startBufferFlush() {
    setInterval(() => {
      this.flushBuffer();
    }, this.bufferFlushInterval);
  }

  /**
   * Flush log buffer to storage
   */
  async flushBuffer() {
    if (this.logBuffer.length === 0) {
      return;
    }

    try {
      const logsToFlush = [...this.logBuffer];
      this.logBuffer = [];

      // Write to file (in production, consider using a proper log storage solution)
      await this.writeLogsToFile(logsToFlush);
      
      logger.debug(`Flushed ${logsToFlush.length} log entries`);

    } catch (error) {
      logger.error('Error flushing log buffer:', error);
      // Re-add logs to buffer for retry
      this.logBuffer.unshift(...this.logBuffer);
    }
  }

  /**
   * Write logs to file
   */
  async writeLogsToFile(logs) {
    try {
      const logDir = path.join(process.cwd(), 'logs', 'aggregated');
      await fs.mkdir(logDir, { recursive: true });

      const today = new Date().toISOString().split('T')[0];
      const logFile = path.join(logDir, `aggregated-${today}.jsonl`);

      const logLines = logs.map(log => JSON.stringify(log)).join('\n') + '\n';
      await fs.appendFile(logFile, logLines);

    } catch (error) {
      logger.error('Error writing logs to file:', error);
      throw error;
    }
  }

  /**
   * Send alert
   */
  sendAlert(alert) {
    try {
      logger.warn('Log Aggregation Alert:', alert);
      
      // Send to monitoring manager
      const MonitoringManager = require('./MonitoringManager');
      if (MonitoringManager && MonitoringManager.isInitialized) {
        MonitoringManager.handleLogAlert(alert);
      }

    } catch (error) {
      logger.error('Error sending log alert:', error);
    }
  }

  /**
   * Send security alert
   */
  sendSecurityAlert(alert) {
    try {
      logger.error('Security Alert:', alert);
      
      // Send to alert manager
      const AlertManager = require('./AlertManager');
      if (AlertManager && AlertManager.isInitialized) {
        AlertManager.processSecurityAlert(alert);
      }

    } catch (error) {
      logger.error('Error sending security alert:', error);
    }
  }

  /**
   * Send performance alert
   */
  sendPerformanceAlert(alert) {
    try {
      logger.warn('Performance Alert:', alert);
      
      // Send to performance monitor
      const PerformanceMonitor = require('./PerformanceMonitor');
      if (PerformanceMonitor && PerformanceMonitor.isInitialized) {
        PerformanceMonitor.handleLogAlert(alert);
      }

    } catch (error) {
      logger.error('Error sending performance alert:', error);
    }
  }

  /**
   * Get log statistics summary
   */
  getLogStatistics(timeRangeMs = 3600000) { // Default 1 hour
    const summary = {
      totalLogs: this.logBuffer.length,
      logSources: Array.from(this.logSources),
      levelDistribution: {},
      componentDistribution: {},
      recentPatterns: {},
      securityEvents: 0,
      performanceIssues: 0
    };

    // Aggregate level distribution
    for (const [key, value] of this.logStats) {
      if (key.startsWith('level_')) {
        const level = key.replace('level_', '');
        summary.levelDistribution[level] = value;
      } else if (key.startsWith('component_')) {
        const component = key.replace('component_', '');
        summary.componentDistribution[component] = value;
      } else if (key.startsWith('pattern_')) {
        const pattern = key.replace('pattern_', '');
        const stats = this.logStats.get(key);
        summary.recentPatterns[pattern] = stats.count;
      }
    }

    // Security and performance events
    const securityEvents = this.logStats.get('security_events') || [];
    const performanceIssues = this.logStats.get('performance_issues') || [];
    
    const cutoff = new Date(Date.now() - timeRangeMs);
    summary.securityEvents = securityEvents.filter(e => e.timestamp >= cutoff).length;
    summary.performanceIssues = performanceIssues.filter(e => e.timestamp >= cutoff).length;

    return summary;
  }

  /**
   * Search logs
   */
  searchLogs(query, limit = 100) {
    const results = [];
    const queryRegex = new RegExp(query, 'i');

    for (const log of this.logBuffer.slice(-1000)) { // Search last 1000 logs
      if (queryRegex.test(log.message) || 
          queryRegex.test(log.component) ||
          queryRegex.test(log.source)) {
        results.push(log);
        
        if (results.length >= limit) {
          break;
        }
      }
    }

    return results.reverse(); // Most recent first
  }

  /**
   * Get recent security events
   */
  getSecurityEvents(limit = 50) {
    const securityEvents = this.logStats.get('security_events') || [];
    return securityEvents.slice(-limit).reverse();
  }

  /**
   * Get performance issues
   */
  getPerformanceIssues(limit = 50) {
    const performanceIssues = this.logStats.get('performance_issues') || [];
    return performanceIssues.slice(-limit).reverse();
  }

  /**
   * Clear old logs
   */
  async clearOldLogs() {
    try {
      const logDir = path.join(process.cwd(), 'logs', 'aggregated');
      const files = await fs.readdir(logDir);
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - this.logRetentionDays);

      for (const file of files) {
        if (file.endsWith('.jsonl')) {
          const filePath = path.join(logDir, file);
          const stats = await fs.stat(filePath);
          
          if (stats.mtime < cutoffDate) {
            await fs.unlink(filePath);
            logger.info(`Deleted old log file: ${file}`);
          }
        }
      }

    } catch (error) {
      logger.error('Error clearing old logs:', error);
    }
  }

  /**
   * Add custom aggregation rule
   */
  addAggregationRule(name, rule) {
    this.aggregationRules.set(name, rule);
    logger.debug(`Added aggregation rule: ${name}`);
  }

  /**
   * Remove aggregation rule
   */
  removeAggregationRule(name) {
    this.aggregationRules.delete(name);
    logger.debug(`Removed aggregation rule: ${name}`);
  }

  /**
   * Get aggregation rules
   */
  getAggregationRules() {
    const rules = {};
    for (const [name, rule] of this.aggregationRules) {
      rules[name] = rule;
    }
    return rules;
  }

  /**
   * Shutdown log aggregator
   */
  async shutdown() {
    // Flush remaining logs
    await this.flushBuffer();
    
    // Clear data
    this.logStats.clear();
    this.logPatterns.clear();
    this.logSources.clear();
    this.aggregationRules.clear();
    
    this.isInitialized = false;
    logger.info('Log Aggregator shutdown complete');
  }
}

module.exports = LogAggregator;