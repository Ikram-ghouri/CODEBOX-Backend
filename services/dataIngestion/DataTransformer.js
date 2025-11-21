const logger = require('../../utils/logger');

/**
 * Data transformation service for normalizing data from different sources
 */
class DataTransformer {
  constructor() {
    this.transformers = new Map();
    this.transformationCache = new Map();
    this.transformationStats = {
      totalTransformations: 0,
      successfulTransformations: 0,
      failedTransformations: 0,
      cacheHits: 0,
      averageTransformationTime: 0
    };
  }

  async initialize() {
    this.registerDefaultTransformers();
    logger.info('Data Transformer initialized');
  }

  /**
   * Register default transformers for supported data sources
   */
  registerDefaultTransformers() {
    this.registerTransformer('jira', this.transformJiraData.bind(this));
    this.registerTransformer('github', this.transformGitHubData.bind(this));
    this.registerTransformer('gitlab', this.transformGitLabData.bind(this));
    logger.debug('Registered default data transformers');
  }

  /**
   * Register a custom transformer for a data source type
   */
  registerTransformer(dataSourceType, transformerFunction) {
    this.transformers.set(dataSourceType, transformerFunction);
    logger.debug(`Registered transformer for ${dataSourceType}`);
  }

  /**
   * Transform data from a specific data source
   */
  async transform(dataSourceId, data) {
    const startTime = Date.now();
    
    try {
      // Generate cache key
      const cacheKey = this.generateCacheKey(dataSourceId, data);
      
      // Check cache first
      if (this.transformationCache.has(cacheKey)) {
        this.transformationStats.cacheHits++;
        return this.transformationCache.get(cacheKey);
      }

      const dataSourceType = this.getDataSourceType(dataSourceId);
      const transformer = this.transformers.get(dataSourceType);

      if (!transformer) {
        logger.warn(`No transformer found for data source type: ${dataSourceType}, using default transformation`);
        return this.defaultTransformation(data);
      }

      const transformedData = await transformer(data, dataSourceId);
      
      // Cache the result
      this.cacheTransformationResult(cacheKey, transformedData);

      // Update statistics
      const transformationTime = Date.now() - startTime;
      this.updateTransformationStats(true, transformationTime);

      logger.debug(`Transformed data for ${dataSourceId}: ${Array.isArray(transformedData) ? transformedData.length : 1} items in ${transformationTime}ms`);
      return transformedData;
    } catch (error) {
      this.updateTransformationStats(false, Date.now() - startTime);
      logger.error(`Data transformation failed for ${dataSourceId}:`, error);
      throw error;
    }
  }

  /**
   * Transform Jira data to normalized format
   */
  async transformJiraData(data, dataSourceId) {
    if (!data) return [];

    const transformedData = {
      issues: [],
      projects: [],
      sprints: [],
      metadata: {
        sourceType: 'jira',
        dataSourceId,
        transformedAt: new Date(),
        recordCounts: {}
      }
    };

    // Transform issues
    if (data.issues && Array.isArray(data.issues)) {
      transformedData.issues = data.issues.map(issue => this.normalizeJiraIssue(issue));
      transformedData.metadata.recordCounts.issues = transformedData.issues.length;
    }

    // Transform projects
    if (data.projects && Array.isArray(data.projects)) {
      transformedData.projects = data.projects.map(project => this.normalizeJiraProject(project));
      transformedData.metadata.recordCounts.projects = transformedData.projects.length;
    }

    // Transform sprints
    if (data.sprints && Array.isArray(data.sprints)) {
      transformedData.sprints = data.sprints.map(sprint => this.normalizeJiraSprint(sprint));
      transformedData.metadata.recordCounts.sprints = transformedData.sprints.length;
    }

    return transformedData;
  }

