const mongoose = require('mongoose');

/**
 * Acceptance Criteria schema for product backlog items
 */
const acceptanceCriteriaSchema = new mongoose.Schema({
  description: {
    type: String,
    required: true,
    trim: true
  },
  isCompleted: {
    type: Boolean,
    default: false
  },
  completedAt: {
    type: Date
  }
}, { _id: true });

/**
 * Comment schema for backlog item discussions
 */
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
    maxlength: [1000, 'Comment cannot exceed 1000 characters']
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
}, { _id: true });

const ProductBacklogSchema = new mongoose.Schema({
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
    maxlength: [2000, 'Description cannot exceed 2000 characters']
  },
  userStory: {
    // Proper SCRUM user story format: "As a [user type], I want [functionality] so that [business value]"
    asA: {
      type: String,
      required: [true, 'User role is required for user story'],
      trim: true,
      maxlength: [100, 'User role cannot exceed 100 characters']
    },
    iWant: {
      type: String,
      required: [true, 'Desired functionality is required for user story'],
      trim: true,
      maxlength: [200, 'Functionality description cannot exceed 200 characters']
    },
    soThat: {
      type: String,
      required: [true, 'Business value is required for user story'],
      trim: true,
      maxlength: [200, 'Business value cannot exceed 200 characters']
    },
    // Auto-generated formatted story
    formattedStory: {
      type: String,
      maxlength: [500, 'Formatted story cannot exceed 500 characters']
    }
  },
  
  // Epic and Theme organization (Jira methodology)
  epic: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Epic',
    index: true
  },
  theme: {
    type: String,
    trim: true,
    maxlength: [100, 'Theme cannot exceed 100 characters'],
    index: true
  },
  feature: {
    type: String,
    trim: true,
    maxlength: [100, 'Feature cannot exceed 100 characters']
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
  status: { 
    type: String, 
    enum: {
      values: ['pending', 'ready', 'in-progress', 'completed', 'cancelled', 'blocked'],
      message: '{VALUE} is not a valid status'
    },
    default: 'pending',
    index: true
  },
  type: {
    type: String,
    enum: ['feature', 'bug', 'enhancement', 'technical-debt', 'research', 'documentation'],
    default: 'feature',
    index: true
  },
  project: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Project', 
    required: [true, 'Project is required'],
    index: true
  },
  sprint: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Sprint'
  },
  assignedTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  // Story points and estimation
  storyPoints: {
    type: Number,
    min: [0, 'Story points cannot be negative'],
    max: [100, 'Story points cannot exceed 100']
  },
  estimatedHours: {
    type: Number,
    min: [0, 'Estimated hours cannot be negative'],
    max: [1000, 'Estimated hours cannot exceed 1000']
  },
  actualHours: {
    type: Number,
    min: [0, 'Actual hours cannot be negative'],
    default: 0
  },
  // Business value
  businessValue: {
    type: Number,
    min: [0, 'Business value cannot be negative'],
    max: [100, 'Business value cannot exceed 100'],
    default: 50
  },
  // MoSCoW prioritization
  moscowPriority: {
    type: String,
    enum: ['must-have', 'should-have', 'could-have', 'wont-have'],
    default: 'should-have'
  },
  // Ordering
  order: {
    type: Number,
    default: 0,
    index: true
  },
  // Acceptance criteria
  acceptanceCriteria: [acceptanceCriteriaSchema],
  // Dependencies
  dependencies: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ProductBacklog'
  }],
  blockedBy: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ProductBacklog'
  }],
  // Tags and labels
  tags: [{
    type: String,
    trim: true,
    lowercase: true
  }],
  labels: [{
    type: String,
    trim: true
  }],
  // Epic/Theme grouping
  epic: {
    type: String,
    trim: true
  },
  theme: {
    type: String,
    trim: true
  },
  // Comments/Discussion
  comments: [commentSchema],
  // Dates
  startDate: {
    type: Date
  },
  dueDate: {
    type: Date
  },
  completedDate: {
    type: Date
  },
  cancelledDate: {
    type: Date
  },
  // Tracking
  viewCount: {
    type: Number,
    default: 0,
    min: 0
  },
  lastViewedAt: {
    type: Date
  },
  // Archiving
  isArchived: {
    type: Boolean,
    default: false,
    index: true
  },
  archivedAt: {
    type: Date
  },
  archivedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  // Attachments
  attachments: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'File'
  }],
  // Related tasks
  relatedTasks: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Task'
  }],
  // History tracking
  statusHistory: [{
    status: {
      type: String,
      enum: ['pending', 'ready', 'in-progress', 'completed', 'cancelled', 'blocked']
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    changedAt: {
      type: Date,
      default: Date.now
    },
    reason: String
  }]
}, { 
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for better query performance
ProductBacklogSchema.index({ project: 1, status: 1, order: 1 });
ProductBacklogSchema.index({ project: 1, priority: 1, order: 1 });
ProductBacklogSchema.index({ sprint: 1, status: 1 });
ProductBacklogSchema.index({ assignedTo: 1, status: 1 });
ProductBacklogSchema.index({ type: 1, status: 1 });
ProductBacklogSchema.index({ epic: 1 });
ProductBacklogSchema.index({ createdAt: -1 });

// Compound indexes
ProductBacklogSchema.index({ project: 1, isArchived: 1, status: 1 });
ProductBacklogSchema.index({ priority: 1, businessValue: -1 });

// Text index for search
ProductBacklogSchema.index({ 
  title: 'text', 
  description: 'text', 
  userStory: 'text',
  tags: 'text' 
});

// Virtual for completion percentage
ProductBacklogSchema.virtual('completionPercentage').get(function() {
  if (!this.acceptanceCriteria || this.acceptanceCriteria.length === 0) {
    return this.status === 'completed' ? 100 : 0;
  }
  
  const completed = this.acceptanceCriteria.filter(ac => ac.isCompleted).length;
  return Math.round((completed / this.acceptanceCriteria.length) * 100);
});

// Virtual for checking if overdue
ProductBacklogSchema.virtual('isOverdue').get(function() {
  if (!this.dueDate || this.status === 'completed' || this.status === 'cancelled') {
    return false;
  }
  return new Date() > this.dueDate;
});

// Virtual for priority score (for ranking)
ProductBacklogSchema.virtual('priorityScore').get(function() {
  const priorityWeights = {
    'critical': 4,
    'high': 3,
    'medium': 2,
    'low': 1
  };
  
  const priorityValue = priorityWeights[this.priority] || 1;
  const businessValueNormalized = (this.businessValue || 50) / 100;
  
  return priorityValue * 100 + businessValueNormalized * 50;
});

// Virtual for checking if blocked
ProductBacklogSchema.virtual('isBlocked').get(function() {
  return this.status === 'blocked' || (this.blockedBy && this.blockedBy.length > 0);
});

// Virtual for time elapsed (if in progress)
ProductBacklogSchema.virtual('timeElapsed').get(function() {
  if (this.status !== 'in-progress' || !this.startDate) return 0;
  
  const now = this.completedDate || new Date();
  return Math.floor((now - this.startDate) / (1000 * 60 * 60 * 24)); // days
});

// Pre-save middleware to update status history
ProductBacklogSchema.pre('save', function(next) {
  if (this.isModified('status') && !this.isNew) {
    this.statusHistory.push({
      status: this.status,
      changedBy: this.assignedTo || this.createdBy,
      changedAt: new Date()
    });
  }
  next();
});

// Pre-save middleware to format user story
ProductBacklogSchema.pre('save', function(next) {
  if (this.isModified('userStory') && this.userStory) {
    // Auto-format user story if components are provided
    if (this.userStory.asA && this.userStory.iWant && this.userStory.soThat) {
      this.userStory.formattedStory = `As a ${this.userStory.asA}, I want ${this.userStory.iWant} so that ${this.userStory.soThat}`;
    }
  }
  next();
});

// Pre-save middleware to set completion date
ProductBacklogSchema.pre('save', function(next) {
  if (this.isModified('status')) {
    if (this.status === 'completed' && !this.completedDate) {
      this.completedDate = new Date();
    }
    if (this.status === 'cancelled' && !this.cancelledDate) {
      this.cancelledDate = new Date();
    }
    if (this.status === 'in-progress' && !this.startDate) {
      this.startDate = new Date();
    }
  }
  next();
});

// Pre-save middleware to set archived date
ProductBacklogSchema.pre('save', function(next) {
  if (this.isModified('isArchived') && this.isArchived && !this.archivedAt) {
    this.archivedAt = new Date();
  }
  next();
});

// Instance method to add acceptance criteria
ProductBacklogSchema.methods.addAcceptanceCriteria = function(description) {
  this.acceptanceCriteria.push({ description });
  return this.save();
};

// Instance method to mark acceptance criteria as complete
ProductBacklogSchema.methods.completeAcceptanceCriteria = function(criteriaId) {
  const criteria = this.acceptanceCriteria.id(criteriaId);
  if (criteria) {
    criteria.isCompleted = true;
    criteria.completedAt = new Date();
  }
  return this.save();
};

// Instance method to add comment
ProductBacklogSchema.methods.addComment = function(userId, content) {
  this.comments.push({
    user: userId,
    content,
    createdAt: new Date()
  });
  return this.save();
};

// Instance method to update priority
ProductBacklogSchema.methods.updatePriority = function(newPriority) {
  this.priority = newPriority;
  return this.save();
};

// Instance method to assign to user
ProductBacklogSchema.methods.assignTo = function(userId) {
  this.assignedTo = userId;
  return this.save();
};

// Instance method to move to sprint
ProductBacklogSchema.methods.moveToSprint = function(sprintId) {
  this.sprint = sprintId;
  this.status = 'ready';
  return this.save();
};

// Instance method to increment view count
ProductBacklogSchema.methods.incrementViews = function() {
  this.viewCount += 1;
  this.lastViewedAt = new Date();
  return this.save();
};

// Instance method to archive
ProductBacklogSchema.methods.archive = function(userId) {
  this.isArchived = true;
  this.archivedAt = new Date();
  this.archivedBy = userId;
  return this.save();
};

// Instance method to unarchive
ProductBacklogSchema.methods.unarchive = function() {
  this.isArchived = false;
  this.archivedAt = null;
  this.archivedBy = null;
  return this.save();
};

// Static method to find by project
ProductBacklogSchema.statics.findByProject = function(projectId, options = {}) {
  const query = {
    project: projectId,
    isArchived: false
  };
  
  if (options.status) {
    query.status = options.status;
  }
  
  if (options.priority) {
    query.priority = options.priority;
  }
  
  if (options.type) {
    query.type = options.type;
  }
  
  if (options.sprint) {
    query.sprint = options.sprint;
  } else if (options.unassignedOnly) {
    query.sprint = { $exists: false };
  }
  
  return this.find(query)
    .sort({ order: 1, priority: -1, businessValue: -1 })
    .populate('assignedTo', 'name email avatar')
    .populate('createdBy', 'name email')
    .populate('sprint', 'name startDate endDate');
};

// Static method to find by sprint
ProductBacklogSchema.statics.findBySprint = function(sprintId, includeCompleted = false) {
  const query = {
    sprint: sprintId,
    isArchived: false
  };
  
  if (!includeCompleted) {
    query.status = { $ne: 'completed' };
  }
  
  return this.find(query)
    .sort({ order: 1, priority: -1 })
    .populate('assignedTo', 'name email avatar')
    .populate('createdBy', 'name email');
};

// Static method to find unassigned items (not in any sprint)
ProductBacklogSchema.statics.findUnassigned = function(projectId) {
  return this.find({
    project: projectId,
    sprint: { $exists: false },
    status: { $in: ['pending', 'ready'] },
    isArchived: false
  })
  .sort({ priority: -1, businessValue: -1, order: 1 })
  .populate('assignedTo', 'name email avatar');
};

// Static method to search backlog items
ProductBacklogSchema.statics.searchItems = function(projectId, searchTerm, options = {}) {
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

// Static method to get backlog statistics
ProductBacklogSchema.statics.getBacklogStats = async function(projectId) {
  const stats = await this.aggregate([
    { 
      $match: { 
        project: mongoose.Types.ObjectId(projectId),
        isArchived: false
      } 
    },
    {
      $group: {
        _id: null,
        totalItems: { $sum: 1 },
        pendingItems: {
          $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] }
        },
        readyItems: {
          $sum: { $cond: [{ $eq: ['$status', 'ready'] }, 1, 0] }
        },
        inProgressItems: {
          $sum: { $cond: [{ $eq: ['$status', 'in-progress'] }, 1, 0] }
        },
        completedItems: {
          $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] }
        },
        blockedItems: {
          $sum: { $cond: [{ $eq: ['$status', 'blocked'] }, 1, 0] }
        },
        totalStoryPoints: { $sum: '$storyPoints' },
        avgBusinessValue: { $avg: '$businessValue' },
        byType: {
          $push: {
            type: '$type',
            count: 1
          }
        },
        byPriority: {
          $push: {
            priority: '$priority',
            count: 1
          }
        }
      }
    }
  ]);
  
  return stats[0] || {};
};

