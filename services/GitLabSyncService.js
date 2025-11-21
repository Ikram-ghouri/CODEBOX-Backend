const axios = require('axios');
const Project = require('../models/project');
const Task = require('../models/task');
const User = require('../models/user');
const { encrypt, decrypt } = require('../utils/crypto');
const { GITLAB_BASE_URL } = require('../config/gitlabConfig');

/**
 * Advanced GitLab Sync Service
 * Handles automatic synchronization between GitLab issues and Scrum tasks
 */
class GitLabSyncService {
  constructor() {
    this.syncMappings = new Map(); // Store issue-task mappings
    this.webhookQueue = []; // Queue for processing webhook events
  }

  /**
   * Initialize sync service with project configuration
   */
  async initialize(projectId, config = {}) {
    this.projectId = projectId;
    this.config = {
      autoSyncEnabled: config.autoSyncEnabled || true,
      syncDirection: config.syncDirection || 'bidirectional', // 'gitlab-to-scrum', 'scrum-to-gitlab', 'bidirectional'
      syncFrequency: config.syncFrequency || 300000, // 5 minutes
      syncOnWebhook: config.syncOnWebhook || true,
      ...config
    };

    if (this.config.autoSyncEnabled) {
      this.startPeriodicSync();
    }
  }

  /**
   * Start periodic synchronization
   */
  startPeriodicSync() {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
    }

