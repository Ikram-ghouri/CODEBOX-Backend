const PDFDocument = require('pdfkit');
const createCsvWriter = require('csv-writer').createObjectCsvWriter;
const fs = require('fs').promises;
const path = require('path');
const logger = require('../../utils/logger');
const AnalyticsProcessor = require('../analytics/AnalyticsProcessor');

/**
 * Report Generator Service
 * Handles PDF and CSV report generation for various Scrum metrics
 */
class ReportGenerator {
  constructor() {
    this.reportsDir = path.join(__dirname, '../../reports');
    this.templatesDir = path.join(__dirname, '../../templates/reports');
  }

  /**
   * Initialize report generator
   */
  async initialize() {
    try {
      // Ensure reports directory exists
      await this.ensureDirectoryExists(this.reportsDir);
      await this.ensureDirectoryExists(this.templatesDir);
      
      logger.info('Report Generator initialized successfully');
      return true;
    } catch (error) {
      logger.error('Failed to initialize Report Generator:', error);
      return false;
    }
  }

  /**
   * Ensure directory exists
   */
  async ensureDirectoryExists(dirPath) {
    try {
      await fs.access(dirPath);
    } catch (error) {
      await fs.mkdir(dirPath, { recursive: true });
    }
  }

  /**
   * Generate sprint report
   */
  async generateSprintReport(sprintId, format = 'pdf', options = {}) {
    try {
      logger.info(`Generating sprint report for sprint ${sprintId} in ${format} format`);

      // Get sprint data
      const sprintData = await this.getSprintReportData(sprintId);
      
      // Generate report based on format
      let filePath;
      switch (format.toLowerCase()) {
        case 'pdf':
          filePath = await this.generateSprintPDF(sprintData, options);
          break;
        case 'csv':
          filePath = await this.generateSprintCSV(sprintData, options);
          break;
        default:
          throw new Error(`Unsupported format: ${format}`);
      }

      return {
        success: true,
        filePath,
        fileName: path.basename(filePath),
        format,
        generatedAt: new Date(),
        size: await this.getFileSize(filePath)
      };
    } catch (error) {
      logger.error(`Failed to generate sprint report for ${sprintId}:`, error);
      throw error;
    }
  }

  /**
   * Generate project report
   */
  async generateProjectReport(projectId, reportType = 'summary', format = 'pdf', options = {}) {
    try {
      logger.info(`Generating ${reportType} project report for project ${projectId} in ${format} format`);

      // Get project data based on report type
      const projectData = await this.getProjectReportData(projectId, reportType, options);
      
      // Generate report based on format
      let filePath;
      switch (format.toLowerCase()) {
        case 'pdf':
          filePath = await this.generateProjectPDF(projectData, reportType, options);
          break;
        case 'csv':
          filePath = await this.generateProjectCSV(projectData, reportType, options);
          break;
        default:
          throw new Error(`Unsupported format: ${format}`);
      }

      return {
        success: true,
        filePath,
        fileName: path.basename(filePath),
        format,
        reportType,
        generatedAt: new Date(),
        size: await this.getFileSize(filePath)
      };
    } catch (error) {
      logger.error(`Failed to generate project report for ${projectId}:`, error);
      throw error;
    }
  }

  /**
   * Generate team performance report
   */
  async generateTeamReport(projectId, startDate, endDate, format = 'pdf', options = {}) {
    try {
      logger.info(`Generating team performance report for project ${projectId}`);

      // Get team performance data
      const teamData = await this.getTeamReportData(projectId, startDate, endDate);
      
      // Generate report based on format
      let filePath;
      switch (format.toLowerCase()) {
        case 'pdf':
          filePath = await this.generateTeamPDF(teamData, options);
          break;
        case 'csv':
          filePath = await this.generateTeamCSV(teamData, options);
          break;
        default:
          throw new Error(`Unsupported format: ${format}`);
      }

      return {
        success: true,
        filePath,
        fileName: path.basename(filePath),
        format,
        generatedAt: new Date(),
        size: await this.getFileSize(filePath)
      };
    } catch (error) {
      logger.error(`Failed to generate team report for ${projectId}:`, error);
      throw error;
    }
  }

  // ==================== DATA RETRIEVAL METHODS ====================

