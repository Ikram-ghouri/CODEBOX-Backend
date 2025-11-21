const express = require('express');
const router = express.Router({ mergeParams: true });
const authMiddleware = require('../middleware/authMiddleware');
const { requireProjectMember } = require('../middleware/roleMiddleware');
const kanban = require('../controllers/kanbanController');

const auth = authMiddleware.authMiddleware;

// Get or init board for a project (project members only)
router.get('/:projectId', auth, requireProjectMember(), kanban.getBoard);

// Columns CRUD
// Allow any authenticated project member to manage columns (more flexible for teams)
router.post('/:projectId/columns', auth, requireProjectMember(), kanban.createColumn);
// For column updates/deletes, resolve project via columnId to enforce membership
const columnProjectResolver = async (req) => {
	try {
		const KanbanColumn = require('../models/kanbanColumn');
		const col = await KanbanColumn.findById(req.params.columnId).select('project').lean();
		return col?.project;
	} catch {
		return undefined;
	}
};

router.patch('/columns/:columnId', auth, requireProjectMember(columnProjectResolver), kanban.updateColumn);
router.delete('/columns/:columnId', auth, requireProjectMember(columnProjectResolver), kanban.deleteColumn);

// Move task between columns / reorder
router.post('/:projectId/move-task', auth, requireProjectMember(), kanban.moveTask);

module.exports = router;