    this.syncInterval = setInterval(async () => {
      try {
        await this.performFullSync();
      } catch (error) {
        console.error('[GITLAB-SYNC] Periodic sync failed:', error);
      }
    }, this.config.syncFrequency);
  }

  /**
   * Perform full synchronization between GitLab and Scrum system
   */
  async performFullSync() {
    console.log(`[GITLAB-SYNC] Starting full sync for project ${this.projectId}`);
    
    try {
      // Get project and token
      const project = await Project.findById(this.projectId);
      if (!project || !project.repository?.gitlab?.projectId) {
        throw new Error('Project not configured for GitLab sync');
      }

      const token = await this.getProjectToken(project);
      if (!token) {
        throw new Error('GitLab token not available');
      }

      // Sync GitLab issues to Scrum tasks
      if (['gitlab-to-scrum', 'bidirectional'].includes(this.config.syncDirection)) {
        await this.syncGitLabIssuesToTasks(project, token);
      }

      // Sync Scrum tasks to GitLab issues
      if (['scrum-to-gitlab', 'bidirectional'].includes(this.config.syncDirection)) {
        await this.syncTasksToGitLabIssues(project, token);
      }

      // Update sync metadata
      await this.updateSyncMetadata(project);

      console.log(`[GITLAB-SYNC] Full sync completed for project ${this.projectId}`);
      
    } catch (error) {
      console.error(`[GITLAB-SYNC] Full sync failed for project ${this.projectId}:`, error);
      throw error;
    }
  }

  /**
   * Sync GitLab issues to Scrum tasks
   */
  async syncGitLabIssuesToTasks(project, token) {
    const gitlabProjectId = project.repository.gitlab.projectId;
    
    // Fetch GitLab issues
    const issues = await this.fetchGitLabIssues(gitlabProjectId, token);
    
    for (const issue of issues) {
      try {
        await this.syncIssueToTask(issue, project);
      } catch (error) {
        console.error(`[GITLAB-SYNC] Failed to sync issue ${issue.id}:`, error);
      }
    }
  }

  /**
   * Sync individual GitLab issue to Scrum task
   */
  async syncIssueToTask(issue, project) {
    // Check if task already exists
    let task = await Task.findOne({
      project: project._id,
      'integrations.gitlab.issueId': issue.id
    });

    const taskData = {
      title: issue.title,
      description: issue.description,
      status: this.mapGitLabStateToTaskStatus(issue.state),
      priority: this.mapGitLabLabelsToPriority(issue.labels),
      assignedTo: await this.mapGitLabAssigneeToUser(issue.assignee),
      labels: issue.labels,
      integrations: {
        gitlab: {
          issueId: issue.id,
          issueIid: issue.iid,
          webUrl: issue.web_url,
          lastSynced: new Date(),
          state: issue.state
        }
      }
    };

    if (task) {
      // Update existing task
      Object.assign(task, taskData);
      task.integrations.gitlab.lastSynced = new Date();
      await task.save();
      console.log(`[GITLAB-SYNC] Updated task ${task._id} from GitLab issue ${issue.id}`);
    } else {
      // Create new task
      task = new Task({
        ...taskData,
        project: project._id,
        createdBy: project.createdBy,
        type: 'User Story' // Default type
      });
      await task.save();
      console.log(`[GITLAB-SYNC] Created task ${task._id} from GitLab issue ${issue.id}`);
    }

    return task;
  }

  /**
   * Sync Scrum tasks to GitLab issues
   */
  async syncTasksToGitLabIssues(project, token) {
    const gitlabProjectId = project.repository.gitlab.projectId;
    
    // Find tasks that need to be synced
    const tasks = await Task.find({
      project: project._id,
      'integrations.gitlab.syncEnabled': { $ne: false }
    });

    for (const task of tasks) {
      try {
        await this.syncTaskToGitLabIssue(task, gitlabProjectId, token);
      } catch (error) {
        console.error(`[GITLAB-SYNC] Failed to sync task ${task._id}:`, error);
      }
    }
  }

  /**
   * Sync individual Scrum task to GitLab issue
   */
  async syncTaskToGitLabIssue(task, gitlabProjectId, token) {
    const issueData = {
      title: task.title,
      description: this.formatTaskDescriptionForGitLab(task),
      state_event: this.mapTaskStatusToGitLabState(task.status),
      labels: this.mapTaskLabelsToGitLab(task.labels, task.priority),
      assignee_id: await this.mapUserToGitLabAssignee(task.assignedTo)
    };

    let issue;
    const existingIssueId = task.integrations?.gitlab?.issueId;

    if (existingIssueId) {
      // Update existing GitLab issue
      issue = await this.updateGitLabIssue(gitlabProjectId, existingIssueId, issueData, token);
      console.log(`[GITLAB-SYNC] Updated GitLab issue ${existingIssueId} from task ${task._id}`);
    } else {
      // Create new GitLab issue
      issue = await this.createGitLabIssue(gitlabProjectId, issueData, token);
      
      // Update task with GitLab integration data
      task.integrations = task.integrations || {};
      task.integrations.gitlab = {
        issueId: issue.id,
        issueIid: issue.iid,
        webUrl: issue.web_url,
        lastSynced: new Date(),
        syncEnabled: true
      };
      await task.save();
      
      console.log(`[GITLAB-SYNC] Created GitLab issue ${issue.id} from task ${task._id}`);
    }

    return issue;
  }

  /**
   * Process webhook event from GitLab
   */
  async processWebhookEvent(event) {
    if (!this.config.syncOnWebhook) {
      return;
    }

    console.log(`[GITLAB-SYNC] Processing webhook event: ${event.object_kind}`);

    try {
      switch (event.object_kind) {
        case 'issue':
          await this.handleIssueWebhook(event);
          break;
        case 'merge_request':
          await this.handleMergeRequestWebhook(event);
          break;
        case 'push':
          await this.handlePushWebhook(event);
          break;
        case 'pipeline':
          await this.handlePipelineWebhook(event);
          break;
        default:
          console.log(`[GITLAB-SYNC] Unhandled webhook event: ${event.object_kind}`);
      }
    } catch (error) {
      console.error(`[GITLAB-SYNC] Error processing webhook event:`, error);
    }
  }

  /**
   * Handle GitLab issue webhook events
   */
  async handleIssueWebhook(event) {
    const issue = event.object_attributes;
    const project = await Project.findOne({
      'repository.gitlab.projectId': event.project.id
    });

    if (!project) {
      console.log(`[GITLAB-SYNC] Project not found for GitLab project ${event.project.id}`);
      return;
    }

    // Update corresponding task
    const task = await Task.findOne({
      project: project._id,
      'integrations.gitlab.issueId': issue.id
    });

    if (task) {
      task.status = this.mapGitLabStateToTaskStatus(issue.state);
      task.integrations.gitlab.lastSynced = new Date();
      task.integrations.gitlab.state = issue.state;
      await task.save();
      
      console.log(`[GITLAB-SYNC] Updated task ${task._id} from issue webhook`);
    } else if (issue.action === 'open') {
      // Create new task for new issue
      await this.syncIssueToTask(issue, project);
    }
  }

  /**
   * Handle merge request webhook events
   */
  async handleMergeRequestWebhook(event) {
    const mr = event.object_attributes;
    
    // Extract linked task IDs from MR description/title
    const linkedTaskIds = this.extractTaskIdsFromText(mr.title + ' ' + mr.description);
    
    if (linkedTaskIds.length > 0) {
      for (const taskId of linkedTaskIds) {
        const task = await Task.findById(taskId);
        if (task) {
          // Update task based on MR state
          if (mr.state === 'merged' && mr.action === 'merge') {
            // Move task towards completion
            if (task.status === 'In Progress') {
              task.status = 'Review';
            } else if (task.status === 'Review') {
              task.status = 'Done';
            }
            await task.save();
            console.log(`[GITLAB-SYNC] Updated task ${task._id} status due to MR merge`);
          }
        }
      }
    }
  }

  /**
   * Handle push webhook events
   */
  async handlePushWebhook(event) {
    const commits = event.commits || [];
    
    for (const commit of commits) {
      const linkedTaskIds = this.extractTaskIdsFromText(commit.message);
      
      for (const taskId of linkedTaskIds) {
        const task = await Task.findById(taskId);
        if (task) {
          // Add commit info to task
          task.integrations = task.integrations || {};
          task.integrations.commits = task.integrations.commits || [];
          task.integrations.commits.push({
            id: commit.id,
            message: commit.message,
            author: commit.author.name,
            timestamp: commit.timestamp,
            url: commit.url
          });
          await task.save();
        }
      }
    }
  }

  /**
   * Utility methods
   */
  async fetchGitLabIssues(projectId, token) {
    const url = `${GITLAB_BASE_URL}/projects/${projectId}/issues?state=all&per_page=100`;
    const response = await axios.get(url, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    return response.data;
  }

  async createGitLabIssue(projectId, issueData, token) {
    const url = `${GITLAB_BASE_URL}/projects/${projectId}/issues`;
    const response = await axios.post(url, issueData, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    return response.data;
  }

  async updateGitLabIssue(projectId, issueId, issueData, token) {
    const url = `${GITLAB_BASE_URL}/projects/${projectId}/issues/${issueId}`;
    const response = await axios.put(url, issueData, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    return response.data;
  }

  mapGitLabStateToTaskStatus(state) {
    const stateMap = {
      'opened': 'To Do',
      'closed': 'Done',
      'reopened': 'In Progress'
    };
    return stateMap[state] || 'To Do';
  }

  mapTaskStatusToGitLabState(status) {
    const statusMap = {
      'To Do': null,
      'In Progress': 'reopen',
      'Review': null,
      'Done': 'close'
    };
    return statusMap[status];
  }

  mapGitLabLabelsToPriority(labels) {
    const priorityLabels = ['critical', 'high', 'medium', 'low'];
    for (const label of labels) {
      if (priorityLabels.includes(label.toLowerCase())) {
        return label.toLowerCase();
      }
    }
    return 'medium';
  }

  mapTaskLabelsToGitLab(taskLabels, priority) {
    const labels = taskLabels ? [...taskLabels] : [];
    if (priority && !labels.includes(priority)) {
      labels.push(priority);
    }
    return labels.join(',');
  }

  extractTaskIdsFromText(text) {
    const regex = /task[-_]?(\w+)/gi;
    const matches = [];
    let match;
    
    while ((match = regex.exec(text)) !== null) {
      matches.push(match[1]);
    }
    
    return matches;
  }

  formatTaskDescriptionForGitLab(task) {
    let description = task.description || '';
    
    // Add Scrum context
    description += `\n\n---\n**Scrum Context:**\n`;
    description += `- **Type:** ${task.type}\n`;
    description += `- **Story Points:** ${task.storyPoints || 'Not estimated'}\n`;
    description += `- **Sprint:** ${task.sprint || 'Backlog'}\n`;
    
    if (task.acceptanceCriteria && task.acceptanceCriteria.length > 0) {
      description += `\n**Acceptance Criteria:**\n`;
      task.acceptanceCriteria.forEach((criteria, index) => {
        description += `${index + 1}. ${criteria}\n`;
      });
    }
    
    return description;
  }

  async getProjectToken(project) {
    // Implementation depends on how tokens are stored
    return process.env.GITLAB_TOKEN; // Fallback to global token
  }

  async updateSyncMetadata(project) {
    project.integrations = project.integrations || {};
    project.integrations.gitlab = project.integrations.gitlab || {};
    project.integrations.gitlab.lastSync = new Date();
    project.integrations.gitlab.syncStatus = 'active';
    await project.save();
  }
}

module.exports = GitLabSyncService;