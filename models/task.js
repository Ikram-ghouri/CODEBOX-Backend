const mongoose = require('mongoose');

const commentSchema = new mongoose.Schema({
  user: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User',
    required: true
  },
  content: { 
    type: String, 
    required: true, 
    trim: true,
    maxlength: [2000, 'Comment cannot exceed 2000 characters']
  },
  mentions: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  isEdited: {
    type: Boolean,
    default: false
  },
  editedAt: {
    type: Date
  },
  createdAt: { 
    type: Date, 
    default: Date.now 
  }
}, { _id: true });

/**
 * Attachment schema for task files
 */
const attachmentSchema = new mongoose.Schema({
  file: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'File'
  },
  filename: {
    type: String,
    required: true
  },
  originalName: String,
  mimetype: String,
  size: Number,
  url: String,
  thumbnail: String,
  uploadedBy: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User',
    required: true
  },
  uploadedAt: { 
    type: Date, 
    default: Date.now 
  }
}, { _id: true });

/**
 * Time log schema for time tracking
 */
const timeLogSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  hours: {
    type: Number,
    required: true,
    min: 0
  },
  description: {
    type: String,
    trim: true,
    maxlength: [500, 'Description cannot exceed 500 characters']
  },
  date: {
    type: Date,
    default: Date.now
  }
}, { _id: true });

/**
 * Checklist item schema
 */
const checklistItemSchema = new mongoose.Schema({
  text: {
    type: String,
    required: true,
    trim: true
  },
  isCompleted: {
    type: Boolean,
    default: false
  },
  completedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  completedAt: {
    type: Date
  }
}, { _id: true });

/**
 * Task schema representing a task within a project,
 * with comprehensive task management features.
 */
