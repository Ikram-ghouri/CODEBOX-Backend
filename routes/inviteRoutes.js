const express = require('express');
const router = express.Router();
const { createInvite, redeemInviteAndRegister, listInvites } = require('../controllers/inviteController');
const authMiddleware = require('../middleware/authMiddleware');
const { requireTeamManager, requireTeamLead, requireAdmin } = require('../middleware/roleMiddleware');

const protect = authMiddleware.authMiddleware;

// Create invite (admin/teamlead/scrum_master)
router.post('/create', protect, requireTeamManager, createInvite);

// Redeem invite and register (public)
router.post('/redeem', redeemInviteAndRegister);

// List invites (admin/teamlead/scrum_master)
router.get('/', protect, requireTeamManager, listInvites);

module.exports = router;
