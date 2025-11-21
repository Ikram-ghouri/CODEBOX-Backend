const mongoose = require('mongoose');

const InviteSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true, index: true },
  role: { type: String, default: 'team_member' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  used: { type: Boolean, default: false },
  usedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  expiresAt: { type: Date },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Invite', InviteSchema);