  /**
   * Normalize Jira issue to standard format
   */
  normalizeJiraIssue(issue) {
    return {
      id: issue.id,
      externalId: issue.key,
      title: issue.summary,
      description: issue.description,
      type: 'issue',
      status: issue.status?.name || 'Unknown',
      statusCategory: issue.status?.categoryName || 'Unknown',
      priority: issue.priority?.name || 'Medium',
      assignee: issue.assignee ? {
        id: issue.assignee.accountId,
        name: issue.assignee.displayName,
        email: issue.assignee.emailAddress
      } : null,
      reporter: issue.reporter ? {
        id: issue.reporter.accountId,
        name: issue.reporter.displayName,
        email: issue.reporter.emailAddress
      } : null,
      project: issue.project ? {
        id: issue.project.id,
        key: issue.project.key,
        name: issue.project.name
      } : null,
      labels: issue.components?.map(c => c.name) || [],
      storyPoints: issue.storyPoints,
      timeTracking: {
        originalEstimate: issue.timeTracking?.originalEstimateSeconds || 0,
        remainingEstimate: issue.timeTracking?.remainingEstimateSeconds || 0,
        timeSpent: issue.timeTracking?.timeSpentSeconds || 0
      },
      sprints: issue.sprints?.map(sprint => ({
        id: sprint.id,
        name: sprint.name,
        state: sprint.state
      })) || [],
      createdAt: new Date(issue.created),
      updatedAt: new Date(issue.updated),
      resolvedAt: issue.resolutionDate ? new Date(issue.resolutionDate) : null,
      source: 'jira',
      rawData: issue
    };
  }

  /**
   * Normalize Jira project to standard format
   */
  normalizeJiraProject(project) {
    return {
      id: project.id,
      key: project.key,
      name: project.name,
      description: project.description,
      type: 'project',
      lead: project.lead ? {
        id: project.lead.accountId,
        name: project.lead.displayName,
        email: project.lead.emailAddress
      } : null,
      projectType: project.projectTypeKey,
      source: 'jira',
      rawData: project
    };
  }

  /**
   * Normalize Jira sprint to standard format
   */
  normalizeJiraSprint(sprint) {
    return {
      id: sprint.id,
      name: sprint.name,
      state: sprint.state,
      boardId: sprint.boardId,
      boardName: sprint.boardName,
      startDate: sprint.startDate ? new Date(sprint.startDate) : null,
      endDate: sprint.endDate ? new Date(sprint.endDate) : null,
      completeDate: sprint.completeDate ? new Date(sprint.completeDate) : null,
      goal: sprint.goal,
      source: 'jira',
      rawData: sprint
    };
  }

  /**
   * Transform GitHub data to normalized format
   */
  async transformGitHubData(data, dataSourceId) {
    if (!data) return [];

    const transformedData = {
      repositories: [],
      issues: [],
      pullRequests: [],
      commits: [],
      releases: [],
      metadata: {
        sourceType: 'github',
        dataSourceId,
        transformedAt: new Date(),
        recordCounts: {}
      }
    };

    // Transform repositories
    if (data.repositories && Array.isArray(data.repositories)) {
      transformedData.repositories = data.repositories.map(repo => this.normalizeGitHubRepository(repo));
      transformedData.metadata.recordCounts.repositories = transformedData.repositories.length;
    }

    // Transform issues
    if (data.issues && Array.isArray(data.issues)) {
      transformedData.issues = data.issues.map(issue => this.normalizeGitHubIssue(issue));
      transformedData.metadata.recordCounts.issues = transformedData.issues.length;
    }

    // Transform pull requests
    if (data.pullRequests && Array.isArray(data.pullRequests)) {
      transformedData.pullRequests = data.pullRequests.map(pr => this.normalizeGitHubPullRequest(pr));
      transformedData.metadata.recordCounts.pullRequests = transformedData.pullRequests.length;
    }

    // Transform commits
    if (data.commits && Array.isArray(data.commits)) {
      transformedData.commits = data.commits.map(commit => this.normalizeGitHubCommit(commit));
      transformedData.metadata.recordCounts.commits = transformedData.commits.length;
    }

    // Transform releases
    if (data.releases && Array.isArray(data.releases)) {
      transformedData.releases = data.releases.map(release => this.normalizeGitHubRelease(release));
      transformedData.metadata.recordCounts.releases = transformedData.releases.length;
    }

    return transformedData;
  }

