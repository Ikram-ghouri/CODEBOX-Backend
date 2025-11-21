const mongoose = require('mongoose');

// Columns live under a board and optionally map to a Task.status
const KanbanColumnSchema = new mongoose.Schema({
  board: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'KanbanBoard',
    required: true,
    index: true
  },
  project: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Project',
    required: true,
    index: true
  },
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 60
  },
  statusMapping: {
    type: String,
    enum: ['todo', 'in-progress', 'in-review', 'done', 'blocked', 'cancelled', null],
    default: null
  },
  order: { type: Number, default: 0, index: true },
  wipLimit: { type: Number, default: 0 },
  color: { type: String, default: '#2d2f36' }
}, { timestamps: true });

KanbanColumnSchema.index({ project: 1, order: 1 });

module.exports = mongoose.model('KanbanColumn', KanbanColumnSchema);
