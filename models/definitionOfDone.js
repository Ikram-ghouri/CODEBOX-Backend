const mongoose = require('mongoose');

const DoDCriterionSchema = new mongoose.Schema({
  title: String,
  description: String,
  category: String,
  isMandatory: Boolean,
  priority: String
}, { timestamps: true });

const DoDTemplateSchema = new mongoose.Schema({
  name: String,
  description: String,
  category: String,
  criteria: [DoDCriterionSchema],
  isActive: Boolean,
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

const DoDInstanceSchema = new mongoose.Schema({
  workItem: {
    itemType: String,
    itemId: mongoose.Schema.Types.ObjectId,
    itemTitle: String
  },
  project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
  criteria: [{
    criterion: DoDCriterionSchema,
    status: String,
    completedAt: Date,
    completedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    notes: String
  }],
  overallStatus: String,
  progress: {
    totalCriteria: Number,
    completedCriteria: Number,
    percentComplete: Number
  }
}, { timestamps: true });

const DoDCriterion = mongoose.model('DoDCriterion', DoDCriterionSchema);
const DoDTemplate = mongoose.model('DoDTemplate', DoDTemplateSchema);
const DoDInstance = mongoose.model('DoDInstance', DoDInstanceSchema);

module.exports = {
  DoDCriterion,
  DoDTemplate,
  DoDInstance
};
