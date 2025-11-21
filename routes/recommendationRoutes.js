const express = require('express');
const router = express.Router();
const recommendationController = require('../controllers/recommendationController');
const authMiddleware = require('../middleware/authMiddleware');
const { requireTeamManager, requireTaskAssigner, requireAny, requireTeamMemberOrHigher } = require('../middleware/roleMiddleware');

// Route to get task recommendations for team members
// Allow Scrum Masters and above OR Team Managers and above
router.get(
	'/tasks',
	authMiddleware.authMiddleware,
	// Read-only access: allow any authenticated team member or higher to view recommendations
	// (Assignment remains restricted to Scrum Masters / Team Managers via the POST route below)
	requireTeamMemberOrHigher,
	recommendationController.getTaskRecommendations
);

// Route to assign a task to a user
// Allow Scrum Masters and above OR Team Managers and above
router.post(
	'/tasks/:taskId/assign/:userId',
	authMiddleware.authMiddleware,
	requireAny(requireTaskAssigner, requireTeamManager),
	recommendationController.assignTask
);

// Route to get project team recommendations based on project attributes
router.post('/projects', authMiddleware.authMiddleware, requireAny(requireTaskAssigner, requireTeamManager), recommendationController.getProjectRecommendations);

module.exports = router;
