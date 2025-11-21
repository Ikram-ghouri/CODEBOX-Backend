const cron = require('cron');
const QueueManager = require('../queue/QueueManager');
const ReportGenerator = require('./ReportGenerator');
const logger = require('../../utils/logger');

/**
 * Report Scheduler Service
 * Handles automated report generation and delivery scheduling
 */
class ReportScheduler {
  constructor() {
    this.scheduledJobs = new Map();
    this.isInitialized = false;
  }

  /**
   * Initialize report scheduler
   */
  async initialize() {
    try {
      await ReportGenerator.initialize();
      await this.loadScheduledReports();
      
      this.isInitialized = true;
      logger.info('Report Scheduler initialized successfully');
      
      return true;
    } catch (error) {
      logger.error('Failed to initialize Report Scheduler:', error);
      return false;
    }
  }

  /**
   * Load scheduled reports from database or configuration
   */
  async loadScheduledReports() {
    try {
      // This would typically load from database
      // For now, we'll set up some default schedules
      
      // Daily active sprint reports (every day at 8 AM)
      await this.scheduleReport({
        id: 'daily-active-sprints',
        name: 'Daily Active Sprint Reports',
        type: 'active_sprints',
        schedule: '0 8 * * *',
        format: 'pdf',
        recipients: ['team-leads'],
        active: true
      });

      // Weekly team performance reports (every Monday at 9 AM)
      await this.scheduleReport({
        id: 'weekly-team-performance',
        name: 'Weekly Team Performance Reports',
        type: 'team_performance',
        schedule: '0 9 * * 1',
        format: 'pdf',
        recipients: ['managers'],
        active: true,
        options: {
          period: 'week'
        }
      });

      // Monthly project summary reports (first day of month at 10 AM)
      await this.scheduleReport({
        id: 'monthly-project-summary',
        name: 'Monthly Project Summary Reports',
        type: 'project_summary',
        schedule: '0 10 1 * *',
        format: 'pdf',
        recipients: ['stakeholders'],
        active: true,
        options: {
          period: 'month'
        }
      });

      // Sprint completion reports (triggered by sprint completion events)
      await this.scheduleReport({
        id: 'sprint-completion',
        name: 'Sprint Completion Reports',
        type: 'sprint_completion',
        schedule: 'on_demand',
        format: 'pdf',
        recipients: ['team', 'stakeholders'],
        active: true
      });

      logger.info('Default scheduled reports loaded');
    } catch (error) {
      logger.error('Failed to load scheduled reports:', error);
      throw error;
    }
  }

  /**
   * Schedule a report
   */
  async scheduleReport(reportConfig) {
    try {
      const { id, schedule, active } = reportConfig;

      if (!active) {
        logger.info(`Report ${id} is inactive, skipping schedule`);
        return;
      }

      // Handle different schedule types
      if (schedule === 'on_demand') {
        // Store config for on-demand execution
        this.scheduledJobs.set(id, {
          config: reportConfig,
          type: 'on_demand'
        });
      } else {
        // Create cron job
        const cronJob = new cron.CronJob(
          schedule,
          async () => {
            await this.executeScheduledReport(reportConfig);
          },
          null,
          false,
          'UTC'
        );

        cronJob.start();

        this.scheduledJobs.set(id, {
          config: reportConfig,
          cronJob,
          type: 'scheduled'
        });

        logger.info(`Scheduled report ${id} with schedule: ${schedule}`);
      }
    } catch (error) {
      logger.error(`Failed to schedule report ${reportConfig.id}:`, error);
      throw error;
    }
  }

  /**
   * Execute scheduled report
   */
  async executeScheduledReport(reportConfig) {
    try {
      logger.info(`Executing scheduled report: ${reportConfig.name}`);

      const { type, format, recipients, options = {} } = reportConfig;

      // Determine projects to include
      const projects = await this.getProjectsForReport(reportConfig);

      for (const project of projects) {
        // Queue report generation job
        await QueueManager.addReportJob(type, {
          projectId: project._id,
          format,
          recipients,
          options: {
            ...options,
            scheduled: true,
            scheduledBy: reportConfig.id,
            scheduledAt: new Date()
          }
        });
      }

      logger.info(`Queued ${projects.length} report jobs for ${reportConfig.name}`);
    } catch (error) {
      logger.error(`Failed to execute scheduled report ${reportConfig.name}:`, error);
    }
  }