const TaskSchema = new mongoose.Schema({
  project: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Project', 
    required: [true, 'Project is required'],
    index: true
  },
  title: { 
    type: String, 
    required: [true, 'Title is required'],
    trim: true,
    minlength: [3, 'Title must be at least 3 characters'],
    maxlength: [200, 'Title cannot exceed 200 characters']
  },
  description: {
    type: String,
    trim: true,
    maxlength: [5000, 'Description cannot exceed 5000 characters']
  },
  taskNumber: {
    type: Number,
    index: true
  },
  taskKey: {
    type: String,
    trim: true,
    uppercase: true
  },
  assignedTo: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User',
    index: true
  },
  reporter: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  watchers: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  status: { 
    type: String, 
    enum: {
      values: ['todo', 'in-progress', 'in-review', 'done', 'blocked', 'cancelled'],
      message: '{VALUE} is not a valid status'
    },
    default: 'todo',
    index: true
  },
  priority: {
    type: String,
    enum: {
      values: ['critical', 'high', 'medium', 'low'],
      message: '{VALUE} is not a valid priority'
    },
    default: 'medium',
    index: true
  },
  type: {
    type: String,
    enum: ['feature', 'bug', 'improvement', 'task', 'subtask', 'spike'],
    default: 'task',
    index: true
  },
  severity: {
    type: String,
    enum: ['blocker', 'critical', 'major', 'minor', 'trivial'],
    default: 'minor'
  },
  estimatedHours: {
    type: Number,
    min: [0, 'Estimated hours cannot be negative'],
    default: 0
  },
  actualHours: {
    type: Number,
    min: [0, 'Actual hours cannot be negative'],
    default: 0
  },
  remainingHours: {
    type: Number,
    min: [0, 'Remaining hours cannot be negative']
  },
  timeLogs: [timeLogSchema],
  dueDate: {
    type: Date,
    index: true
  },
  startDate: {
    type: Date
  },
  completedDate: {
    type: Date
  },
  tags: [{
    type: String,
    trim: true,
    lowercase: true
  }],
  labels: [{
    name: String,
    color: String
  }],
  dependencies: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Task'
  }],
  blockedBy: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Task'
  }],
  blocking: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Task'
  }],
  parentTask: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Task'
  },
  subtasks: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Task'
  }],
  comments: [commentSchema],
  attachments: [attachmentSchema],
  storyPoints: {
    type: Number,
    min: [0, 'Story points cannot be negative'],
    max: [100, 'Story points cannot exceed 100'],
    default: 0
  },
  sprint: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Sprint',
    index: true
  },
  epic: {
    type: String,
    trim: true
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  isArchived: {
    type: Boolean,
    default: false,
    index: true
  },
  archivedAt: {
    type: Date
  },
  requiredSkills: [{
    type: String,
    trim: true,
    lowercase: true
  }],
  requiredExperience: {
    type: Number,
    min: [0, 'Required experience cannot be negative'],
    default: 0
  },
  environment: {
    type: String,
    enum: ['development', 'staging', 'production', 'testing'],
    default: 'development'
  },
  branch: {
    type: String,
    trim: true
  },
  pullRequest: {
    url: String,
    number: Number,
    status: {
      type: String,
      enum: ['open', 'merged', 'closed']
    }
  },
  checklist: [checklistItemSchema],
  customFields: {
    type: Map,
    of: mongoose.Schema.Types.Mixed
  },
  statusHistory: [{
    status: {
      type: String,
      enum: ['todo', 'in-progress', 'in-review', 'done', 'blocked', 'cancelled']
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    changedAt: {
      type: Date,
      default: Date.now
    },
    comment: String
  }],
  assignmentHistory: [{
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    assignedAt: {
      type: Date,
      default: Date.now
    }
  }],
  reviewers: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'changes-requested']
    },
    comment: String,
    reviewedAt: Date
  }],
  acceptanceCriteria: [{
    description: String,
    isCompleted: {
      type: Boolean,
      default: false
    }
  }],
  testCases: [{
    description: String,
    status: {
      type: String,
      enum: ['pending', 'passed', 'failed', 'blocked']
    },
    testedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    testedAt: Date
  }],
  
  // SCRUM: Definition of Done Checklist
  definitionOfDoneChecklist: {
    type: Map,
    of: Boolean,
    default: {}
  },
  
  definitionOfDoneStatus: {
    meetsDoD: {
      type: Boolean,
      default: false
    },
    checkedAt: Date,
    checkedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    mandatoryPassed: {
      type: Number,
      default: 0
    },
    mandatoryTotal: {
      type: Number,
      default: 0
    },
    compliancePercentage: {
      type: Number,
      default: 0,
      min: 0,
      max: 100
    },
    missingCriteria: [{
      type: String
    }],
    notes: String
  },
  version: {
    type: String,
    trim: true
  },
  resolution: {
    type: String,
    enum: ['fixed', 'wont-fix', 'duplicate', 'cannot-reproduce', 'incomplete'],
    sparse: true
  },
  // Kanban board placement (optional)
  kanbanColumn: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'KanbanColumn',
    index: true
  },
  kanbanPosition: {
    type: Number,
    default: 0,
    index: true
  }
}, { 
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for better query performance
TaskSchema.index({ project: 1, status: 1 });
TaskSchema.index({ assignedTo: 1, status: 1 });
// Note: Single-field indexes for dueDate, priority, sprint, isArchived are already
// declared via field-level `index: true` above. Avoid redefining them to prevent
// duplicate index warnings from Mongoose on startup.
TaskSchema.index({ type: 1, status: 1 });
TaskSchema.index({ createdBy: 1 });
TaskSchema.index({ kanbanColumn: 1, kanbanPosition: 1 });

// Compound indexes
TaskSchema.index({ project: 1, taskNumber: 1 });
TaskSchema.index({ project: 1, isArchived: 1, status: 1 });
TaskSchema.index({ assignedTo: 1, sprint: 1, status: 1 });

// Text index for search
TaskSchema.index({ 
  title: 'text', 
  description: 'text', 
  tags: 'text',
  taskKey: 'text'
});

// Virtual for task progress
TaskSchema.virtual('progress').get(function() {
  if (this.status === 'done') return 100;
  if (this.status === 'in-review') return 90;
  if (this.status === 'in-progress') return 50;
  if (this.status === 'blocked') return 25;
  return 0;
});

// Virtual for overdue status
TaskSchema.virtual('isOverdue').get(function() {
  if (!this.dueDate || this.status === 'done') return false;
  return new Date() > this.dueDate;
});

// Virtual for checking if blocked
TaskSchema.virtual('isBlocked').get(function() {
  return this.status === 'blocked' || (this.blockedBy && this.blockedBy.length > 0);
});

// Virtual for total logged hours
TaskSchema.virtual('totalLoggedHours').get(function() {
  if (!this.timeLogs || this.timeLogs.length === 0) return 0;
  return this.timeLogs.reduce((sum, log) => sum + log.hours, 0);
});

// Virtual for hours variance
TaskSchema.virtual('hoursVariance').get(function() {
  if (!this.estimatedHours) return 0;
  return this.totalLoggedHours - this.estimatedHours;
});

// Virtual for checklist completion percentage
TaskSchema.virtual('checklistCompletionPercentage').get(function() {
  if (!this.checklist || this.checklist.length === 0) return 100;
  const completed = this.checklist.filter(item => item.isCompleted).length;
  return Math.round((completed / this.checklist.length) * 100);
});

// Virtual for subtask count
TaskSchema.virtual('subtaskCount').get(function() {
  return this.subtasks ? this.subtasks.length : 0;
});

// Virtual for comment count
TaskSchema.virtual('commentCount').get(function() {
  return this.comments ? this.comments.length : 0;
});

// Virtual for attachment count
TaskSchema.virtual('attachmentCount').get(function() {
  return this.attachments ? this.attachments.length : 0;
});

// Virtual for days until due
TaskSchema.virtual('daysUntilDue').get(function() {
  if (!this.dueDate || this.status === 'done') return null;
  const now = new Date();
  const diff = this.dueDate - now;
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
});

// Pre-save middleware to set completed date
TaskSchema.pre('save', function(next) {
  if (this.isModified('status') && this.status === 'done' && !this.completedDate) {
    this.completedDate = new Date();
  }
  if (this.isModified('status') && this.status === 'in-progress' && !this.startDate) {
    this.startDate = new Date();
  }
  next();
});

// Pre-save middleware to update status history
TaskSchema.pre('save', function(next) {
  if (this.isModified('status') && !this.isNew) {
    this.statusHistory.push({
      status: this.status,
      changedBy: this.assignedTo || this.createdBy,
      changedAt: new Date()
    });
  }
  next();
});

// Pre-save middleware to update assignment history
TaskSchema.pre('save', function(next) {
  if (this.isModified('assignedTo') && !this.isNew) {
    this.assignmentHistory.push({
      assignedTo: this.assignedTo,
      assignedBy: this.createdBy,
      assignedAt: new Date()
    });
  }
  next();
});

// Pre-save middleware to calculate remaining hours
TaskSchema.pre('save', function(next) {
  if (this.estimatedHours) {
    this.remainingHours = Math.max(0, this.estimatedHours - this.totalLoggedHours);
  }
  next();
});

// Pre-save middleware to generate task key
TaskSchema.pre('save', async function(next) {
  if (this.isNew && !this.taskKey) {
    try {
      const Project = mongoose.model('Project');
      const project = await Project.findById(this.project);
      
      if (project && project.projectKey) {
        // Get next task number for this project
        const lastTask = await this.constructor
          .findOne({ project: this.project })
          .sort({ taskNumber: -1 })
          .select('taskNumber');
        
        this.taskNumber = (lastTask?.taskNumber || 0) + 1;
        this.taskKey = `${project.projectKey}-${this.taskNumber}`;
      }
    } catch (error) {
      console.error('Error generating task key:', error);
    }
  }
  next();
});

// Instance method to add comment
TaskSchema.methods.addComment = function(userId, content, mentions = []) {
  this.comments.push({
    user: userId,
    content,
    mentions,
    createdAt: new Date()
  });
  return this.save();
};

// Instance method to edit comment
TaskSchema.methods.editComment = function(commentId, newContent) {
  const comment = this.comments.id(commentId);
  if (comment) {
    comment.content = newContent;
    comment.isEdited = true;
    comment.editedAt = new Date();
  }
  return this.save();
};

// Instance method to add attachment
TaskSchema.methods.addAttachment = function(attachmentData) {
  this.attachments.push(attachmentData);
  return this.save();
};

// Instance method to log time
TaskSchema.methods.logTime = function(userId, hours, description = '') {
  this.timeLogs.push({
    user: userId,
    hours,
    description,
    date: new Date()
  });
  this.actualHours += hours;
  return this.save();
};

// Instance method to add to checklist
TaskSchema.methods.addChecklistItem = function(text) {
  this.checklist.push({ text });
  return this.save();
};

// Instance method to toggle checklist item
TaskSchema.methods.toggleChecklistItem = function(itemId, userId) {
  const item = this.checklist.id(itemId);
  if (item) {
    item.isCompleted = !item.isCompleted;
    if (item.isCompleted) {
      item.completedBy = userId;
      item.completedAt = new Date();
    } else {
      item.completedBy = undefined;
      item.completedAt = undefined;
    }
  }
  return this.save();
};

// Instance method to assign task
TaskSchema.methods.assignTask = function(userId, assignedBy) {
  this.assignedTo = userId;
  this.assignmentHistory.push({
    assignedTo: userId,
    assignedBy,
    assignedAt: new Date()
  });
  return this.save();
};

// Instance method to update status
TaskSchema.methods.updateStatus = function(newStatus, userId, comment = '') {
  const oldStatus = this.status;
  this.status = newStatus;
  
  this.statusHistory.push({
    status: newStatus,
    changedBy: userId,
    changedAt: new Date(),
    comment
  });
  
  return this.save();
};

// Instance method to add watcher
TaskSchema.methods.addWatcher = function(userId) {
  if (!this.watchers.includes(userId)) {
    this.watchers.push(userId);
  }
  return this.save();
};

// Instance method to remove watcher
TaskSchema.methods.removeWatcher = function(userId) {
  this.watchers = this.watchers.filter(id => id.toString() !== userId.toString());
  return this.save();
};

// Instance method to add reviewer
TaskSchema.methods.addReviewer = function(userId) {
  if (!this.reviewers.some(r => r.user.toString() === userId.toString())) {
    this.reviewers.push({
      user: userId,
      status: 'pending'
    });
  }
  return this.save();
};

// Instance method to submit review
TaskSchema.methods.submitReview = function(userId, status, comment = '') {
  const review = this.reviewers.find(r => r.user.toString() === userId.toString());
  if (review) {
    review.status = status;
    review.comment = comment;
    review.reviewedAt = new Date();
  }
  return this.save();
};

// Instance method to add subtask
TaskSchema.methods.addSubtask = function(subtaskId) {
  if (!this.subtasks.includes(subtaskId)) {
    this.subtasks.push(subtaskId);
  }
  return this.save();
};

// Instance method to archive
TaskSchema.methods.archive = function() {
  this.isArchived = true;
  this.archivedAt = new Date();
  return this.save();
};

// Static method to find by project
TaskSchema.statics.findByProject = function(projectId, options = {}) {
  const query = {
    project: projectId,
    isArchived: false
  };
  
  if (options.status) {
    query.status = options.status;
  }
  
  if (options.assignedTo) {
    query.assignedTo = options.assignedTo;
  }
  
  if (options.priority) {
    query.priority = options.priority;
  }
  
  if (options.sprint) {
    query.sprint = options.sprint;
  }
  
  return this.find(query)
    .sort({ priority: -1, createdAt: -1 })
    .populate('assignedTo', 'name email avatar')
    .populate('createdBy', 'name email')
    .populate('sprint', 'name');
};

// Static method to find by user
TaskSchema.statics.findByUser = function(userId, options = {}) {
  const query = {
    assignedTo: userId,
    isArchived: false
  };
  
  if (options.status) {
    query.status = options.status;
  }
  
  return this.find(query)
    .sort({ dueDate: 1, priority: -1 })
    .populate('project', 'title projectKey')
    .populate('sprint', 'name');
};

// Static method to find overdue tasks
TaskSchema.statics.findOverdue = function(userId = null) {
  const query = {
    dueDate: { $lt: new Date() },
    status: { $nin: ['done', 'cancelled'] },
    isArchived: false
  };
  
  if (userId) {
    query.assignedTo = userId;
  }
  
  return this.find(query)
    .sort({ dueDate: 1 })
    .populate('assignedTo', 'name email')
    .populate('project', 'title');
};

// Static method to search tasks
TaskSchema.statics.searchTasks = function(projectId, searchTerm, options = {}) {
  const query = {
    project: projectId,
    $text: { $search: searchTerm },
    isArchived: false
  };
  
  if (options.status) {
    query.status = options.status;
  }
  
  return this.find(query, { score: { $meta: 'textScore' } })
    .sort({ score: { $meta: 'textScore' } })
    .limit(options.limit || 50)
    .populate('assignedTo', 'name email avatar');
};

// Static method to get task statistics
TaskSchema.statics.getTaskStatistics = async function(projectId = null, sprintId = null) {
  const matchStage = { isArchived: false };
  
  if (projectId) {
    matchStage.project = mongoose.Types.ObjectId(projectId);
  }
  
  if (sprintId) {
    matchStage.sprint = mongoose.Types.ObjectId(sprintId);
  }
  
  const stats = await this.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: null,
        totalTasks: { $sum: 1 },
        todoTasks: {
          $sum: { $cond: [{ $eq: ['$status', 'todo'] }, 1, 0] }
        },
        inProgressTasks: {
          $sum: { $cond: [{ $eq: ['$status', 'in-progress'] }, 1, 0] }
        },
        inReviewTasks: {
          $sum: { $cond: [{ $eq: ['$status', 'in-review'] }, 1, 0] }
        },
        doneTasks: {
          $sum: { $cond: [{ $eq: ['$status', 'done'] }, 1, 0] }
        },
        blockedTasks: {
          $sum: { $cond: [{ $eq: ['$status', 'blocked'] }, 1, 0] }
        },
        totalStoryPoints: { $sum: '$storyPoints' },
        completedStoryPoints: {
          $sum: {
            $cond: [{ $eq: ['$status', 'done'] }, '$storyPoints', 0]
          }
        },
        totalEstimatedHours: { $sum: '$estimatedHours' },
        totalActualHours: { $sum: '$actualHours' }
      }
    }
  ]);
  
  return stats[0] || {};
};

module.exports = mongoose.model('Task', TaskSchema);