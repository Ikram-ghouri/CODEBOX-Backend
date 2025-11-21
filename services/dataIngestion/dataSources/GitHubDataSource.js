const BaseDataSource = require('./BaseDataSource');
const logger = require('../../../utils/logger');

/**
 * GitHub data source implementation
 */
class GitHubDataSource extends BaseDataSource {
  constructor(config) {
    super(config);
    this.token = config.config.token;
    this.repositories = config.config.repositories || [];
    this.organization = config.config.organization;
    
    // GitHub API base URL
    this.baseUrl = 'https://api.github.com';
    
    // GitHub API endpoints
    this.endpoints = {
      user: '/user',
      repos: '/repos',
      orgRepos: '/orgs/{org}/repos',
      issues: '/repos/{owner}/{repo}/issues',
      pullRequests: '/repos/{owner}/{repo}/pulls',
      commits: '/repos/{owner}/{repo}/commits',
      releases: '/repos/{owner}/{repo}/releases',
      contributors: '/repos/{owner}/{repo}/contributors',
      milestones: '/repos/{owner}/{repo}/milestones',
      projects: '/repos/{owner}/{repo}/projects'
    };
  }

  async initialize() {
    try {
      if (!this.token) {
        throw new Error('GitHub token is required');
      }

      // Test connection
      const connectionTest = await this.testConnection();
      if (connectionTest.success) {
        this.status = 'active';
        logger.info(`GitHub data source initialized for user: ${connectionTest.user.login}`);
        
        // Auto-discover repositories if none specified
        if (this.repositories.length === 0) {
          await this.discoverRepositories();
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
          login: user.login,
          id: user.id,
          name: user.name,
          email: user.email,
          company: user.company,
          location: user.location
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
        repositories: await this.fetchRepositories(),
        issues: await this.fetchAllIssues(),
        pullRequests: await this.fetchAllPullRequests(),
        commits: await this.fetchRecentCommits(),
        releases: await this.fetchAllReleases()
      };

      this.clearError();
      logger.debug(`Fetched GitHub data: ${data.repositories.length} repos, ${data.issues.length} issues, ${data.pullRequests.length} PRs`);
      
      return data;
    } catch (error) {
      this.handleError(error, 'data fetch');
      throw error;
    }
  }

  async discoverRepositories() {
    try {
      let repos = [];
      
      if (this.organization) {
        // Fetch organization repositories
        const url = `${this.baseUrl}${this.endpoints.orgRepos.replace('{org}', this.organization)}`;
        const orgRepos = await this.makeAuthenticatedRequest(url);
        repos = orgRepos.map(repo => `${repo.owner.login}/${repo.name}`);
      } else {
        // Fetch user repositories
        const url = `${this.baseUrl}/user/repos?type=owner&sort=updated&per_page=50`;
        const userRepos = await this.makeAuthenticatedRequest(url);
        repos = userRepos.map(repo => `${repo.owner.login}/${repo.name}`);
      }

      this.repositories = repos.slice(0, 20); // Limit to 20 most recent repos
      logger.info(`Auto-discovered ${this.repositories.length} GitHub repositories`);
    } catch (error) {
      logger.warn('Failed to auto-discover repositories:', error.message);
    }
  }

  async fetchRepositories() {
    const repositories = [];
    
    for (const repoPath of this.repositories) {
      try {
        const [owner, repo] = repoPath.split('/');
        const url = `${this.baseUrl}${this.endpoints.repos}/${owner}/${repo}`;
        const repoData = await this.makeAuthenticatedRequest(url);
        
        repositories.push(this.transformRepository(repoData));
      } catch (error) {
        logger.warn(`Failed to fetch repository ${repoPath}:`, error.message);
      }
    }

    return repositories;
  }

  async fetchAllIssues() {
    const allIssues = [];
    
    for (const repoPath of this.repositories) {
      try {
        const [owner, repo] = repoPath.split('/');
        const issues = await this.fetchIssues(owner, repo);
        allIssues.push(...issues);
      } catch (error) {
        logger.warn(`Failed to fetch issues for ${repoPath}:`, error.message);
      }
    }

    return allIssues;
  }

  async fetchIssues(owner, repo, since = null) {
    try {
      const params = new URLSearchParams({
        state: 'all',
        per_page: 100,
        sort: 'updated',
        direction: 'desc'
      });

      if (since) {
        params.append('since', since.toISOString());
      }

      const url = `${this.baseUrl}${this.endpoints.issues.replace('{owner}', owner).replace('{repo}', repo)}?${params}`;
      const issues = await this.makeAuthenticatedRequest(url);

      // Filter out pull requests (GitHub includes PRs in issues API)
      const actualIssues = issues.filter(issue => !issue.pull_request);
      
      return actualIssues.map(issue => this.transformIssue(issue, owner, repo));
    } catch (error) {
      logger.error(`Failed to fetch issues for ${owner}/${repo}:`, error);
      throw error;
    }
  }

  async fetchAllPullRequests() {
    const allPRs = [];
    
    for (const repoPath of this.repositories) {
      try {
        const [owner, repo] = repoPath.split('/');
        const pullRequests = await this.fetchPullRequests(owner, repo);
        allPRs.push(...pullRequests);
      } catch (error) {
        logger.warn(`Failed to fetch pull requests for ${repoPath}:`, error.message);
      }
    }

    return allPRs;
  }

  async fetchPullRequests(owner, repo) {
    try {
      const params = new URLSearchParams({
        state: 'all',
        per_page: 100,
        sort: 'updated',
        direction: 'desc'
      });

      const url = `${this.baseUrl}${this.endpoints.pullRequests.replace('{owner}', owner).replace('{repo}', repo)}?${params}`;
      const pullRequests = await this.makeAuthenticatedRequest(url);
      
      return pullRequests.map(pr => this.transformPullRequest(pr, owner, repo));
    } catch (error) {
      logger.error(`Failed to fetch pull requests for ${owner}/${repo}:`, error);
      throw error;
    }
  }

  async fetchRecentCommits() {
    const allCommits = [];
    const since = new Date();
    since.setDate(since.getDate() - 30); // Last 30 days
    
    for (const repoPath of this.repositories) {
      try {
        const [owner, repo] = repoPath.split('/');
        const commits = await this.fetchCommits(owner, repo, since);
        allCommits.push(...commits);
      } catch (error) {
        logger.warn(`Failed to fetch commits for ${repoPath}:`, error.message);
      }
    }

    return allCommits;
  }

  async fetchCommits(owner, repo, since = null) {
    try {
      const params = new URLSearchParams({
        per_page: 100
      });

      if (since) {
        params.append('since', since.toISOString());
      }

      const url = `${this.baseUrl}${this.endpoints.commits.replace('{owner}', owner).replace('{repo}', repo)}?${params}`;
      const commits = await this.makeAuthenticatedRequest(url);
      
      return commits.map(commit => this.transformCommit(commit, owner, repo));
    } catch (error) {
      logger.error(`Failed to fetch commits for ${owner}/${repo}:`, error);
      throw error;
    }
  }

  async fetchAllReleases() {
    const allReleases = [];
    
    for (const repoPath of this.repositories) {
      try {
        const [owner, repo] = repoPath.split('/');
        const releases = await this.fetchReleases(owner, repo);
        allReleases.push(...releases);
      } catch (error) {
        logger.warn(`Failed to fetch releases for ${repoPath}:`, error.message);
      }
    }

    return allReleases;
  }

  async fetchReleases(owner, repo) {
    try {
      const url = `${this.baseUrl}${this.endpoints.releases.replace('{owner}', owner).replace('{repo}', repo)}`;
      const releases = await this.makeAuthenticatedRequest(url);
      
      return releases.map(release => this.transformRelease(release, owner, repo));
    } catch (error) {
      logger.error(`Failed to fetch releases for ${owner}/${repo}:`, error);
      throw error;
    }
  }

  transformRepository(repo) {
    return {
      id: repo.id,
      name: repo.name,
      fullName: repo.full_name,
      owner: {
        login: repo.owner.login,
        id: repo.owner.id,
        type: repo.owner.type
      },
      description: repo.description,
      isPrivate: repo.private,
      language: repo.language,
      stargazersCount: repo.stargazers_count,
      watchersCount: repo.watchers_count,
      forksCount: repo.forks_count,
      openIssuesCount: repo.open_issues_count,
      defaultBranch: repo.default_branch,
      createdAt: repo.created_at,
      updatedAt: repo.updated_at,
      pushedAt: repo.pushed_at,
      size: repo.size,
      topics: repo.topics || [],
      hasIssues: repo.has_issues,
      hasProjects: repo.has_projects,
      hasWiki: repo.has_wiki,
      archived: repo.archived,
      disabled: repo.disabled
    };
  }

  transformIssue(issue, owner, repo) {
    return {
      id: issue.id,
      number: issue.number,
      title: issue.title,
      body: issue.body,
      state: issue.state,
      locked: issue.locked,
      repository: `${owner}/${repo}`,
      user: {
        login: issue.user.login,
        id: issue.user.id
      },
      assignees: issue.assignees.map(assignee => ({
        login: assignee.login,
        id: assignee.id
      })),
      labels: issue.labels.map(label => ({
        id: label.id,
        name: label.name,
        color: label.color,
        description: label.description
      })),
      milestone: issue.milestone ? {
        id: issue.milestone.id,
        number: issue.milestone.number,
        title: issue.milestone.title,
        description: issue.milestone.description,
        state: issue.milestone.state,
        dueOn: issue.milestone.due_on
      } : null,
      createdAt: issue.created_at,
      updatedAt: issue.updated_at,
      closedAt: issue.closed_at,
      commentsCount: issue.comments
    };
  }

  transformPullRequest(pr, owner, repo) {
    return {
      id: pr.id,
      number: pr.number,
      title: pr.title,
      body: pr.body,
      state: pr.state,
      locked: pr.locked,
      repository: `${owner}/${repo}`,
      user: {
        login: pr.user.login,
        id: pr.user.id
      },
      assignees: pr.assignees.map(assignee => ({
        login: assignee.login,
        id: assignee.id
      })),
      requestedReviewers: pr.requested_reviewers.map(reviewer => ({
        login: reviewer.login,
        id: reviewer.id
      })),
      labels: pr.labels.map(label => ({
        id: label.id,
        name: label.name,
        color: label.color,
        description: label.description
      })),
      milestone: pr.milestone ? {
        id: pr.milestone.id,
        number: pr.milestone.number,
        title: pr.milestone.title,
        state: pr.milestone.state
      } : null,
      head: {
        ref: pr.head.ref,
        sha: pr.head.sha,
        repo: pr.head.repo ? pr.head.repo.full_name : null
      },
      base: {
        ref: pr.base.ref,
        sha: pr.base.sha,
        repo: pr.base.repo.full_name
      },
      merged: pr.merged,
      mergeable: pr.mergeable,
      mergedAt: pr.merged_at,
      createdAt: pr.created_at,
      updatedAt: pr.updated_at,
      closedAt: pr.closed_at,
      commentsCount: pr.comments,
      reviewCommentsCount: pr.review_comments,
      commitsCount: pr.commits,
      additionsCount: pr.additions,
      deletionsCount: pr.deletions,
      changedFilesCount: pr.changed_files
    };
  }

  transformCommit(commit, owner, repo) {
    return {
      sha: commit.sha,
      repository: `${owner}/${repo}`,
      author: commit.author ? {
        login: commit.author.login,
        id: commit.author.id
      } : null,
      committer: commit.committer ? {
        login: commit.committer.login,
        id: commit.committer.id
      } : null,
      commit: {
        author: {
          name: commit.commit.author.name,
          email: commit.commit.author.email,
          date: commit.commit.author.date
        },
        committer: {
          name: commit.commit.committer.name,
          email: commit.commit.committer.email,
          date: commit.commit.committer.date
        },
        message: commit.commit.message,
        tree: commit.commit.tree.sha,
        commentCount: commit.commit.comment_count
      },
      parents: commit.parents.map(parent => ({
        sha: parent.sha
      }))
    };
  }

  transformRelease(release, owner, repo) {
    return {
      id: release.id,
      tagName: release.tag_name,
      name: release.name,
      body: release.body,
      draft: release.draft,
      prerelease: release.prerelease,
      repository: `${owner}/${repo}`,
      author: {
        login: release.author.login,
        id: release.author.id
      },
      createdAt: release.created_at,
      publishedAt: release.published_at,
      assets: release.assets.map(asset => ({
        id: asset.id,
        name: asset.name,
        size: asset.size,
        downloadCount: asset.download_count,
        contentType: asset.content_type
      }))
    };
  }

  async makeAuthenticatedRequest(url, options = {}) {
    return await this.makeRequest(url, {
      ...options,
      headers: {
        'Authorization': `token ${this.token}`,
        'Accept': 'application/vnd.github.v3+json',
        'User-Agent': 'Scrum-Reporting-Tool/1.0',
        ...options.headers
      }
    });
  }
}

module.exports = GitHubDataSource;