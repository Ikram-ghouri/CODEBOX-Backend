// config/gitlabConfig.js

/**
 * GitLab API Configuration
 * Handles GitLab integration settings
 */

const GITLAB_BASE_URL = process.env.GITLAB_BASE_URL || 'https://gitlab.com/api/v4';
const GITLAB_TIMEOUT = parseInt(process.env.GITLAB_TIMEOUT) || 10000; // 10 seconds
const GITLAB_MAX_RETRIES = parseInt(process.env.GITLAB_MAX_RETRIES) || 3;

// Validate GitLab configuration
const validateGitLabConfig = () => {
  if (!GITLAB_BASE_URL.startsWith('http')) {
    throw new Error('Invalid GITLAB_BASE_URL: Must start with http or https');
  }
  return true;
};

// GitLab API version and endpoints
const GITLAB_API = {
  VERSION: 'v4',
  ENDPOINTS: {
    PROJECTS: '/projects',
    COMMITS: '/projects/:id/repository/commits',
    BRANCHES: '/projects/:id/repository/branches',
    MERGE_REQUESTS: '/projects/:id/merge_requests',
    ISSUES: '/projects/:id/issues',
    USERS: '/users',
    USER_PROJECTS: '/users/:id/projects'
  }
};

module.exports = {
  GITLAB_BASE_URL,
  GITLAB_TIMEOUT,
  GITLAB_MAX_RETRIES,
  GITLAB_API,
  validateGitLabConfig
};