  /**
   * Get sprint report data
   */
  async getSprintReportData(sprintId) {
    // This would integrate with your existing Sprint model and analytics
    const Sprint = require('../../models/sprint');
    const Task = require('../../models/task');

    const sprint = await Sprint.findById(sprintId).populate('projectId');
    if (!sprint) {
      throw new Error(`Sprint ${sprintId} not found`);
    }

    const tasks = await Task.find({ sprintId }).populate('assignee');
    
    // Get analytics data
    const burndownData = await AnalyticsProcessor.getAnalyticsData('sprint_burndown', {
      sprintId
    });

    return {
      sprint,
      tasks,
      burndownData,
      summary: {
        totalTasks: tasks.length,
        completedTasks: tasks.filter(t => t.status === 'done').length,
        totalStoryPoints: tasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0),
        completedStoryPoints: tasks.filter(t => t.status === 'done').reduce((sum, t) => sum + (t.storyPoints || 0), 0),
        teamSize: [...new Set(tasks.map(t => t.assignee?.toString()).filter(Boolean))].length
      }
    };
  }

  /**
   * Get project report data
   */
  async getProjectReportData(projectId, reportType, options) {
    const Project = require('../../models/project');
    const Sprint = require('../../models/sprint');
    const Task = require('../../models/task');

    const project = await Project.findById(projectId).populate('members.user');
    if (!project) {
      throw new Error(`Project ${projectId} not found`);
    }

    const sprints = await Sprint.find({ projectId }).sort({ startDate: -1 });
    const tasks = await Task.find({ projectId }).populate('assignee');

    // Get analytics data based on report type
    let analyticsData = {};
    if (options.startDate && options.endDate) {
      analyticsData = await AnalyticsProcessor.getAnalyticsData('project_analytics', {
        projectId,
        startDate: options.startDate,
        endDate: options.endDate
      });
    }

    return {
      project,
      sprints,
      tasks,
      analyticsData,
      reportType,
      options
    };
  }

  /**
   * Get team report data
   */
  async getTeamReportData(projectId, startDate, endDate) {
    // Get team performance analytics
    const teamData = await AnalyticsProcessor.getAnalyticsData('team_performance', {
      projectId,
      startDate,
      endDate
    });

    return {
      projectId,
      startDate,
      endDate,
      teamData
    };
  }

  // ==================== PDF GENERATION METHODS ====================

  /**
   * Generate sprint PDF report
   */
  async generateSprintPDF(data, options = {}) {
    const fileName = `sprint-report-${data.sprint._id}-${Date.now()}.pdf`;
    const filePath = path.join(this.reportsDir, fileName);

    const doc = new PDFDocument({ margin: 50 });
    doc.pipe(require('fs').createWriteStream(filePath));

    // Header
    this.addPDFHeader(doc, `Sprint Report: ${data.sprint.name}`);
    
    // Sprint Information
    doc.fontSize(16).text('Sprint Information', { underline: true });
    doc.moveDown(0.5);
    doc.fontSize(12);
    doc.text(`Sprint: ${data.sprint.name}`);
    doc.text(`Project: ${data.sprint.projectId.title}`);
    doc.text(`Duration: ${data.sprint.startDate.toDateString()} - ${data.sprint.endDate.toDateString()}`);
    doc.text(`Status: ${data.sprint.status.toUpperCase()}`);
    doc.moveDown();

    // Sprint Summary
    doc.fontSize(16).text('Sprint Summary', { underline: true });
    doc.moveDown(0.5);
    doc.fontSize(12);
    doc.text(`Total Tasks: ${data.summary.totalTasks}`);
    doc.text(`Completed Tasks: ${data.summary.completedTasks}`);
    doc.text(`Completion Rate: ${((data.summary.completedTasks / data.summary.totalTasks) * 100).toFixed(1)}%`);
    doc.text(`Total Story Points: ${data.summary.totalStoryPoints}`);
    doc.text(`Completed Story Points: ${data.summary.completedStoryPoints}`);
    doc.text(`Velocity: ${data.summary.completedStoryPoints}`);
    doc.text(`Team Size: ${data.summary.teamSize}`);
    doc.moveDown();

    // Task Breakdown
    doc.fontSize(16).text('Task Breakdown', { underline: true });
    doc.moveDown(0.5);
    
    // Task status distribution
    const statusCounts = {};
    data.tasks.forEach(task => {
      statusCounts[task.status] = (statusCounts[task.status] || 0) + 1;
    });

    Object.entries(statusCounts).forEach(([status, count]) => {
      doc.fontSize(12).text(`${status.toUpperCase()}: ${count} tasks`);
    });
    doc.moveDown();

    // Task Details Table
    if (options.includeTaskDetails !== false) {
      doc.fontSize(14).text('Task Details', { underline: true });
      doc.moveDown(0.5);
      
      let yPosition = doc.y;
      const pageHeight = doc.page.height - 100;
      
      data.tasks.forEach((task, index) => {
        if (yPosition > pageHeight) {
          doc.addPage();
          yPosition = 50;
        }
        
        doc.fontSize(11);
        doc.text(`${index + 1}. ${task.title}`, 50, yPosition);
        doc.text(`Status: ${task.status}`, 300, yPosition);
        doc.text(`Points: ${task.storyPoints || 0}`, 450, yPosition);
        
        if (task.assignee) {
          doc.text(`Assignee: ${task.assignee.name || task.assignee.email}`, 50, yPosition + 15);
        }
        
        yPosition += 35;
      });
    }

    // Footer
    doc.fontSize(10).text(`Generated on ${new Date().toLocaleString()}`, 50, doc.page.height - 50);

    doc.end();

    return filePath;
  }

  /**
   * Generate project PDF report
   */
  async generateProjectPDF(data, reportType, options = {}) {
    const fileName = `project-${reportType}-report-${data.project._id}-${Date.now()}.pdf`;
    const filePath = path.join(this.reportsDir, fileName);

    const doc = new PDFDocument({ margin: 50 });
    doc.pipe(require('fs').createWriteStream(filePath));

    // Header
    this.addPDFHeader(doc, `Project ${reportType.charAt(0).toUpperCase() + reportType.slice(1)} Report`);
    
    // Project Information
    doc.fontSize(16).text('Project Information', { underline: true });
    doc.moveDown(0.5);
    doc.fontSize(12);
    doc.text(`Project: ${data.project.title}`);
    doc.text(`Description: ${data.project.description}`);
    doc.text(`Status: ${data.project.status.toUpperCase()}`);
    doc.text(`Team Size: ${data.project.members.length}`);
    doc.text(`Created: ${data.project.createdAt.toDateString()}`);
    doc.moveDown();

    // Sprint Overview
    doc.fontSize(16).text('Sprint Overview', { underline: true });
    doc.moveDown(0.5);
    doc.fontSize(12);
    
    const completedSprints = data.sprints.filter(s => s.status === 'completed');
    const activeSprints = data.sprints.filter(s => s.status === 'active');
    
    doc.text(`Total Sprints: ${data.sprints.length}`);
    doc.text(`Completed Sprints: ${completedSprints.length}`);
    doc.text(`Active Sprints: ${activeSprints.length}`);
    
    if (completedSprints.length > 0) {
      const avgVelocity = completedSprints.reduce((sum, s) => sum + (s.completedStoryPoints || 0), 0) / completedSprints.length;
      doc.text(`Average Velocity: ${avgVelocity.toFixed(1)} story points`);
    }
    doc.moveDown();

    // Task Statistics
    doc.fontSize(16).text('Task Statistics', { underline: true });
    doc.moveDown(0.5);
    doc.fontSize(12);
    
    const totalTasks = data.tasks.length;
    const completedTasks = data.tasks.filter(t => t.status === 'done').length;
    const totalStoryPoints = data.tasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
    const completedStoryPoints = data.tasks.filter(t => t.status === 'done').reduce((sum, t) => sum + (t.storyPoints || 0), 0);
    
    doc.text(`Total Tasks: ${totalTasks}`);
    doc.text(`Completed Tasks: ${completedTasks}`);
    doc.text(`Completion Rate: ${totalTasks > 0 ? ((completedTasks / totalTasks) * 100).toFixed(1) : 0}%`);
    doc.text(`Total Story Points: ${totalStoryPoints}`);
    doc.text(`Completed Story Points: ${completedStoryPoints}`);
    doc.moveDown();

    // Team Members
    if (options.includeTeamDetails !== false) {
      doc.fontSize(16).text('Team Members', { underline: true });
      doc.moveDown(0.5);
      doc.fontSize(12);
      
      data.project.members.forEach(member => {
        doc.text(`• ${member.user.name || member.user.email} (${member.role})`);
      });
    }

    // Footer
    doc.fontSize(10).text(`Generated on ${new Date().toLocaleString()}`, 50, doc.page.height - 50);

    doc.end();

    return filePath;
  }

  /**
   * Generate team performance PDF report
   */
  async generateTeamPDF(data, options = {}) {
    const fileName = `team-performance-report-${data.projectId}-${Date.now()}.pdf`;
    const filePath = path.join(this.reportsDir, fileName);

    const doc = new PDFDocument({ margin: 50 });
    doc.pipe(require('fs').createWriteStream(filePath));

    // Header
    this.addPDFHeader(doc, 'Team Performance Report');
    
    // Report Information
    doc.fontSize(16).text('Report Information', { underline: true });
    doc.moveDown(0.5);
    doc.fontSize(12);
    doc.text(`Project ID: ${data.projectId}`);
    doc.text(`Period: ${data.startDate} - ${data.endDate}`);
    doc.text(`Generated: ${new Date().toLocaleString()}`);
    doc.moveDown();

    // Team Performance Data
    if (data.teamData && data.teamData.length > 0) {
      doc.fontSize(16).text('Team Performance Metrics', { underline: true });
      doc.moveDown(0.5);
      
      data.teamData.forEach(member => {
        doc.fontSize(14).text(`${member.user_name} (${member.role})`, { underline: true });
        doc.fontSize(12);
        doc.text(`Tasks Completed: ${member.total_tasks_completed}`);
        doc.text(`Story Points Completed: ${member.total_points_completed}`);
        doc.text(`Average Utilization: ${(member.avg_utilization || 0).toFixed(1)}%`);
        doc.text(`Total Hours Logged: ${(member.total_hours_logged || 0).toFixed(1)}`);
        doc.moveDown();
      });
    }

    // Footer
    doc.fontSize(10).text(`Generated on ${new Date().toLocaleString()}`, 50, doc.page.height - 50);

    doc.end();

    return filePath;
  }

  // ==================== CSV GENERATION METHODS ====================

  /**
   * Generate sprint CSV report
   */
  async generateSprintCSV(data, options = {}) {
    const fileName = `sprint-report-${data.sprint._id}-${Date.now()}.csv`;
    const filePath = path.join(this.reportsDir, fileName);

    const csvWriter = createCsvWriter({
      path: filePath,
      header: [
        { id: 'taskTitle', title: 'Task Title' },
        { id: 'status', title: 'Status' },
        { id: 'storyPoints', title: 'Story Points' },
        { id: 'assignee', title: 'Assignee' },
        { id: 'priority', title: 'Priority' },
        { id: 'type', title: 'Type' },
        { id: 'estimatedHours', title: 'Estimated Hours' },
        { id: 'actualHours', title: 'Actual Hours' },
        { id: 'createdAt', title: 'Created Date' },
        { id: 'completedAt', title: 'Completed Date' }
      ]
    });

    const records = data.tasks.map(task => ({
      taskTitle: task.title,
      status: task.status,
      storyPoints: task.storyPoints || 0,
      assignee: task.assignee ? (task.assignee.name || task.assignee.email) : 'Unassigned',
      priority: task.priority || 'Medium',
      type: task.type || 'Task',
      estimatedHours: task.estimatedHours || 0,
      actualHours: task.actualHours || 0,
      createdAt: task.createdAt ? task.createdAt.toISOString().split('T')[0] : '',
      completedAt: task.completedAt ? task.completedAt.toISOString().split('T')[0] : ''
    }));

    await csvWriter.writeRecords(records);
    return filePath;
  }

  /**
   * Generate project CSV report
   */
  async generateProjectCSV(data, reportType, options = {}) {
    const fileName = `project-${reportType}-report-${data.project._id}-${Date.now()}.csv`;
    const filePath = path.join(this.reportsDir, fileName);

    if (reportType === 'sprints') {
      const csvWriter = createCsvWriter({
        path: filePath,
        header: [
          { id: 'sprintName', title: 'Sprint Name' },
          { id: 'status', title: 'Status' },
          { id: 'startDate', title: 'Start Date' },
          { id: 'endDate', title: 'End Date' },
          { id: 'totalTasks', title: 'Total Tasks' },
          { id: 'completedTasks', title: 'Completed Tasks' },
          { id: 'totalStoryPoints', title: 'Total Story Points' },
          { id: 'completedStoryPoints', title: 'Completed Story Points' },
          { id: 'velocity', title: 'Velocity' }
        ]
      });

      const records = data.sprints.map(sprint => ({
        sprintName: sprint.name,
        status: sprint.status,
        startDate: sprint.startDate.toISOString().split('T')[0],
        endDate: sprint.endDate.toISOString().split('T')[0],
        totalTasks: sprint.totalTasks || 0,
        completedTasks: sprint.completedTasks || 0,
        totalStoryPoints: sprint.totalStoryPoints || 0,
        completedStoryPoints: sprint.completedStoryPoints || 0,
        velocity: sprint.completedStoryPoints || 0
      }));

      await csvWriter.writeRecords(records);
    } else {
      // Default to task export
      return await this.generateSprintCSV(data, options);
    }

    return filePath;
  }

  /**
   * Generate team CSV report
   */
  async generateTeamCSV(data, options = {}) {
    const fileName = `team-performance-report-${data.projectId}-${Date.now()}.csv`;
    const filePath = path.join(this.reportsDir, fileName);

    const csvWriter = createCsvWriter({
      path: filePath,
      header: [
        { id: 'userName', title: 'User Name' },
        { id: 'role', title: 'Role' },
        { id: 'tasksCompleted', title: 'Tasks Completed' },
        { id: 'storyPointsCompleted', title: 'Story Points Completed' },
        { id: 'avgUtilization', title: 'Average Utilization (%)' },
        { id: 'totalHoursLogged', title: 'Total Hours Logged' }
      ]
    });

    const records = data.teamData.map(member => ({
      userName: member.user_name,
      role: member.role,
      tasksCompleted: member.total_tasks_completed,
      storyPointsCompleted: member.total_points_completed,
      avgUtilization: (member.avg_utilization || 0).toFixed(1),
      totalHoursLogged: (member.total_hours_logged || 0).toFixed(1)
    }));

    await csvWriter.writeRecords(records);
    return filePath;
  }

  // ==================== UTILITY METHODS ====================

  /**
   * Add PDF header
   */
  addPDFHeader(doc, title) {
    doc.fontSize(20).text(title, { align: 'center' });
    doc.moveDown();
    doc.strokeColor('#000000').lineWidth(1);
    doc.moveTo(50, doc.y).lineTo(doc.page.width - 50, doc.y).stroke();
    doc.moveDown();
  }

  /**
   * Get file size
   */
  async getFileSize(filePath) {
    try {
      const stats = await fs.stat(filePath);
      return stats.size;
    } catch (error) {
      return 0;
    }
  }

  /**
   * Clean up old reports
   */
  async cleanupOldReports(maxAge = 7 * 24 * 60 * 60 * 1000) { // 7 days
    try {
      const files = await fs.readdir(this.reportsDir);
      const now = Date.now();
      
      for (const file of files) {
        const filePath = path.join(this.reportsDir, file);
        const stats = await fs.stat(filePath);
        
        if (now - stats.mtime.getTime() > maxAge) {
          await fs.unlink(filePath);
          logger.info(`Cleaned up old report: ${file}`);
        }
      }
    } catch (error) {
      logger.error('Failed to cleanup old reports:', error);
    }
  }

  /**
   * Health check
   */
  async healthCheck() {
    try {
      await fs.access(this.reportsDir);
      const files = await fs.readdir(this.reportsDir);
      
      return {
        status: 'healthy',
        reportsDirectory: this.reportsDir,
        reportCount: files.length
      };
    } catch (error) {
      return {
        status: 'error',
        message: error.message
      };
    }
  }
}

module.exports = new ReportGenerator();