const BaseDataSource = require('./BaseDataSource');
const logger = require('../../../utils/logger');

/**
 * GitLab data source implementation
 */
class GitLabDataSource extends BaseDataSource {
  constructor(config) {
    super(config);
    this.baseUrl = config.config.baseUrl || 'https://gitlab.com';
    this.token = config.config.token;
    this.projectIds = config.config.projectIds || [];
    this.groupIds = config.config.groupIds || [];
    
    // GitLab API endpoints
    this.endpoints = {
      user: '/api/v4/user',
      projects: '/api/v4/projects',
      groupProjects: '/api/v4/groups/{id}/projects',
      issues: '/api/v4/projects/{id}/issues',
      mergeRequests: '/api/v4/projects/{id}/merge_requests',
      commits: '/api/v4/projects/{id}/repository/commits',
      milestones: '/api/v4/projects/{id}/milestones',
      releases: '/api/v4/projects/{id}/releases',
      pipelines: '/api/v4/projects/{id}/pipelines',
      members: '/api/v4/projects/{id}/members'
    };
  }

  async initialize() {
    try {
      if (!this.token) {
        throw new Error('GitLab token is required');
      }

      // Test connection
      const connectionTest = await this.testConnection();
      if (connectionTest.success) {
        this.status = 'active';
        logger.info(`GitLab data source initialized for user: ${connectionTest.user.username}`);
        
        // Auto-discover projects if none specified
        if (this.projectIds.length === 0) {
          await this.discoverProjects();
        }
      }
    } catch (error) {
      this.handleError(error, 'initialization');
      throw error;
    }
  }