  /**
   * Normalize GitHub issue to standard format
   */
  normalizeGitHubIssue(issue) {
    return {
      id: issue.id.toString(),
      externalId: `${issue.repository}#${issue.number}`,
      title: issue.title,
      description: issue.body,
      type: 'issue',
      status: issue.state === 'open' ? 'Open' : 'Closed',
      statusCategory: issue.state === 'open' ? 'To Do' : 'Done',
      priority: 'Medium', // GitHub doesn't have priority field
      assignee: issue.assignees && issue.assignees.length > 0 ? {
        id: issue.assignees[0].id.toString(),
        name: issue.assignees[0].login,
        email: null
      } : null,
      reporter: {
        id: issue.user.id.toString(),
        name: issue.user.login,
        email: null
      },
      project: {
        id: issue.repository,
        key: issue.repository,
        name: issue.repository
      },
      labels: issue.labels?.map(label => label.name) || [],
      milestone: issue.milestone ? {
        id: issue.milestone.id.toString(),
        name: issue.milestone.title,
        dueDate: issue.milestone.dueOn ? new Date(issue.milestone.dueOn) : null
      } : null,
      createdAt: new Date(issue.createdAt),
      updatedAt: new Date(issue.updatedAt),
      resolvedAt: issue.closedAt ? new Date(issue.closedAt) : null,
      source: 'github',
      rawData: issue
    };
  }

  /**
   * Normalize GitHub pull request to standard format
   */
  normalizeGitHubPullRequest(pr) {
    return {
      id: pr.id.toString(),
      externalId: `${pr.repository}#${pr.number}`,
      title: pr.title,
      description: pr.body,
      type: 'pullRequest',
      status: pr.state === 'open' ? 'Open' : (pr.merged ? 'Merged' : 'Closed'),
      statusCategory: pr.merged ? 'Done' : (pr.state === 'open' ? 'In Progress' : 'Done'),
      sourceBranch: pr.head.ref,
      targetBranch: pr.base.ref,
      author: {
        id: pr.user.id.toString(),
        name: pr.user.login,
        email: null
      },
      assignees: pr.assignees?.map(assignee => ({
        id: assignee.id.toString(),
        name: assignee.login,
        email: null
      })) || [],
      reviewers: pr.requestedReviewers?.map(reviewer => ({
        id: reviewer.id.toString(),
        name: reviewer.login,
        email: null
      })) || [],
      project: {
        id: pr.repository,
        key: pr.repository,
        name: pr.repository
      },
      labels: pr.labels?.map(label => label.name) || [],
      createdAt: new Date(pr.createdAt),
      updatedAt: new Date(pr.updatedAt),
      mergedAt: pr.mergedAt ? new Date(pr.mergedAt) : null,
      closedAt: pr.closedAt ? new Date(pr.closedAt) : null,
      metrics: {
        commits: pr.commitsCount || 0,
        additions: pr.additionsCount || 0,
        deletions: pr.deletionsCount || 0,
        changedFiles: pr.changedFilesCount || 0
      },
      source: 'github',
      rawData: pr
    };
  }

  /**
   * Normalize GitHub repository to standard format
   */
  normalizeGitHubRepository(repo) {
    return {
      id: repo.id.toString(),
      name: repo.name,
      fullName: repo.fullName,
      description: repo.description,
      type: 'repository',
      owner: {
        id: repo.owner.id.toString(),
        name: repo.owner.login,
        type: repo.owner.type
      },
      language: repo.language,
      isPrivate: repo.isPrivate,
      metrics: {
        stars: repo.stargazersCount || 0,
        forks: repo.forksCount || 0,
        openIssues: repo.openIssuesCount || 0,
        watchers: repo.watchersCount || 0
      },
      topics: repo.topics || [],
      createdAt: new Date(repo.createdAt),
      updatedAt: new Date(repo.updatedAt),
      pushedAt: repo.pushedAt ? new Date(repo.pushedAt) : null,
      source: 'github',
      rawData: repo
    };
  }

  /**
   * Normalize GitHub commit to standard format
   */
  normalizeGitHubCommit(commit) {
    return {
      id: commit.sha,
      message: commit.commit.message,
      author: {
        name: commit.commit.author.name,
        email: commit.commit.author.email,
        date: new Date(commit.commit.author.date)
      },
      committer: {
        name: commit.commit.committer.name,
        email: commit.commit.committer.email,
        date: new Date(commit.commit.committer.date)
      },
      project: {
        id: commit.repository,
        name: commit.repository
      },
      parents: commit.parents?.map(parent => parent.sha) || [],
      source: 'github',
      rawData: commit
    };
  }

