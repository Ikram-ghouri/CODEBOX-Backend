const express = require('express');
const router = express.Router();
const taskController = require('../controllers/taskControllers');
const authMiddleware = require('../middleware/authMiddleware');
const { requireTaskAssigner, requireTeamManager } = require('../middleware/roleMiddleware');

const auth = authMiddleware.authMiddleware;

// All authenticated users can view tasks
router.get('/:projectId', auth, taskController.getTasks);
router.get('/task/:taskId', auth, taskController.getTaskById);
router.get('/user/:userId', auth, taskController.getTasksByUser);

// Only Scrum Master, Team Lead and Admin can create, update, delete tasks
router.post('/:projectId', auth, requireTaskAssigner, taskController.createTask);
router.put('/task/:taskId', auth, requireTaskAssigner, taskController.updateTask);
router.delete('/task/:taskId', auth, requireTaskAssigner, taskController.deleteTask);

// All users can update task status (for workflow progression)
router.patch('/task/:taskId/status', auth, taskController.updateTaskStatus);

module.exports = router;
