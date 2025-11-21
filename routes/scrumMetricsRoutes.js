const express = require('express');
const router = express.Router();
const scrumMetricsController = require('../controllers/scrumMetricsController');
const auth = require('../middleware/authMiddleware').authMiddleware;

// Get sprint metrics
router.get(
  '/projects/:projectId/sprints/:sprintId/metrics',
  auth,
  scrumMetricsController.getSprintMetrics
);

// Get project-level scrum metrics
router.get(
  '/projects/:projectId/metrics',
  auth,
  scrumMetricsController.getProjectMetrics
);

// Get retrospective metrics
router.get(
  '/projects/:projectId/sprints/:sprintId/retrospective',
  auth,
  scrumMetricsController.getRetrospectiveMetrics
);

module.exports = router;