  /**
   * Normalize GitHub release to standard format
   */
  normalizeGitHubRelease(release) {
    return {
      id: release.id.toString(),
      name: release.name,
      tagName: release.tagName,
      description: release.body,
      type: 'release',
      isDraft: release.draft,
      isPrerelease: release.prerelease,
      author: {
        id: release.author.id.toString(),
        name: release.author.login
      },
      project: {
        id: release.repository,
        name: release.repository
      },
      createdAt: new Date(release.createdAt),
      publishedAt: release.publishedAt ? new Date(release.publishedAt) : null,
      assets: release.assets?.map(asset => ({
        id: asset.id.toString(),
        name: asset.name,
        size: asset.size,
        downloadCount: asset.downloadCount
      })) || [],
      source: 'github',
      rawData: release
    };
  }

  /**
   * Transform GitLab data to normalized format
   */
  async transformGitLabData(data, dataSourceId) {
    if (!data) return [];

    const transformedData = {
      projects: [],
      issues: [],
      mergeRequests: [],
      commits: [],
      pipelines: [],
      releases: [],
      metadata: {
        sourceType: 'gitlab',
        dataSourceId,
        transformedAt: new Date(),
        recordCounts: {}
      }
    };

    // Transform projects
    if (data.projects && Array.isArray(data.projects)) {
      transformedData.projects = data.projects.map(project => this.normalizeGitLabProject(project));
      transformedData.metadata.recordCounts.projects = transformedData.projects.length;
    }

    // Transform issues
    if (data.issues && Array.isArray(data.issues)) {
      transformedData.issues = data.issues.map(issue => this.normalizeGitLabIssue(issue));
      transformedData.metadata.recordCounts.issues = transformedData.issues.length;
    }

    // Transform merge requests
    if (data.mergeRequests && Array.isArray(data.mergeRequests)) {
      transformedData.mergeRequests = data.mergeRequests.map(mr => this.normalizeGitLabMergeRequest(mr));
      transformedData.metadata.recordCounts.mergeRequests = transformedData.mergeRequests.length;
    }

    // Transform commits
    if (data.commits && Array.isArray(data.commits)) {
      transformedData.commits = data.commits.map(commit => this.normalizeGitLabCommit(commit));
      transformedData.metadata.recordCounts.commits = transformedData.commits.length;
    }

    // Transform pipelines
    if (data.pipelines && Array.isArray(data.pipelines)) {
      transformedData.pipelines = data.pipelines.map(pipeline => this.normalizeGitLabPipeline(pipeline));
      transformedData.metadata.recordCounts.pipelines = transformedData.pipelines.length;
    }

    // Transform releases
    if (data.releases && Array.isArray(data.releases)) {
      transformedData.releases = data.releases.map(release => this.normalizeGitLabRelease(release));
      transformedData.metadata.recordCounts.releases = transformedData.releases.length;
    }

    return transformedData;
  }

  /**
   * Normalize GitLab issue to standard format
   */
  normalizeGitLabIssue(issue) {
    return {
      id: issue.id.toString(),
      externalId: `!${issue.iid}`,
      title: issue.title,
      description: issue.description,
      type: 'issue',
      status: issue.state === 'opened' ? 'Open' : 'Closed',
      statusCategory: issue.state === 'opened' ? 'To Do' : 'Done',
      priority: 'Medium', // GitLab doesn't have built-in priority
      assignee: issue.assignee ? {
        id: issue.assignee.id.toString(),
        name: issue.assignee.name,
        email: null
      } : null,
      reporter: {
        id: issue.author.id.toString(),
        name: issue.author.name,
        email: null
      },
      project: {
        id: issue.projectId.toString(),
        key: issue.projectId.toString(),
        name: issue.projectId.toString()
      },
      labels: issue.labels || [],
      milestone: issue.milestone ? {
        id: issue.milestone.id.toString(),
        name: issue.milestone.title,
        dueDate: issue.milestone.dueDate ? new Date(issue.milestone.dueDate) : null
      } : null,
      timeTracking: {
        timeEstimate: issue.timeStats?.timeEstimate || 0,
        timeSpent: issue.timeStats?.totalTimeSpent || 0
      },
      weight: issue.weight,
      createdAt: new Date(issue.createdAt),
      updatedAt: new Date(issue.updatedAt),
      resolvedAt: issue.closedAt ? new Date(issue.closedAt) : null,
      source: 'gitlab',
      rawData: issue
    };
  }

