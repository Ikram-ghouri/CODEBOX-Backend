  const mongoose = require('mongoose');

// A Kanban board belongs to a project and organizes columns
const KanbanBoardSchema = new mongoose.Schema({
  project: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Project',
    required: true,
    index: true,
    unique: true
  },
  name: {
    type: String,
    default: 'Default Board',
    trim: true,
    maxlength: 120
  },
  settings: {
    allowCustomStatuses: { type: Boolean, default: true },
    wipEnabled: { type: Boolean, default: false }
  }
}, { timestamps: true });

module.exports = mongoose.model('KanbanBoard', KanbanBoardSchema);
