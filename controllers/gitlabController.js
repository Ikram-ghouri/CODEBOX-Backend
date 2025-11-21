const axios = require('axios');
const Project = require('../models/project');
const User = require('../models/user');
const { encrypt, decrypt } = require('../utils/crypto');
const { GITLAB_BASE_URL, GITLAB_TIMEOUT, GITLAB_MAX_RETRIES } = require('../config/gitlabConfig');

/**
 * Get GitLab access token for user
 * @param {Object} user - User object
 * @returns {string} GitLab token
 */
const TOKEN_MODE = process.env.GITLAB_TOKEN_MODE || 'mixed'; // 'global-only' | 'mixed'

// Normalize token values (strip accidental surrounding angle brackets)
const normalizeToken = (t) => {
  if (!t || typeof t !== 'string') return t;
  if (t.startsWith('<') && t.endsWith('>')) return t.slice(1, -1);
  return t.trim();
};

const getGitLabToken = async (user, req) => {
  // If global-only, always use server env token and ignore client-provided or stored tokens
  if (TOKEN_MODE === 'global-only') {
    return normalizeToken(process.env.GITLAB_TOKEN);
  }

  // Mixed mode: allow explicit query token -> stored encrypted token -> env fallback
  if (req?.query?.token) return normalizeToken(req.query.token);

  try {
    const u = await User.findById(user.id).select('+integrations.gitlab.tokenEnc integrations');
    const enc = u?.integrations?.gitlab?.tokenEnc;
    if (enc) {
      const token = decrypt(enc);
      if (token) return token;
    }
  } catch (e) {
    // ignore and fallback
  }
  return normalizeToken(process.env.GITLAB_TOKEN);
};

/**
 * Make authenticated request to GitLab API
 * @param {string} endpoint - API endpoint
 * @param {string} token - Access token
 * @param {Object} options - Additional axios options
 * @returns {Promise} API response
 */