  /**
   * Get projects for report generation
   */
  async getProjectsForReport(reportConfig) {
    const Project = require('../../models/project');
    
    try {
      // Get active projects by default
      let query = { status: { $in: ['active', 'planning'] } };

      // Apply project filters if specified
      if (reportConfig.projectFilters) {
        query = { ...query, ...reportConfig.projectFilters };
      }

      const projects = await Project.find(query);
      return projects;
    } catch (error) {
      logger.error('Failed to get projects for report:', error);
      return [];
    }
  }

  /**
   * Generate report on demand
   */
  async generateReportOnDemand(reportType, parameters) {
    try {
      logger.info(`Generating on-demand report: ${reportType}`);

      const {
        projectId,
        sprintId,
        format = 'pdf',
        recipients = [],
        options = {}
      } = parameters;

      let result;

      switch (reportType) {
        case 'sprint_report':
          if (!sprintId) throw new Error('Sprint ID required for sprint report');
          result = await ReportGenerator.generateSprintReport(sprintId, format, options);
          break;

        case 'project_report':
          if (!projectId) throw new Error('Project ID required for project report');
          result = await ReportGenerator.generateProjectReport(
            projectId,
            options.reportType || 'summary',
            format,
            options
          );
          break;

        case 'team_performance':
          if (!projectId) throw new Error('Project ID required for team performance report');
          result = await ReportGenerator.generateTeamReport(
            projectId,
            options.startDate || this.getDefaultStartDate(),
            options.endDate || new Date(),
            format,
            options
          );
          break;

        default:
          throw new Error(`Unknown report type: ${reportType}`);
      }

      // Send notifications if recipients specified
      if (recipients.length > 0) {
        await this.notifyRecipients(recipients, result, parameters);
      }

      return result;
    } catch (error) {
      logger.error(`Failed to generate on-demand report ${reportType}:`, error);
      throw error;
    }
  }

  /**
   * Trigger sprint completion report
   */
  async triggerSprintCompletionReport(sprintId) {
    try {
      const reportConfig = this.scheduledJobs.get('sprint-completion');
      if (!reportConfig) {
        logger.warn('Sprint completion report not configured');
        return;
      }

      await QueueManager.addReportJob('generate-sprint-report', {
        sprintId,
        format: reportConfig.config.format,
        recipients: reportConfig.config.recipients,
        options: {
          triggered: true,
          triggerEvent: 'sprint_completion',
          triggeredAt: new Date()
        }
      });

      logger.info(`Triggered sprint completion report for sprint ${sprintId}`);
    } catch (error) {
      logger.error(`Failed to trigger sprint completion report for ${sprintId}:`, error);
    }
  }

  /**
   * Send notifications to recipients
   */
  async notifyRecipients(recipients, reportResult, parameters) {
    try {
      for (const recipient of recipients) {
        // Determine notification method based on recipient type
        if (recipient.includes('@')) {
          // Email notification
          await QueueManager.addNotificationJob('send-email', {
            email: recipient
          }, {
            subject: 'Scrum Report Generated',
            template: 'report_notification',
            attachments: [reportResult.filePath],
            reportInfo: reportResult
          });
        } else if (recipient.startsWith('#')) {
          // Slack channel notification
          await QueueManager.addNotificationJob('send-slack', {
            channel: recipient
          }, {
            message: `New report generated: ${reportResult.fileName}`,
            reportInfo: reportResult
          });
        } else {
          // In-app notification for user groups
          await this.notifyUserGroup(recipient, reportResult, parameters);
        }
      }
    } catch (error) {
      logger.error('Failed to notify recipients:', error);
    }
  }