  /**
   * Normalize GitLab merge request to standard format
   */
  normalizeGitLabMergeRequest(mr) {
    return {
      id: mr.id.toString(),
      externalId: `!${mr.iid}`,
      title: mr.title,
      description: mr.description,
      type: 'mergeRequest',
      status: mr.state === 'opened' ? 'Open' : (mr.state === 'merged' ? 'Merged' : 'Closed'),
      statusCategory: mr.state === 'merged' ? 'Done' : (mr.state === 'opened' ? 'In Progress' : 'Done'),
      sourceBranch: mr.sourceBranch,
      targetBranch: mr.targetBranch,
      author: {
        id: mr.author.id.toString(),
        name: mr.author.name,
        email: null
      },
      assignees: mr.assignees?.map(assignee => ({
        id: assignee.id.toString(),
        name: assignee.name,
        email: null
      })) || [],
      reviewers: mr.reviewers?.map(reviewer => ({
        id: reviewer.id.toString(),
        name: reviewer.name,
        email: null
      })) || [],
      project: {
        id: mr.projectId.toString(),
        key: mr.projectId.toString(),
        name: mr.projectId.toString()
      },
      labels: mr.labels || [],
      milestone: mr.milestone ? {
        id: mr.milestone.id.toString(),
        name: mr.milestone.title,
        dueDate: mr.milestone.dueDate ? new Date(mr.milestone.dueDate) : null
      } : null,
      isDraft: mr.draft,
      workInProgress: mr.workInProgress,
      timeTracking: {
        timeEstimate: mr.timeStats?.timeEstimate || 0,
        timeSpent: mr.timeStats?.totalTimeSpent || 0
      },
      createdAt: new Date(mr.createdAt),
      updatedAt: new Date(mr.updatedAt),
      mergedAt: mr.mergedAt ? new Date(mr.mergedAt) : null,
      closedAt: mr.closedAt ? new Date(mr.closedAt) : null,
      source: 'gitlab',
      rawData: mr
    };
  }

  /**
   * Normalize GitLab project to standard format
   */
  normalizeGitLabProject(project) {
    return {
      id: project.id.toString(),
      name: project.name,
      fullName: project.nameWithNamespace,
      description: project.description,
      type: 'project',
      namespace: {
        id: project.namespace.id.toString(),
        name: project.namespace.name,
        path: project.namespace.path
      },
      owner: project.owner ? {
        id: project.owner.id.toString(),
        name: project.owner.name
      } : null,
      visibility: project.visibility,
      isArchived: project.archived,
      topics: project.topics || [],
      metrics: {
        stars: project.starCount || 0,
        forks: project.forksCount || 0,
        openIssues: project.openIssuesCount || 0
      },
      createdAt: new Date(project.createdAt),
      lastActivityAt: new Date(project.lastActivityAt),
      source: 'gitlab',
      rawData: project
    };
  }

  /**
   * Normalize GitLab commit to standard format
   */
  normalizeGitLabCommit(commit) {
    return {
      id: commit.id,
      shortId: commit.shortId,
      message: commit.message,
      title: commit.title,
      author: {
        name: commit.authorName,
        email: commit.authorEmail,
        date: new Date(commit.authoredDate)
      },
      committer: {
        name: commit.committerName,
        email: commit.committerEmail,
        date: new Date(commit.committedDate)
      },
      project: {
        id: commit.projectId.toString(),
        name: commit.projectId.toString()
      },
      parents: commit.parentIds || [],
      stats: commit.stats,
      createdAt: new Date(commit.createdAt),
      source: 'gitlab',
      rawData: commit
    };
  }