const gitlabRequest = async (endpoint, token, options = {}) => {
  const url = `${GITLAB_BASE_URL}${endpoint}`;
  const headers = { 'Content-Type': 'application/json' };
  const isPat = typeof token === 'string' && /^glpat-/.test(token);
  const forceType = (process.env.GITLAB_TOKEN_TYPE || '').toLowerCase(); // optional override: 'pat' | 'oauth'
  if (forceType === 'pat' || isPat) {
    headers['PRIVATE-TOKEN'] = token;
  } else {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const config = { headers, timeout: GITLAB_TIMEOUT, ...options };

  try {
    const response = await axios.get(url, config);
    return response.data;
  } catch (error) {
    const status = error?.response?.status;
    console.error('[GITLAB] API request failed:', status || '', error.message);
    const err = new Error(`GitLab API request failed: ${error.message}`);
    if (status) err.status = status;
    throw err;
  }
};


exports.getUserProjects = async (req, res) => {
  try {
  const user = req.user;
  const token = await getGitLabToken(user, req);

    if (!token) {
      return res.status(400).json({
        success: false,
        message: 'GitLab token not configured. Please set up GitLab integration.'
      });
    }

    // Get user's GitLab projects
    const projects = await gitlabRequest('/projects?membership=true&per_page=100', token);

    // Format response
    const formattedProjects = projects.map(project => ({
      id: project.id,
      name: project.name,
      path: project.path,
      description: project.description,
      web_url: project.web_url,
      visibility: project.visibility,
      created_at: project.created_at,
      last_activity_at: project.last_activity_at,
      star_count: project.star_count,
      forks_count: project.forks_count,
      namespace: {
        name: project.namespace?.name,
        path: project.namespace?.path
      }
    }));

    res.json({
      success: true,
      projects: formattedProjects,
      total: formattedProjects.length
    });

  } catch (error) {
    console.error('[GITLAB] Error fetching user projects:', error);
    const status = error?.status;
    const msg = status === 401
      ? 'GitLab token invalid or missing scope (need read_api or api).'
      : 'Failed to fetch GitLab projects';
    res.status(status || 500).json({
      success: false,
      message: msg,
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Get commits for a specific GitLab project
 */
exports.getProjectCommits = async (req, res) => {
  try {
    // projectId may be provided as a URL param or as a query parameter
    const projectId = req.params?.projectId || req.query?.projectId || req.body?.projectId;
    const { branch = 'main', since, until, per_page = 50 } = req.query;
  const user = req.user;
  const token = await getGitLabToken(user, req);

    if (!token) {
      return res.status(400).json({
        success: false,
        message: 'GitLab token not configured. Please set up GitLab integration.'
      });
    }

    if (!projectId) {
      return res.status(400).json({
        success: false,
        message: 'Project ID is required'
      });
    }

    // Build query parameters
    const params = new URLSearchParams({
      ref_name: branch,
      per_page: Math.min(parseInt(per_page), 100)
    });

    if (since) params.append('since', since);
    if (until) params.append('until', until);

    const endpoint = `/projects/${encodeURIComponent(projectId)}/repository/commits?${params}`;
    const commits = await gitlabRequest(endpoint, token);

    // Format response
    const formattedCommits = commits.map(commit => ({
      id: commit.id,
      short_id: commit.short_id,
      title: commit.title,
      message: commit.message,
      author_name: commit.author_name,
      author_email: commit.author_email,
      authored_date: commit.authored_date,
      committed_date: commit.committed_date,
      web_url: commit.web_url,
      stats: commit.stats
    }));

    res.json({
      success: true,
      commits: formattedCommits,
      total: formattedCommits.length,
      projectId,
      branch
    });

  } catch (error) {
    console.error('[GITLAB] Error fetching project commits:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch project commits',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Get branches for a specific GitLab project
 */
exports.getProjectBranches = async (req, res) => {
  try {
    const projectId = req.params?.projectId || req.query?.projectId || req.body?.projectId;
  const user = req.user;
  const token = await getGitLabToken(user, req);

    if (!token) return res.status(400).json({ success: false, message: 'GitLab token not configured.' });
    if (!projectId) return res.status(400).json({ success: false, message: 'Project ID is required' });

    const endpoint = `/projects/${encodeURIComponent(projectId)}/repository/branches?per_page=100`;
    const branches = await gitlabRequest(endpoint, token);

    const formatted = branches.map(b => ({
      name: b.name,
      merged: !!b.merged,
      protected: !!b.protected,
      commit: b.commit && { id: b.commit.id, short_id: b.commit.short_id, message: b.commit.message }
    }));

    res.json({ success: true, branches: formatted, total: formatted.length, projectId });
  } catch (error) {
    console.error('[GITLAB] Error fetching project branches:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch project branches', error: process.env.NODE_ENV === 'development' ? error.message : undefined });
  }
};

/**
 * Get merge requests for a specific GitLab project
 */
exports.getProjectMergeRequests = async (req, res) => {
  try {
    const projectId = req.params?.projectId || req.query?.projectId || req.body?.projectId;
    const { state = 'all', per_page = 50 } = req.query;
  const user = req.user;
  const token = getGitLabToken(user, req);

    if (!token) return res.status(400).json({ success: false, message: 'GitLab token not configured.' });
    if (!projectId) return res.status(400).json({ success: false, message: 'Project ID is required' });

    const params = new URLSearchParams({ per_page: Math.min(parseInt(per_page), 100), state });
    const endpoint = `/projects/${encodeURIComponent(projectId)}/merge_requests?${params}`;
    const mrs = await gitlabRequest(endpoint, token);

    const formatted = mrs.map(m => ({
      id: m.id,
      iid: m.iid,
      title: m.title,
      description: m.description,
      state: m.state,
      author: m.author && { id: m.author.id, name: m.author.name, username: m.author.username },
      created_at: m.created_at,
      updated_at: m.updated_at,
      web_url: m.web_url
    }));

    res.json({ success: true, mergeRequests: formatted, total: formatted.length, projectId });
  } catch (error) {
    console.error('[GITLAB] Error fetching merge requests:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch merge requests', error: process.env.NODE_ENV === 'development' ? error.message : undefined });
  }
};

/**
 * Get GitLab integration status and statistics
 */
exports.getIntegrationStatus = async (req, res) => {
  try {
    const user = req.user;
    const token = await getGitLabToken(user, req);
    const { projectId } = req.params;

    if (!token) {
      return res.status(400).json({
        success: false,
        message: 'GitLab token not configured. Please set up GitLab integration.'
      });
    }

    // Get project details
    const project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({
        success: false,
        message: 'Project not found'
      });
    }

    // Get GitLab projects for this user
    const gitlabProjects = await gitlabRequest('/projects?membership=true&per_page=100', token);
    
    // Get sync statistics
    const syncedTasks = await Task.countDocuments({
      project: projectId,
      'integrations.gitlab.issueId': { $exists: true }
    });

    const totalTasks = await Task.countDocuments({ project: projectId });

    const stats = {
      connectionStatus: {
        connected: true,
        baseUrl: GITLAB_BASE_URL.replace('/api/v4', ''),
        username: user.username,
        lastSync: project.integrations?.gitlab?.lastSync || null,
        autoSyncEnabled: project.integrations?.gitlab?.autoSync || false,
        webhooksConfigured: project.integrations?.gitlab?.webhooks || false
      },
      syncStats: {
        totalProjects: gitlabProjects.length,
        connectedProjects: gitlabProjects.filter(p => 
          project.integrations?.gitlab?.connectedProjects?.includes(p.id)
        ).length,
        totalTasks,
        syncedTasks,
        syncCoverage: totalTasks > 0 ? Math.round((syncedTasks / totalTasks) * 100) : 0,
        lastFullSync: project.integrations?.gitlab?.lastFullSync || null,
        pendingSyncActions: 0 // Calculate based on outdated syncs
      },
      projects: gitlabProjects.slice(0, 10).map(project => ({
        id: project.id,
        name: project.name,
        path: project.path,
        description: project.description,
        visibility: project.visibility,
        issuesCount: project.open_issues_count,
        lastActivity: project.last_activity_at,
        webUrl: project.web_url
      }))
    };

    res.json({
      success: true,
      data: stats
    });

  } catch (error) {
    console.error('[GITLAB] Error fetching integration status:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch integration status',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Get synced issues and their corresponding tasks
 */
exports.getSyncedIssues = async (req, res) => {
  try {
    const { projectId } = req.params;
    const user = req.user;
    const token = await getGitLabToken(user, req);

    if (!token) {
      return res.status(400).json({
        success: false,
        message: 'GitLab token not configured'
      });
    }

    // Get tasks with GitLab integration
    const tasks = await Task.find({
      project: projectId,
      'integrations.gitlab.issueId': { $exists: true }
    }).populate('assignedTo', 'username name');

    const syncedIssues = [];

    for (const task of tasks) {
      const gitlab = task.integrations.gitlab;
      syncedIssues.push({
        id: `issue-${gitlab.issueId}`,
        gitlabId: gitlab.issueId,
        title: task.title,
        state: gitlab.state || 'opened',
        assignee: task.assignedTo?.username || 'unassigned',
        labels: task.labels || [],
        milestone: task.sprint || null,
        scrumTaskId: task._id,
        scrumTaskStatus: task.status,
        lastSynced: gitlab.lastSynced,
        webUrl: gitlab.webUrl
      });
    }

    res.json({
      success: true,
      syncedIssues,
      total: syncedIssues.length
    });

  } catch (error) {
    console.error('[GITLAB] Error fetching synced issues:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch synced issues',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Trigger manual sync between GitLab and Scrum system
 */
exports.triggerSync = async (req, res) => {
  try {
    const { projectId } = req.body;
    const { syncType = 'full' } = req.body; // 'full', 'issues-only', 'tasks-only'
    
    const user = req.user;
    const token = await getGitLabToken(user, req);

    if (!token) {
      return res.status(400).json({
        success: false,
        message: 'GitLab token not configured'
      });
    }

    if (!projectId) {
      return res.status(400).json({
        success: false,
        message: 'Project ID is required'
      });
    }

    // Initialize sync service
    const GitLabSyncService = require('../services/GitLabSyncService');
    const syncService = new GitLabSyncService();
    
    await syncService.initialize(projectId, {
      autoSyncEnabled: false, // Manual trigger
      syncDirection: 'bidirectional'
    });

    // Perform sync based on type
    await syncService.performFullSync();

    // Update project sync metadata
    const project = await Project.findById(projectId);
    project.integrations = project.integrations || {};
    project.integrations.gitlab = project.integrations.gitlab || {};
    project.integrations.gitlab.lastSync = new Date();
    project.integrations.gitlab.lastSyncType = syncType;
    await project.save();

    res.json({
      success: true,
      message: `${syncType} sync completed successfully`,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('[GITLAB] Error triggering sync:', error);
    res.status(500).json({
      success: false,
      message: 'Sync failed',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Configure GitLab integration settings for a project
 */
exports.configureIntegration = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { gitlabProjectIds, autoSync, syncDirection, webhooks } = req.body;

    const project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({
        success: false,
        message: 'Project not found'
      });
    }

    // Update integration settings
    project.integrations = project.integrations || {};
    project.integrations.gitlab = {
      ...project.integrations.gitlab,
      connectedProjects: gitlabProjectIds,
      autoSync: autoSync !== undefined ? autoSync : false,
      syncDirection: syncDirection || 'bidirectional',
      webhooks: webhooks !== undefined ? webhooks : false,
      configuredAt: new Date(),
      configuredBy: req.user.id
    };

    await project.save();

    // Initialize sync service if auto-sync is enabled
    if (autoSync) {
      const GitLabSyncService = require('../services/GitLabSyncService');
      const syncService = new GitLabSyncService();
      await syncService.initialize(projectId, {
        autoSyncEnabled: true,
        syncDirection
      });
    }

    res.json({
      success: true,
      message: 'GitLab integration configured successfully',
      config: project.integrations.gitlab
    });

  } catch (error) {
    console.error('[GITLAB] Error configuring integration:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to configure integration',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Sync GitLab project to local system
 */
exports.syncGitlabProject = async (req, res) => {
  try {
    const { projectId } = req.body;
  const user = req.user;
  const token = await getGitLabToken(user, req);

    if (!token) {
      return res.status(400).json({
        success: false,
        message: 'GitLab token not configured. Please set up GitLab integration.'
      });
    }

    if (!projectId) {
      return res.status(400).json({
        success: false,
        message: 'Project ID is required'
      });
    }

    // Get project details from GitLab
    const gitlabProject = await gitlabRequest(`/projects/${encodeURIComponent(projectId)}`, token);

    // Check if project already exists locally for this user (by repo URL and creator)
    let localProject = await Project.findOne({
      'repository.url': gitlabProject.web_url,
      createdBy: user.id
    });

    if (localProject) {
      // Update existing project
      localProject.title = gitlabProject.name;
      localProject.description = gitlabProject.description || localProject.description;
      localProject.repository = {
        type: 'gitlab',
        url: gitlabProject.web_url,
        branch: gitlabProject.default_branch || 'main'
      };

      await localProject.save();

      res.json({
        success: true,
        message: 'GitLab project updated successfully',
        project: localProject,
        action: 'updated'
      });
    } else {
      // Create new project
      const newProject = new Project({
        title: gitlabProject.name,
        description: gitlabProject.description || `GitLab project: ${gitlabProject.name}`,
        teamLead: user.id,
        createdBy: user.id,
        createdByUserCode: (user.userCode || user.username || '').toLowerCase(),
        status: 'planning',
        repository: {
          type: 'gitlab',
          url: gitlabProject.web_url,
          branch: gitlabProject.default_branch || 'main'
        },
        category: 'web', // Default category
        visibility: gitlabProject.visibility === 'public' ? 'public' : 'private'
      });

      await newProject.save();

  // Populate teamLead info
  await newProject.populate('teamLead', 'name email');

      res.status(201).json({
        success: true,
        message: 'GitLab project synced successfully',
        project: newProject,
        action: 'created'
      });
    }

  } catch (error) {
    console.error('[GITLAB] Error syncing project:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to sync GitLab project',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

module.exports = exports;
 
/**
 * Store GitLab token for current user (encrypted)
 */
exports.setGitlabToken = async (req, res) => {
  if (TOKEN_MODE === 'global-only') {
    return res.status(403).json({ success: false, message: 'Server is configured for global-only GitLab token. Per-user tokens are disabled.' });
  }
  try {
    const { token, username } = req.body || {};
    if (!token || typeof token !== 'string' || token.length < 10) {
      return res.status(400).json({ success: false, message: 'A valid GitLab personal access token is required.' });
    }

    const user = await User.findById(req.user.id).select('+integrations.gitlab.tokenEnc');
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    user.integrations = user.integrations || {};
    user.integrations.gitlab = user.integrations.gitlab || {};
    user.integrations.gitlab.tokenEnc = encrypt(token);
    if (username) user.integrations.gitlab.username = username;
    user.integrations.gitlab.tokenUpdatedAt = new Date();

    await user.save();

    res.json({ success: true, message: 'GitLab token saved securely.' });
  } catch (error) {
    console.error('[GITLAB] Error saving token:', error);
    res.status(500).json({ success: false, message: 'Failed to save GitLab token' });
  }
};

/**
 * Check if GitLab token is configured (no secret leakage)
 */
exports.getGitlabTokenStatus = async (req, res) => {
  try {
    if (TOKEN_MODE === 'global-only') {
      const configured = !!process.env.GITLAB_TOKEN;
      return res.json({ success: true, configured, mode: 'global-only' });
    }
    const user = await User.findById(req.user.id).select('+integrations.gitlab.tokenEnc integrations');
    const configured = !!(user?.integrations?.gitlab?.tokenEnc);
    const username = user?.integrations?.gitlab?.username || null;
    const updatedAt = user?.integrations?.gitlab?.tokenUpdatedAt || null;
    res.json({ success: true, configured, username, updatedAt });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch token status' });
  }
};