  /**
   * Notify user group
   */
  async notifyUserGroup(groupType, reportResult, parameters) {
    try {
      const User = require('../../models/user');
      
      let users = [];
      switch (groupType) {
        case 'team-leads':
          users = await User.find({ role: { $in: ['teamLead', 'admin'] } });
          break;
        case 'managers':
          users = await User.find({ role: { $in: ['admin', 'manager'] } });
          break;
        case 'stakeholders':
          // This would be defined based on your user model
          users = await User.find({ isStakeholder: true });
          break;
        case 'team':
          if (parameters.projectId) {
            const Project = require('../../models/project');
            const project = await Project.findById(parameters.projectId).populate('members.user');
            users = project.members.map(m => m.user);
          }
          break;
      }

      for (const user of users) {
        await QueueManager.addNotificationJob('send-in-app', {
          userId: user._id
        }, {
          title: 'New Report Available',
          message: `A new ${parameters.reportType || 'report'} has been generated`,
          reportInfo: reportResult,
          type: 'report_notification'
        });
      }
    } catch (error) {
      logger.error(`Failed to notify user group ${groupType}:`, error);
    }
  }

  /**
   * Update scheduled report
   */
  async updateScheduledReport(reportId, updates) {
    try {
      const jobInfo = this.scheduledJobs.get(reportId);
      if (!jobInfo) {
        throw new Error(`Scheduled report ${reportId} not found`);
      }

      // Stop existing cron job if it exists
      if (jobInfo.cronJob) {
        jobInfo.cronJob.stop();
        jobInfo.cronJob.destroy();
      }

      // Remove from scheduled jobs
      this.scheduledJobs.delete(reportId);

      // Reschedule with updates
      const updatedConfig = { ...jobInfo.config, ...updates };
      await this.scheduleReport(updatedConfig);

      logger.info(`Updated scheduled report ${reportId}`);
    } catch (error) {
      logger.error(`Failed to update scheduled report ${reportId}:`, error);
      throw error;
    }
  }

  /**
   * Remove scheduled report
   */
  async removeScheduledReport(reportId) {
    try {
      const jobInfo = this.scheduledJobs.get(reportId);
      if (!jobInfo) {
        throw new Error(`Scheduled report ${reportId} not found`);
      }

      // Stop cron job if it exists
      if (jobInfo.cronJob) {
        jobInfo.cronJob.stop();
        jobInfo.cronJob.destroy();
      }

      // Remove from scheduled jobs
      this.scheduledJobs.delete(reportId);

      logger.info(`Removed scheduled report ${reportId}`);
    } catch (error) {
      logger.error(`Failed to remove scheduled report ${reportId}:`, error);
      throw error;
    }
  }

  /**
   * Get all scheduled reports
   */
  getScheduledReports() {
    const reports = [];
    
    for (const [id, jobInfo] of this.scheduledJobs) {
      reports.push({
        id,
        ...jobInfo.config,
        type: jobInfo.type,
        nextRun: jobInfo.cronJob ? jobInfo.cronJob.nextDate() : null
      });
    }
    
    return reports;
  }

  /**
   * Get report history
   */
  async getReportHistory(projectId, limit = 50) {
    try {
      // This would typically query a reports history table
      // For now, we'll return a basic structure
      return {
        projectId,
        reports: [],
        total: 0
      };
    } catch (error) {
      logger.error(`Failed to get report history for project ${projectId}:`, error);
      return { projectId, reports: [], total: 0 };
    }
  }

  /**
   * Get default start date (30 days ago)
   */
  getDefaultStartDate() {
    const date = new Date();
    date.setDate(date.getDate() - 30);
    return date;
  }

  /**
   * Health check
   */
  async healthCheck() {
    try {
      const reportGeneratorHealth = await ReportGenerator.healthCheck();
      
      return {
        status: this.isInitialized ? 'healthy' : 'not_initialized',
        scheduledReports: this.scheduledJobs.size,
        reportGenerator: reportGeneratorHealth.status
      };
    } catch (error) {
      return {
        status: 'error',
        message: error.message
      };
    }
  }

  /**
   * Shutdown scheduler
   */
  async shutdown() {
    logger.info('Shutting down Report Scheduler...');

    // Stop all cron jobs
    for (const [id, jobInfo] of this.scheduledJobs) {
      if (jobInfo.cronJob) {
        jobInfo.cronJob.stop();
        jobInfo.cronJob.destroy();
      }
    }

    this.scheduledJobs.clear();
    this.isInitialized = false;

    logger.info('Report Scheduler shutdown complete');
  }
}

module.exports = new ReportScheduler();