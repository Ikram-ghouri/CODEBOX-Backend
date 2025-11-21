const nodemailer = require('nodemailer');
const fs = require('fs').promises;
const path = require('path');
const logger = require('../../utils/logger');

/**
 * Email Service
 * Handles email notifications and report delivery
 */
class EmailService {
  constructor() {
    this.transporter = null;
    this.templatesDir = path.join(__dirname, '../../templates/email');
    this.isInitialized = false;
  }

  /**
   * Initialize email service
   */
  async initialize() {
    try {
      await this.setupTransporter();
      await this.ensureTemplatesDirectory();
      await this.loadEmailTemplates();
      
      this.isInitialized = true;
      logger.info('Email Service initialized successfully');
      
      return true;
    } catch (error) {
      logger.error('Failed to initialize Email Service:', error);
      return false;
    }
  }

  /**
   * Setup email transporter
   */
  async setupTransporter() {
    const emailConfig = {
      host: process.env.SMTP_HOST || 'localhost',
      port: process.env.SMTP_PORT || 587,
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    };

    // Use different configurations based on environment
    if (process.env.NODE_ENV === 'development') {
      // Use Ethereal Email for testing
      const testAccount = await nodemailer.createTestAccount();
      emailConfig.host = 'smtp.ethereal.email';
      emailConfig.port = 587;
      emailConfig.secure = false;
      emailConfig.auth = {
        user: testAccount.user,
        pass: testAccount.pass
      };
    }

    this.transporter = nodemailer.createTransporter(emailConfig);

    // Verify connection
    await this.transporter.verify();
    logger.info('Email transporter configured and verified');
  }

  /**
   * Ensure templates directory exists
   */
  async ensureTemplatesDirectory() {
    try {
      await fs.access(this.templatesDir);
    } catch (error) {
      await fs.mkdir(this.templatesDir, { recursive: true });
      await this.createDefaultTemplates();
    }
  }

  /**
   * Create default email templates
   */
  async createDefaultTemplates() {
    const templates = {
      'report_notification.html': `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>Scrum Report Notification</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 0; padding: 20px; background-color: #f5f5f5; }
        .container { max-width: 600px; margin: 0 auto; background-color: white; padding: 30px; border-radius: 8px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
        .header { border-bottom: 2px solid #007bff; padding-bottom: 20px; margin-bottom: 30px; }
        .header h1 { color: #007bff; margin: 0; }
        .content { line-height: 1.6; color: #333; }
        .report-info { background-color: #f8f9fa; padding: 20px; border-radius: 5px; margin: 20px 0; }
        .footer { margin-top: 30px; padding-top: 20px; border-top: 1px solid #ddd; font-size: 12px; color: #666; }
        .button { display: inline-block; padding: 12px 24px; background-color: #007bff; color: white; text-decoration: none; border-radius: 5px; margin: 10px 0; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>📊 Scrum Report Generated</h1>
        </div>
        <div class="content">
            <p>Hello,</p>
            <p>A new Scrum report has been generated and is ready for your review.</p>
            
            <div class="report-info">
                <h3>Report Details:</h3>
                <p><strong>Report Type:</strong> {{reportType}}</p>
                <p><strong>Generated At:</strong> {{generatedAt}}</p>
                <p><strong>File Name:</strong> {{fileName}}</p>
                <p><strong>Format:</strong> {{format}}</p>
                {{#if projectName}}<p><strong>Project:</strong> {{projectName}}</p>{{/if}}
                {{#if sprintName}}<p><strong>Sprint:</strong> {{sprintName}}</p>{{/if}}
            </div>
            
            <p>The report is attached to this email for your convenience.</p>
            
            <p>If you have any questions about this report, please contact your Scrum Master or project administrator.</p>
            
            <p>Best regards,<br>Your Scrum Reporting System</p>
        </div>
        <div class="footer">
            <p>This is an automated message from the Scrum Reporting System. Please do not reply to this email.</p>
        </div>
    </div>
</body>
</html>`,

      'sprint_completion.html': `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>Sprint Completion Notification</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 0; padding: 20px; background-color: #f5f5f5; }
        .container { max-width: 600px; margin: 0 auto; background-color: white; padding: 30px; border-radius: 8px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
        .header { border-bottom: 2px solid #28a745; padding-bottom: 20px; margin-bottom: 30px; }
        .header h1 { color: #28a745; margin: 0; }
        .metrics { display: flex; justify-content: space-between; margin: 20px 0; }
        .metric { text-align: center; padding: 15px; background-color: #f8f9fa; border-radius: 5px; flex: 1; margin: 0 5px; }
        .metric h3 { margin: 0; color: #007bff; }
        .metric p { margin: 5px 0 0 0; font-size: 14px; color: #666; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>🎉 Sprint Completed!</h1>
        </div>
        <div class="content">
            <p>Congratulations! Sprint "{{sprintName}}" has been completed.</p>
            
            <div class="metrics">
                <div class="metric">
                    <h3>{{completionRate}}%</h3>
                    <p>Completion Rate</p>
                </div>
                <div class="metric">
                    <h3>{{velocity}}</h3>
                    <p>Velocity</p>
                </div>
                <div class="metric">
                    <h3>{{totalTasks}}</h3>
                    <p>Total Tasks</p>
                </div>
            </div>
            
            <p>A detailed sprint report has been generated and is attached to this email.</p>
            
            <p>Great work team!</p>
        </div>
    </div>
</body>
</html>`,

      'weekly_summary.html': `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>Weekly Team Summary</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 0; padding: 20px; background-color: #f5f5f5; }
        .container { max-width: 600px; margin: 0 auto; background-color: white; padding: 30px; border-radius: 8px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
        .header { border-bottom: 2px solid #6f42c1; padding-bottom: 20px; margin-bottom: 30px; }
        .header h1 { color: #6f42c1; margin: 0; }
        .summary { background-color: #f8f9fa; padding: 20px; border-radius: 5px; margin: 20px 0; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>📈 Weekly Team Summary</h1>
        </div>
        <div class="content">
            <p>Here's your weekly team performance summary for {{weekOf}}.</p>
            
            <div class="summary">
                <h3>This Week's Highlights:</h3>
                <ul>
                    <li>{{tasksCompleted}} tasks completed</li>
                    <li>{{storyPointsCompleted}} story points delivered</li>
                    <li>{{averageVelocity}} average team velocity</li>
                    <li>{{teamUtilization}}% team utilization</li>
                </ul>
            </div>
            
            <p>The detailed team performance report is attached for your review.</p>
            
            <p>Keep up the excellent work!</p>
        </div>
    </div>
</body>
</html>`
    };

    for (const [fileName, content] of Object.entries(templates)) {
      const filePath = path.join(this.templatesDir, fileName);
      await fs.writeFile(filePath, content);
    }

    logger.info('Default email templates created');
  }