// Static method to reorder items
ProductBacklogSchema.statics.reorderItems = async function(projectId, itemOrders) {
  const bulkOps = itemOrders.map((item, index) => ({
    updateOne: {
      filter: { _id: item.id, project: projectId },
      update: { $set: { order: index } }
    }
  }));
  
  return this.bulkWrite(bulkOps);
};

// Static method to get items by epic
ProductBacklogSchema.statics.findByEpic = function(projectId, epicName) {
  return this.find({
    project: projectId,
    epic: epicName,
    isArchived: false
  })
  .sort({ order: 1, priority: -1 })
  .populate('assignedTo', 'name email avatar');
};

// Static method to find overdue items
ProductBacklogSchema.statics.findOverdue = function(projectId) {
  return this.find({
    project: projectId,
    dueDate: { $lt: new Date() },
    status: { $nin: ['completed', 'cancelled'] },
    isArchived: false
  })
  .sort({ dueDate: 1 })
  .populate('assignedTo', 'name email avatar')
  .populate('project', 'title');
};

// Static method to clean up old archived items
ProductBacklogSchema.statics.cleanupArchived = async function(daysOld = 90) {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - daysOld);
  
  return this.deleteMany({
    isArchived: true,
    archivedAt: { $lt: cutoffDate }
  });
};

module.exports = mongoose.model('ProductBacklog', ProductBacklogSchema);