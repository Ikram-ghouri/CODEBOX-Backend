const express = require('express');
const router = express.Router({ mergeParams: true });
const productBacklogController = require('../controllers/productBacklogControllers');
const authMiddleware = require('../middleware/authMiddleware');
const { requireTeamManager } = require('../middleware/roleMiddleware');

const auth = authMiddleware.authMiddleware;

// Global product backlog (all projects) - optional admin access
router.get('/', auth, productBacklogController.getAllProductBacklogs);
router.post('/', auth, requireTeamManager, productBacklogController.createGlobalProductBacklog);

router.get('/:projectId', auth, productBacklogController.getProductBacklogs);
router.post('/:projectId', auth, requireTeamManager, productBacklogController.createProductBacklog);
router.put('/:projectId/reorder', auth, requireTeamManager, productBacklogController.reorderProductBacklog);
router.put('/:projectId/bulk-update', auth, requireTeamManager, productBacklogController.bulkUpdateProductBacklog);
router.put('/:productBacklogId', auth, requireTeamManager, productBacklogController.updateProductBacklog);
router.put('/:productBacklogId/acceptance-criteria', auth, productBacklogController.updateAcceptanceCriteria);
router.delete('/:productBacklogId', auth, requireTeamManager, productBacklogController.deleteProductBacklog);

module.exports = router;
