// routes/gitlabRoutes.js
const express = require('express');
const router = express.Router();
const { 
  getUserProjects, 
  getProjectCommits, 
  syncGitlabProject, 
  getProjectBranches, 
  getProjectMergeRequests, 
  setGitlabToken, 
  getGitlabTokenStatus,
  getIntegrationStatus,
  getSyncedIssues,
  triggerSync,
  configureIntegration
} = require('../controllers/gitlabController');
const { authMiddleware } = require('../middleware/authMiddleware');
const { requireDeveloper, requireAdmin } = require('../middleware/roleMiddleware');

// Allow only developers and testers to access GitLab data
router.get('/projects', authMiddleware, requireDeveloper, getUserProjects);
router.get('/commits', authMiddleware, requireDeveloper, getProjectCommits);
router.get('/branches', authMiddleware, requireDeveloper, getProjectBranches);
router.get('/merge_requests', authMiddleware, requireDeveloper, getProjectMergeRequests);
router.post('/sync', authMiddleware, requireDeveloper, syncGitlabProject);

// Enhanced integration endpoints
router.get('/integration/:projectId/status', authMiddleware, requireDeveloper, getIntegrationStatus);
router.get('/integration/:projectId/synced-issues', authMiddleware, requireDeveloper, getSyncedIssues);
router.post('/integration/sync', authMiddleware, requireDeveloper, triggerSync);
router.post('/integration/:projectId/configure', authMiddleware, requireAdmin, configureIntegration);

// Token management
// Restrict token management to admins only
router.post('/token', authMiddleware, requireAdmin, setGitlabToken);
// Token status is safe to expose to any authenticated user (no secret leakage)
router.get('/token', authMiddleware, getGitlabTokenStatus);

module.exports = router;
