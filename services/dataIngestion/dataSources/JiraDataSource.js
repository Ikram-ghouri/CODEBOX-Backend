const BaseDataSource = require('./BaseDataSource');
const logger = require('../../../utils/logger');

/**
 * Jira data source implementation
 */
class JiraDataSource extends BaseDataSource {
  constructor(config) {
    super(config);
    this.baseUrl = config.config.baseUrl;
    this.apiToken = config.config.apiToken;
    this.email = config.config.email;
    this.projectKeys = config.config.projectKeys || [];
    
    // Jira API endpoints
    this.endpoints = {
      issues: '/rest/api/3/search',
      projects: '/rest/api/3/project',
      sprints: '/rest/agile/1.0/board/{boardId}/sprint',
      boards: '/rest/agile/1.0/board',
      serverInfo: '/rest/api/3/serverInfo'
    };
  }

  async initialize() {
    try {
      if (!this.baseUrl || !this.apiToken) {
        throw new Error('Jira baseUrl and apiToken are required');
      }

      // Test connection and get server info
      const serverInfo = await this.testConnection();
      if (serverInfo.success) {
        this.status = 'active';
        logger.info(`Jira data source initialized: ${this.baseUrl}`);
      }
    } catch (error) {
      this.handleError(error, 'initialization');
      throw error;
    }
  }

