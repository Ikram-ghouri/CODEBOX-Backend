const express = require('express');
const router = express.Router();
const projectController = require('../controllers/projectControllers');
const productBacklogController = require('../controllers/productBacklogControllers');
const authMiddleware = require('../middleware/authMiddleware');
const { checkOperationPermission } = require('../middleware/projectAccessControl');
const { requireProjectMember, requireTeamManager } = require('../middleware/roleMiddleware');
const { validateTeamSize, validateSingleProductOwner, validateRoleConflict } = require('../middleware/scrumRules');

const { getProjects, getProjectById, createProject, updateProject, deleteProject, addProjectMembers, removeProjectMember } = projectController;
const { getProductBacklogs, createProductBacklog, updateProductBacklog, deleteProductBacklog } = productBacklogController;
const auth = authMiddleware.authMiddleware;

// All authenticated users can view projects
router.get('/', auth, getProjects);

// View single project (members only)
router.get('/:id', auth, getProjectById);

// All authenticated users can create projects (with Scrum team size validation)
router.post('/', auth, checkOperationPermission('CREATE_PROJECT'), validateTeamSize, createProject);

// Only authorized roles can manage projects
router.put('/:id', auth, checkOperationPermission('MANAGE_PROJECT'), updateProject);

// Only authorized roles can delete projects
router.delete('/:id', auth, checkOperationPermission('MANAGE_PROJECT'), deleteProject);

// Team membership management (must be team manager and part of the project)
// SCRUM RULES: Validate team size, single Product Owner, and role conflicts
router.post('/:id/members', 
	auth, 
	checkOperationPermission('MANAGE_PROJECT'), 
	requireProjectMember((req) => req.params.id), 
	requireTeamManager,
	validateTeamSize,
	validateSingleProductOwner,
	validateRoleConflict,
	addProjectMembers
);

router.delete('/:id/members/:userId', 
	auth, 
	checkOperationPermission('MANAGE_PROJECT'), 
	requireProjectMember((req) => req.params.id), 
	requireTeamManager, 
	removeProjectMember
);

// Product Backlog routes
router.get('/:projectId/productBacklog', auth, getProductBacklogs);
router.post('/:projectId/productBacklog', auth, checkOperationPermission('CREATE_BACKLOG'), createProductBacklog);
router.put('/:projectId/productBacklog/:productBacklogId', auth, checkOperationPermission('MANAGE_BACKLOG'), updateProductBacklog);
router.delete('/:projectId/productBacklog/:productBacklogId', auth, checkOperationPermission('MANAGE_BACKLOG'), deleteProductBacklog);
// Move a backlog item into/out of a sprint
router.post('/:projectId/productBacklog/:productBacklogId/moveToSprint', auth, checkOperationPermission('MANAGE_SPRINT'), productBacklogController.moveToSprint);

module.exports = router;