  /**
   * Normalize GitLab pipeline to standard format
   */
  normalizeGitLabPipeline(pipeline) {
    return {
      id: pipeline.id.toString(),
      status: pipeline.status,
      ref: pipeline.ref,
      sha: pipeline.sha,
      tag: pipeline.tag,
      user: pipeline.user ? {
        id: pipeline.user.id.toString(),
        name: pipeline.user.name
      } : null,
      project: {
        id: pipeline.projectId.toString(),
        name: pipeline.projectId.toString()
      },
      duration: pipeline.duration,
      queuedDuration: pipeline.queuedDuration,
      coverage: pipeline.coverage,
      createdAt: new Date(pipeline.createdAt),
      updatedAt: new Date(pipeline.updatedAt),
      startedAt: pipeline.startedAt ? new Date(pipeline.startedAt) : null,
      finishedAt: pipeline.finishedAt ? new Date(pipeline.finishedAt) : null,
      source: 'gitlab',
      rawData: pipeline
    };
  }

  /**
   * Normalize GitLab release to standard format
   */
  normalizeGitLabRelease(release) {
    return {
      id: `${release.projectId}-${release.tagName}`,
      name: release.name,
      tagName: release.tagName,
      description: release.description,
      type: 'release',
      author: release.author ? {
        id: release.author.id.toString(),
        name: release.author.name
      } : null,
      project: {
        id: release.projectId.toString(),
        name: release.projectId.toString()
      },
      commit: release.commit ? {
        id: release.commit.id,
        shortId: release.commit.shortId,
        title: release.commit.title
      } : null,
      createdAt: new Date(release.createdAt),
      releasedAt: release.releasedAt ? new Date(release.releasedAt) : null,
      source: 'gitlab',
      rawData: release
    };
  }

  /**
   * Default transformation when no specific transformer is available
   */
  defaultTransformation(data) {
    return {
      rawData: data,
      transformedAt: new Date(),
      source: 'unknown',
      metadata: {
        note: 'No specific transformer available, returning raw data'
      }
    };
  }

  /**
   * Get data source type from ID
   */
  getDataSourceType(dataSourceId) {
    if (dataSourceId.includes('jira')) return 'jira';
    if (dataSourceId.includes('github')) return 'github';
    if (dataSourceId.includes('gitlab')) return 'gitlab';
    return 'unknown';
  }

  /**
   * Generate cache key for transformation result
   */
  generateCacheKey(dataSourceId, data) {
    const dataHash = require('crypto')
      .createHash('md5')
      .update(JSON.stringify(data))
      .digest('hex');
    
    return `${dataSourceId}:${dataHash}`;
  }

  /**
   * Cache transformation result
   */
  cacheTransformationResult(cacheKey, result) {
    // Limit cache size to prevent memory issues
    if (this.transformationCache.size >= 500) {
      const firstKey = this.transformationCache.keys().next().value;
      this.transformationCache.delete(firstKey);
    }

    this.transformationCache.set(cacheKey, result);
  }

  /**
   * Update transformation statistics
   */
  updateTransformationStats(success, transformationTime) {
    this.transformationStats.totalTransformations++;
    
    if (success) {
      this.transformationStats.successfulTransformations++;
    } else {
      this.transformationStats.failedTransformations++;
    }

    // Update average transformation time
    const totalTime = this.transformationStats.averageTransformationTime * 
      (this.transformationStats.totalTransformations - 1) + transformationTime;
    this.transformationStats.averageTransformationTime = 
      totalTime / this.transformationStats.totalTransformations;
  }

  /**
   * Get transformation statistics
   */
  getStatistics() {
    return {
      ...this.transformationStats,
      cacheSize: this.transformationCache.size,
      registeredTransformers: this.transformers.size,
      successRate: this.transformationStats.totalTransformations > 0 ? 
        (this.transformationStats.successfulTransformations / this.transformationStats.totalTransformations) * 100 : 0,
      cacheHitRate: this.transformationStats.totalTransformations > 0 ?
        (this.transformationStats.cacheHits / this.transformationStats.totalTransformations) * 100 : 0
    };
  }

  /**
   * Clear transformation cache
   */
  clearCache() {
    this.transformationCache.clear();
    logger.info('Transformation cache cleared');
  }

  /**
   * Reset statistics
   */
  resetStatistics() {
    this.transformationStats = {
      totalTransformations: 0,
      successfulTransformations: 0,
      failedTransformations: 0,
      cacheHits: 0,
      averageTransformationTime: 0
    };
    logger.info('Transformation statistics reset');
  }
}

module.exports = DataTransformer;