  async testConnection() {
    try {
      const url = `${this.baseUrl}${this.endpoints.user}`;
      const user = await this.makeAuthenticatedRequest(url);
      
      return {
        success: true,
        user: {
          id: user.id,
          username: user.username,
          name: user.name,
          email: user.email,
          state: user.state,
          webUrl: user.web_url
        }
      };
    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }

  async fetchData() {
    try {
      await this.checkRateLimit();

      const data = {
        projects: await this.fetchProjects(),
        issues: await this.fetchAllIssues(),
        mergeRequests: await this.fetchAllMergeRequests(),
        commits: await this.fetchRecentCommits(),
        pipelines: await this.fetchRecentPipelines(),
        releases: await this.fetchAllReleases()
      };

      this.clearError();
      logger.debug(`Fetched GitLab data: ${data.projects.length} projects, ${data.issues.length} issues, ${data.mergeRequests.length} MRs`);
      
      return data;
    } catch (error) {
      this.handleError(error, 'data fetch');
      throw error;
    }
  }

  async discoverProjects() {
    try {
      let projects = [];
      
      // Fetch user projects
      const userProjectsUrl = `${this.baseUrl}${this.endpoints.projects}?membership=true&order_by=last_activity_at&sort=desc&per_page=50`;
      const userProjects = await this.makeAuthenticatedRequest(userProjectsUrl);
      projects.push(...userProjects);

      // Fetch group projects if group IDs are specified
      for (const groupId of this.groupIds) {
        try {
          const groupProjectsUrl = `${this.baseUrl}${this.endpoints.groupProjects.replace('{id}', groupId)}`;
          const groupProjects = await this.makeAuthenticatedRequest(groupProjectsUrl);
          projects.push(...groupProjects);
        } catch (error) {
          logger.warn(`Failed to fetch projects for group ${groupId}:`, error.message);
        }
      }

      // Remove duplicates and get IDs
      const uniqueProjects = projects.filter((project, index, self) => 
        index === self.findIndex(p => p.id === project.id)
      );

      this.projectIds = uniqueProjects.slice(0, 20).map(project => project.id); // Limit to 20 projects
      logger.info(`Auto-discovered ${this.projectIds.length} GitLab projects`);
    } catch (error) {
      logger.warn('Failed to auto-discover projects:', error.message);
    }
  }

  async fetchProjects() {
    const projects = [];
    
    for (const projectId of this.projectIds) {
      try {
        const url = `${this.baseUrl}${this.endpoints.projects}/${projectId}`;
        const projectData = await this.makeAuthenticatedRequest(url);
        
        projects.push(this.transformProject(projectData));
      } catch (error) {
        logger.warn(`Failed to fetch project ${projectId}:`, error.message);
      }
    }

    return projects;
  }

  async fetchAllIssues() {
    const allIssues = [];
    
    for (const projectId of this.projectIds) {
      try {
        const issues = await this.fetchIssues(projectId);
        allIssues.push(...issues);
      } catch (error) {
        logger.warn(`Failed to fetch issues for project ${projectId}:`, error.message);
      }
    }

    return allIssues;
  }

  async fetchIssues(projectId, updatedAfter = null) {
    try {
      const params = new URLSearchParams({
        state: 'all',
        per_page: 100,
        order_by: 'updated_at',
        sort: 'desc'
      });

      if (updatedAfter) {
        params.append('updated_after', updatedAfter.toISOString());
      }

      const url = `${this.baseUrl}${this.endpoints.issues.replace('{id}', projectId)}?${params}`;
      const issues = await this.makeAuthenticatedRequest(url);
      
      return issues.map(issue => this.transformIssue(issue, projectId));
    } catch (error) {
      logger.error(`Failed to fetch issues for project ${projectId}:`, error);
      throw error;
    }
  }

  async fetchAllMergeRequests() {
    const allMRs = [];
    
    for (const projectId of this.projectIds) {
      try {
        const mergeRequests = await this.fetchMergeRequests(projectId);
        allMRs.push(...mergeRequests);
      } catch (error) {
        logger.warn(`Failed to fetch merge requests for project ${projectId}:`, error.message);
      }
    }

    return allMRs;
  }

  async fetchMergeRequests(projectId) {
    try {
      const params = new URLSearchParams({
        state: 'all',
        per_page: 100,
        order_by: 'updated_at',
        sort: 'desc'
      });

      const url = `${this.baseUrl}${this.endpoints.mergeRequests.replace('{id}', projectId)}?${params}`;
      const mergeRequests = await this.makeAuthenticatedRequest(url);
      
      return mergeRequests.map(mr => this.transformMergeRequest(mr, projectId));
    } catch (error) {
      logger.error(`Failed to fetch merge requests for project ${projectId}:`, error);
      throw error;
    }
  }

  async fetchRecentCommits() {
    const allCommits = [];
    const since = new Date();
    since.setDate(since.getDate() - 30); // Last 30 days
    
    for (const projectId of this.projectIds) {
      try {
        const commits = await this.fetchCommits(projectId, since);
        allCommits.push(...commits);
      } catch (error) {
        logger.warn(`Failed to fetch commits for project ${projectId}:`, error.message);
      }
    }

    return allCommits;
  }

  async fetchCommits(projectId, since = null) {
    try {
      const params = new URLSearchParams({
        per_page: 100,
        order: 'default'
      });

      if (since) {
        params.append('since', since.toISOString());
      }

      const url = `${this.baseUrl}${this.endpoints.commits.replace('{id}', projectId)}?${params}`;
      const commits = await this.makeAuthenticatedRequest(url);
      
      return commits.map(commit => this.transformCommit(commit, projectId));
    } catch (error) {
      logger.error(`Failed to fetch commits for project ${projectId}:`, error);
      throw error;
    }
  }

  async fetchRecentPipelines() {
    const allPipelines = [];
    
    for (const projectId of this.projectIds) {
      try {
        const pipelines = await this.fetchPipelines(projectId);
        allPipelines.push(...pipelines);
      } catch (error) {
        logger.warn(`Failed to fetch pipelines for project ${projectId}:`, error.message);
      }
    }

    return allPipelines;
  }

  async fetchPipelines(projectId) {
    try {
      const params = new URLSearchParams({
        per_page: 50,
        order_by: 'updated_at',
        sort: 'desc'
      });

      const url = `${this.baseUrl}${this.endpoints.pipelines.replace('{id}', projectId)}?${params}`;
      const pipelines = await this.makeAuthenticatedRequest(url);
      
      return pipelines.map(pipeline => this.transformPipeline(pipeline, projectId));
    } catch (error) {
      logger.error(`Failed to fetch pipelines for project ${projectId}:`, error);
      throw error;
    }
  }

  async fetchAllReleases() {
    const allReleases = [];
    
    for (const projectId of this.projectIds) {
      try {
        const releases = await this.fetchReleases(projectId);
        allReleases.push(...releases);
      } catch (error) {
        logger.warn(`Failed to fetch releases for project ${projectId}:`, error.message);
      }
    }

    return allReleases;
  }

  async fetchReleases(projectId) {
    try {
      const url = `${this.baseUrl}${this.endpoints.releases.replace('{id}', projectId)}`;
      const releases = await this.makeAuthenticatedRequest(url);
      
      return releases.map(release => this.transformRelease(release, projectId));
    } catch (error) {
      logger.error(`Failed to fetch releases for project ${projectId}:`, error);
      throw error;
    }
  }

  transformProject(project) {
    return {
      id: project.id,
      name: project.name,
      nameWithNamespace: project.name_with_namespace,
      path: project.path,
      pathWithNamespace: project.path_with_namespace,
      description: project.description,
      defaultBranch: project.default_branch,
      visibility: project.visibility,
      archived: project.archived,
      issuesEnabled: project.issues_enabled,
      mergeRequestsEnabled: project.merge_requests_enabled,
      wikiEnabled: project.wiki_enabled,
      jobsEnabled: project.jobs_enabled,
      snippetsEnabled: project.snippets_enabled,
      createdAt: project.created_at,
      lastActivityAt: project.last_activity_at,
      namespace: {
        id: project.namespace.id,
        name: project.namespace.name,
        path: project.namespace.path,
        kind: project.namespace.kind
      },
      owner: project.owner ? {
        id: project.owner.id,
        username: project.owner.username,
        name: project.owner.name
      } : null,
      starCount: project.star_count,
      forksCount: project.forks_count,
      openIssuesCount: project.open_issues_count,
      topics: project.topics || [],
      webUrl: project.web_url,
      repositoryUrl: project.http_url_to_repo,
      sshUrl: project.ssh_url_to_repo
    };
  }

  transformIssue(issue, projectId) {
    return {
      id: issue.id,
      iid: issue.iid,
      projectId: projectId,
      title: issue.title,
      description: issue.description,
      state: issue.state,
      createdAt: issue.created_at,
      updatedAt: issue.updated_at,
      closedAt: issue.closed_at,
      dueDate: issue.due_date,
      confidential: issue.confidential,
      discussionLocked: issue.discussion_locked,
      webUrl: issue.web_url,
      author: {
        id: issue.author.id,
        username: issue.author.username,
        name: issue.author.name
      },
      assignees: issue.assignees.map(assignee => ({
        id: assignee.id,
        username: assignee.username,
        name: assignee.name
      })),
      assignee: issue.assignee ? {
        id: issue.assignee.id,
        username: issue.assignee.username,
        name: issue.assignee.name
      } : null,
      labels: issue.labels || [],
      milestone: issue.milestone ? {
        id: issue.milestone.id,
        title: issue.milestone.title,
        description: issue.milestone.description,
        state: issue.milestone.state,
        dueDate: issue.milestone.due_date,
        webUrl: issue.milestone.web_url
      } : null,
      timeStats: {
        timeEstimate: issue.time_stats.time_estimate,
        totalTimeSpent: issue.time_stats.total_time_spent,
        humanTimeEstimate: issue.time_stats.human_time_estimate,
        humanTotalTimeSpent: issue.time_stats.human_total_time_spent
      },
      weight: issue.weight,
      userNotesCount: issue.user_notes_count,
      upvotes: issue.upvotes,
      downvotes: issue.downvotes,
      mergeRequestsCount: issue.merge_requests_count
    };
  }

  transformMergeRequest(mr, projectId) {
    return {
      id: mr.id,
      iid: mr.iid,
      projectId: projectId,
      title: mr.title,
      description: mr.description,
      state: mr.state,
      mergedBy: mr.merged_by ? {
        id: mr.merged_by.id,
        username: mr.merged_by.username,
        name: mr.merged_by.name
      } : null,
      mergeUser: mr.merge_user ? {
        id: mr.merge_user.id,
        username: mr.merge_user.username,
        name: mr.merge_user.name
      } : null,
      mergedAt: mr.merged_at,
      closedBy: mr.closed_by ? {
        id: mr.closed_by.id,
        username: mr.closed_by.username,
        name: mr.closed_by.name
      } : null,
      closedAt: mr.closed_at,
      createdAt: mr.created_at,
      updatedAt: mr.updated_at,
      targetBranch: mr.target_branch,
      sourceBranch: mr.source_branch,
      upvotes: mr.upvotes,
      downvotes: mr.downvotes,
      author: {
        id: mr.author.id,
        username: mr.author.username,
        name: mr.author.name
      },
      assignees: mr.assignees.map(assignee => ({
        id: assignee.id,
        username: assignee.username,
        name: assignee.name
      })),
      assignee: mr.assignee ? {
        id: mr.assignee.id,
        username: mr.assignee.username,
        name: mr.assignee.name
      } : null,
      reviewers: mr.reviewers ? mr.reviewers.map(reviewer => ({
        id: reviewer.id,
        username: reviewer.username,
        name: reviewer.name
      })) : [],
      labels: mr.labels || [],
      milestone: mr.milestone ? {
        id: mr.milestone.id,
        title: mr.milestone.title,
        state: mr.milestone.state,
        dueDate: mr.milestone.due_date
      } : null,
      workInProgress: mr.work_in_progress,
      draft: mr.draft,
      mergeable: mr.mergeable,
      canBeMerged: mr.merge_status === 'can_be_merged',
      mergeStatus: mr.merge_status,
      sha: mr.sha,
      mergeCommitSha: mr.merge_commit_sha,
      squashCommitSha: mr.squash_commit_sha,
      userNotesCount: mr.user_notes_count,
      changesCount: mr.changes_count,
      shouldRemoveSourceBranch: mr.should_remove_source_branch,
      forceRemoveSourceBranch: mr.force_remove_source_branch,
      allowCollaboration: mr.allow_collaboration,
      webUrl: mr.web_url,
      timeStats: {
        timeEstimate: mr.time_stats.time_estimate,
        totalTimeSpent: mr.time_stats.total_time_spent,
        humanTimeEstimate: mr.time_stats.human_time_estimate,
        humanTotalTimeSpent: mr.time_stats.human_total_time_spent
      }
    };
  }

  transformCommit(commit, projectId) {
    return {
      id: commit.id,
      shortId: commit.short_id,
      projectId: projectId,
      title: commit.title,
      message: commit.message,
      authorName: commit.author_name,
      authorEmail: commit.author_email,
      authoredDate: commit.authored_date,
      committerName: commit.committer_name,
      committerEmail: commit.committer_email,
      committedDate: commit.committed_date,
      createdAt: commit.created_at,
      parentIds: commit.parent_ids,
      webUrl: commit.web_url,
      stats: commit.stats ? {
        additions: commit.stats.additions,
        deletions: commit.stats.deletions,
        total: commit.stats.total
      } : null
    };
  }

  transformPipeline(pipeline, projectId) {
    return {
      id: pipeline.id,
      projectId: projectId,
      status: pipeline.status,
      ref: pipeline.ref,
      sha: pipeline.sha,
      beforeSha: pipeline.before_sha,
      tag: pipeline.tag,
      yamlErrors: pipeline.yaml_errors,
      user: pipeline.user ? {
        id: pipeline.user.id,
        username: pipeline.user.username,
        name: pipeline.user.name
      } : null,
      createdAt: pipeline.created_at,
      updatedAt: pipeline.updated_at,
      startedAt: pipeline.started_at,
      finishedAt: pipeline.finished_at,
      committedAt: pipeline.committed_at,
      duration: pipeline.duration,
      queuedDuration: pipeline.queued_duration,
      coverage: pipeline.coverage,
      webUrl: pipeline.web_url
    };
  }

  transformRelease(release, projectId) {
    return {
      tagName: release.tag_name,
      description: release.description,
      name: release.name,
      projectId: projectId,
      createdAt: release.created_at,
      releasedAt: release.released_at,
      upcomingRelease: release.upcoming_release,
      author: release.author ? {
        id: release.author.id,
        username: release.author.username,
        name: release.author.name
      } : null,
      commit: release.commit ? {
        id: release.commit.id,
        shortId: release.commit.short_id,
        title: release.commit.title,
        authorName: release.commit.author_name,
        authorEmail: release.commit.author_email,
        authoredDate: release.commit.authored_date,
        committedDate: release.commit.committed_date,
        webUrl: release.commit.web_url
      } : null,
      milestones: release.milestones ? release.milestones.map(milestone => ({
        id: milestone.id,
        title: milestone.title,
        description: milestone.description,
        state: milestone.state,
        webUrl: milestone.web_url
      })) : [],
      evidences: release.evidences ? release.evidences.map(evidence => ({
        sha: evidence.sha,
        filepath: evidence.filepath,
        collectedAt: evidence.collected_at
      })) : [],
      links: release._links || {},
      assets: release.assets || {}
    };
  }

  async makeAuthenticatedRequest(url, options = {}) {
    return await this.makeRequest(url, {
      ...options,
      headers: {
        'Authorization': `Bearer ${this.token}`,
        'Content-Type': 'application/json',
        ...options.headers
      }
    });
  }
}

module.exports = GitLabDataSource;