  /**
   * Load email templates
   */
  async loadEmailTemplates() {
    this.templates = new Map();
    
    try {
      const files = await fs.readdir(this.templatesDir);
      
      for (const file of files) {
        if (file.endsWith('.html')) {
          const templateName = file.replace('.html', '');
          const content = await fs.readFile(path.join(this.templatesDir, file), 'utf8');
          this.templates.set(templateName, content);
        }
      }
      
      logger.info(`Loaded ${this.templates.size} email templates`);
    } catch (error) {
      logger.error('Failed to load email templates:', error);
    }
  }

  /**
   * Send email notification
   */
  async sendEmail(recipient, subject, content, options = {}) {
    try {
      if (!this.isInitialized) {
        throw new Error('Email service not initialized');
      }

      const { 
        template, 
        templateData = {}, 
        attachments = [],
        priority = 'normal',
        replyTo 
      } = options;

      let htmlContent = content;
      let textContent = content;

      // Use template if specified
      if (template && this.templates.has(template)) {
        htmlContent = this.renderTemplate(template, templateData);
        textContent = this.stripHtmlTags(htmlContent);
      }

      const mailOptions = {
        from: process.env.SMTP_FROM || 'Scrum Reports <noreply@scrumreports.com>',
        to: recipient,
        subject,
        text: textContent,
        html: htmlContent,
        priority,
        attachments: attachments.map(attachment => ({
          filename: path.basename(attachment),
          path: attachment
        }))
      };

      if (replyTo) {
        mailOptions.replyTo = replyTo;
      }

      const result = await this.transporter.sendMail(mailOptions);
      
      logger.info(`Email sent successfully to ${recipient}`, { messageId: result.messageId });
      
      // Log preview URL for development
      if (process.env.NODE_ENV === 'development') {
        const previewUrl = nodemailer.getTestMessageUrl(result);
        if (previewUrl) {
          logger.info(`Email preview: ${previewUrl}`);
        }
      }

      return {
        success: true,
        messageId: result.messageId,
        recipient,
        subject,
        sentAt: new Date()
      };
    } catch (error) {
      logger.error(`Failed to send email to ${recipient}:`, error);
      throw error;
    }
  }

