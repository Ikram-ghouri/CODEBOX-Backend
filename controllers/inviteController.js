const crypto = require('crypto');
const Invite = require('../models/invite');
const User = require('../models/user');

// Admin creates an invite code
exports.createInvite = async (req, res) => {
  try {
    const { role = 'team_member', code } = req.body;
    // allow admin to provide a custom code, otherwise generate short code
    const inviteCode = (code && String(code).trim()) || `User${crypto.randomBytes(3).toString('hex')}`;

    const existing = await Invite.findOne({ code: inviteCode });
    if (existing) return res.status(400).json({ status: 'error', message: 'Invite code already exists' });

    const invite = new Invite({ code: inviteCode, role, createdBy: req.user?.id });
    await invite.save();
    res.status(201).json({ status: 'success', data: { invite } });
  } catch (err) {
    console.error('createInvite error', err);
    res.status(500).json({ status: 'error', message: 'Failed to create invite', error: err.message });
  }
};

// Redeem an invite and create a new user in one step
exports.redeemInviteAndRegister = async (req, res) => {
  try {
    const { code, username, email, password, name } = req.body;
    if (!code) return res.status(400).json({ status: 'error', message: 'Invite code required' });

    const invite = await Invite.findOne({ code });
    if (!invite) return res.status(404).json({ status: 'error', message: 'Invite not found' });
    if (invite.used) return res.status(400).json({ status: 'error', message: 'Invite already used' });

    // validate required fields
    if (!username || !email || !password || !name) return res.status(400).json({ status: 'error', message: 'Missing registration fields' });

    // ensure user not exists
    const existing = await User.findOne({ $or: [{ email }, { username }] });
    if (existing) return res.status(400).json({ status: 'error', message: 'User already exists' });

    const user = new User({ username, email, password, name, role: invite.role || 'team_member', status: 'active' });
    await user.save();

    invite.used = true;
    invite.usedBy = user._id;
    await invite.save();

    res.status(201).json({ status: 'success', message: 'User registered via invite', data: { user: { id: user._id, username: user.username, role: user.role } } });
  } catch (err) {
    console.error('redeemInviteAndRegister error', err);
    res.status(500).json({ status: 'error', message: 'Failed to redeem invite', error: err.message });
  }
};

// List invites (admin)
exports.listInvites = async (req, res) => {
  try {
    const invites = await Invite.find().sort({ createdAt: -1 }).limit(200);
    res.json({ status: 'success', data: { invites } });
  } catch (err) {
    console.error('listInvites error', err);
    res.status(500).json({ status: 'error', message: 'Failed to list invites' });
  }
};