  async testConnection() {
    try {
      const url = `${this.baseUrl}${this.endpoints.serverInfo}`;
      const serverInfo = await this.makeAuthenticatedRequest(url);
      
      return {
        success: true,
        serverInfo: {
          version: serverInfo.version,
          serverTitle: serverInfo.serverTitle,
          baseUrl: serverInfo.baseUrl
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
        issues: await this.fetchIssues(),
        projects: await this.fetchProjects(),
        sprints: await this.fetchSprints()
      };

      this.clearError();
      logger.debug(`Fetched Jira data: ${data.issues.length} issues, ${data.projects.length} projects, ${data.sprints.length} sprints`);
      
      return data;
    } catch (error) {
      this.handleError(error, 'data fetch');
      throw error;
    }
  }

  async fetchIssues(lastUpdated = null) {
    try {
      let jql = '';
      
      // Build JQL based on configuration
      if (this.projectKeys.length > 0) {
        jql += `project IN (${this.projectKeys.join(', ')})`;
      }
      
      // Add updated filter for incremental sync
      if (lastUpdated) {
        const updatedClause = `updated >= "${lastUpdated.toISOString().split('T')[0]}"`;
        jql += jql ? ` AND ${updatedClause}` : updatedClause;
      }

      const params = new URLSearchParams({
        jql: jql || 'updated >= -7d', // Default to last 7 days if no specific filter
        fields: [
          'summary', 'status', 'assignee', 'reporter', 'created', 'updated',
          'resolutiondate', 'priority', 'issuetype', 'project', 'description',
          'timetracking', 'customfield_10016', // Story points
          'sprint', 'fixVersions', 'components'
        ].join(','),
        expand: 'changelog',
        maxResults: 1000,
        startAt: 0
      });

      const url = `${this.baseUrl}${this.endpoints.issues}?${params}`;
      const response = await this.makeAuthenticatedRequest(url);

      return this.transformIssues(response.issues || []);
    } catch (error) {
      logger.error('Failed to fetch Jira issues:', error);
      throw error;
    }
  }

  async fetchProjects() {
    try {
      const url = `${this.baseUrl}${this.endpoints.projects}`;
      const response = await this.makeAuthenticatedRequest(url);

      return response.map(project => ({
        id: project.id,
        key: project.key,
        name: project.name,
        projectTypeKey: project.projectTypeKey,
        lead: project.lead ? {
          accountId: project.lead.accountId,
          displayName: project.lead.displayName,
          emailAddress: project.lead.emailAddress
        } : null,
        description: project.description,
        url: project.self
      }));
    } catch (error) {
      logger.error('Failed to fetch Jira projects:', error);
      throw error;
    }
  }

  async fetchSprints() {
    try {
      // First get all boards
      const boardsUrl = `${this.baseUrl}${this.endpoints.boards}`;
      const boardsResponse = await this.makeAuthenticatedRequest(boardsUrl);
      
      const sprints = [];
      
      for (const board of boardsResponse.values || []) {
        try {
          const sprintsUrl = `${this.baseUrl}${this.endpoints.sprints.replace('{boardId}', board.id)}`;
          const sprintsResponse = await this.makeAuthenticatedRequest(sprintsUrl);
          
          for (const sprint of sprintsResponse.values || []) {
            sprints.push({
              id: sprint.id,
              name: sprint.name,
              state: sprint.state,
              boardId: board.id,
              boardName: board.name,
              startDate: sprint.startDate,
              endDate: sprint.endDate,
              completeDate: sprint.completeDate,
              goal: sprint.goal
            });
          }
        } catch (boardError) {
          logger.warn(`Failed to fetch sprints for board ${board.id}:`, boardError.message);
        }
      }

      return sprints;
    } catch (error) {
      logger.error('Failed to fetch Jira sprints:', error);
      throw error;
    }
  }

  transformIssues(issues) {
    return issues.map(issue => {
      const fields = issue.fields;
      
      return {
        id: issue.id,
        key: issue.key,
        summary: fields.summary,
        description: fields.description,
        issueType: fields.issuetype ? {
          id: fields.issuetype.id,
          name: fields.issuetype.name,
          iconUrl: fields.issuetype.iconUrl
        } : null,
        status: fields.status ? {
          id: fields.status.id,
          name: fields.status.name,
          categoryId: fields.status.statusCategory?.id,
          categoryName: fields.status.statusCategory?.name
        } : null,
        priority: fields.priority ? {
          id: fields.priority.id,
          name: fields.priority.name,
          iconUrl: fields.priority.iconUrl
        } : null,
        assignee: fields.assignee ? {
          accountId: fields.assignee.accountId,
          displayName: fields.assignee.displayName,
          emailAddress: fields.assignee.emailAddress
        } : null,
        reporter: fields.reporter ? {
          accountId: fields.reporter.accountId,
          displayName: fields.reporter.displayName,
          emailAddress: fields.reporter.emailAddress
        } : null,
        project: fields.project ? {
          id: fields.project.id,
          key: fields.project.key,
          name: fields.project.name
        } : null,
        created: fields.created,
        updated: fields.updated,
        resolutionDate: fields.resolutiondate,
        storyPoints: fields.customfield_10016,
        timeTracking: fields.timetracking ? {
          originalEstimate: fields.timetracking.originalEstimate,
          remainingEstimate: fields.timetracking.remainingEstimate,
          timeSpent: fields.timetracking.timeSpent,
          originalEstimateSeconds: fields.timetracking.originalEstimateSeconds,
          remainingEstimateSeconds: fields.timetracking.remainingEstimateSeconds,
          timeSpentSeconds: fields.timetracking.timeSpentSeconds
        } : null,
        sprints: this.extractSprintInfo(fields),
        fixVersions: fields.fixVersions ? fields.fixVersions.map(version => ({
          id: version.id,
          name: version.name,
          released: version.released,
          releaseDate: version.releaseDate
        })) : [],
        components: fields.components ? fields.components.map(component => ({
          id: component.id,
          name: component.name,
          description: component.description
        })) : [],
        changelog: this.extractChangelog(issue.changelog)
      };
    });
  }

  extractSprintInfo(fields) {
    const sprints = [];
    
    // Sprint information can be in different custom fields
    const sprintFields = [
      'customfield_10020', // Common sprint field
      'customfield_10021',
      'sprint'
    ];

    for (const fieldKey of sprintFields) {
      const sprintData = fields[fieldKey];
      if (sprintData) {
        if (Array.isArray(sprintData)) {
          sprints.push(...sprintData.map(s => this.parseSprintData(s)));
        } else {
          sprints.push(this.parseSprintData(sprintData));
        }
      }
    }

    return sprints.filter(Boolean);
  }

  parseSprintData(sprintData) {
    if (typeof sprintData === 'object' && sprintData.id) {
      return {
        id: sprintData.id,
        name: sprintData.name,
        state: sprintData.state,
        startDate: sprintData.startDate,
        endDate: sprintData.endDate,
        completeDate: sprintData.completeDate
      };
    }
    return null;
  }

  extractChangelog(changelog) {
    if (!changelog || !changelog.histories) {
      return [];
    }

    return changelog.histories.map(history => ({
      id: history.id,
      created: history.created,
      author: history.author ? {
        accountId: history.author.accountId,
        displayName: history.author.displayName,
        emailAddress: history.author.emailAddress
      } : null,
      items: history.items.map(item => ({
        field: item.field,
        fieldtype: item.fieldtype,
        from: item.from,
        fromString: item.fromString,
        to: item.to,
        toString: item.toString
      }))
    }));
  }

  async makeAuthenticatedRequest(url, options = {}) {
    const authHeader = Buffer.from(`${this.email || 'user'}:${this.apiToken}`).toString('base64');
    
    return await this.makeRequest(url, {
      ...options,
      headers: {
        'Authorization': `Basic ${authHeader}`,
        'Accept': 'application/json',
        'Content-Type': 'application/json',
        ...options.headers
      }
    });
  }
}

module.exports = JiraDataSource;