  /**
   * Send report notification email
   */
  async sendReportNotification(recipient, reportInfo, options = {}) {
    try {
      const subject = `Scrum Report Generated: ${reportInfo.fileName}`;
      
      const templateData = {
        reportType: reportInfo.reportType || 'Report',
        generatedAt: reportInfo.generatedAt.toLocaleString(),
        fileName: reportInfo.fileName,
        format: reportInfo.format.toUpperCase(),
        ...options.additionalData
      };

      return await this.sendEmail(recipient, subject, '', {
        template: 'report_notification',
        templateData,
        attachments: [reportInfo.filePath],
        ...options
      });
    } catch (error) {
      logger.error('Failed to send report notification:', error);
      throw error;
    }
  }

  /**
   * Send sprint completion notification
   */
  async sendSprintCompletionNotification(recipients, sprintData, reportInfo) {
    try {
      const subject = `Sprint Completed: ${sprintData.name}`;
      
      const templateData = {
        sprintName: sprintData.name,
        completionRate: Math.round((sprintData.completedTasks / sprintData.totalTasks) * 100),
        velocity: sprintData.velocity || sprintData.completedStoryPoints,
        totalTasks: sprintData.totalTasks
      };

      const promises = recipients.map(recipient => 
        this.sendEmail(recipient, subject, '', {
          template: 'sprint_completion',
          templateData,
          attachments: reportInfo ? [reportInfo.filePath] : [],
          priority: 'high'
        })
      );

      const results = await Promise.allSettled(promises);
      return results;
    } catch (error) {
      logger.error('Failed to send sprint completion notifications:', error);
      throw error;
    }
  }

  /**
   * Send weekly summary notification
   */
  async sendWeeklySummary(recipients, summaryData, reportInfo) {
    try {
      const subject = `Weekly Team Summary - ${summaryData.weekOf}`;
      
      const templateData = {
        weekOf: summaryData.weekOf,
        tasksCompleted: summaryData.tasksCompleted,
        storyPointsCompleted: summaryData.storyPointsCompleted,
        averageVelocity: summaryData.averageVelocity,
        teamUtilization: Math.round(summaryData.teamUtilization)
      };

      const promises = recipients.map(recipient => 
        this.sendEmail(recipient, subject, '', {
          template: 'weekly_summary',
          templateData,
          attachments: reportInfo ? [reportInfo.filePath] : []
        })
      );

      const results = await Promise.allSettled(promises);
      return results;
    } catch (error) {
      logger.error('Failed to send weekly summary notifications:', error);
      throw error;
    }
  }

  /**
   * Render email template with data
   */
  renderTemplate(templateName, data) {
    const template = this.templates.get(templateName);
    if (!template) {
      throw new Error(`Template ${templateName} not found`);
    }

    // Simple template rendering (you might want to use a proper template engine like Handlebars)
    let rendered = template;
    
    // Replace {{variable}} placeholders
    Object.entries(data).forEach(([key, value]) => {
      const regex = new RegExp(`{{${key}}}`, 'g');
      rendered = rendered.replace(regex, value || '');
    });

    // Handle conditional blocks {{#if variable}}...{{/if}}
    rendered = rendered.replace(/{{#if\s+(\w+)}}(.*?){{\/if}}/gs, (match, variable, content) => {
      return data[variable] ? content : '';
    });

    return rendered;
  }

  /**
   * Strip HTML tags for text version
   */
  stripHtmlTags(html) {
    return html
      .replace(/<[^>]*>/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Validate email address
   */
  isValidEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

  /**
   * Get email statistics
   */
  getEmailStats() {
    return {
      templatesLoaded: this.templates.size,
      isConfigured: this.isInitialized,
      smtpHost: process.env.SMTP_HOST || 'localhost'
    };
  }

  /**
   * Health check
   */
  async healthCheck() {
    try {
      if (!this.isInitialized) {
        return { status: 'not_initialized' };
      }

      // Test connection
      await this.transporter.verify();
      
      return {
        status: 'healthy',
        templatesLoaded: this.templates.size,
        smtpConfigured: true
      };
    } catch (error) {
      return {
        status: 'error',
        message: error.message
      };
    }
  }

  /**
   * Shutdown email service
   */
  async shutdown() {
    if (this.transporter) {
      this.transporter.close();
    }
    
    this.isInitialized = false;
    logger.info('Email Service shutdown');
  }
}

module.exports = new EmailService();