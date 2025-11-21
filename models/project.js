const mongoose = require('mongoose');

/**
 * Team Member schema with role and permissions
 */
const teamMemberSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  role: {
    type: String,
    enum: ['admin', 'teamLead', 'member', 'viewer'],
    default: 'member'
  },
  joinedAt: {
    type: Date,
    default: Date.now
  },
  permissions: {
    canEdit: { type: Boolean, default: true },
    canDelete: { type: Boolean, default: false },
    canInvite: { type: Boolean, default: false },
    canManageTasks: { type: Boolean, default: true },
    canManageSprints: { type: Boolean, default: false }
  }
}, { _id: false });

/**
 * Milestone schema for project milestones
 */
const milestoneSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  description: String,
  dueDate: Date,
  isCompleted: {
    type: Boolean,
    default: false
  },
  completedAt: Date,
  tasks: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Task'
  }]
}, { _id: true });

const ProjectSchema = new mongoose.Schema({
  title: { 
    type: String, 
    required: [true, 'Title is required'],
    trim: true,
    minlength: [3, 'Title must be at least 3 characters'],
    maxlength: [200, 'Title cannot exceed 200 characters']
  },
  description: { 
    type: String, 
    required: [true, 'Description is required'],
    trim: true,
    minlength: [10, 'Description must be at least 10 characters'],
    maxlength: [2000, 'Description cannot exceed 2000 characters']
  },
  admin: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User',
    index: true
  },
  // Who created the project (ObjectId)
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    index: true
  },
  // Human-readable creator code (e.g., 'codebox01')
  createdByUserCode: {
    type: String,
    trim: true,
    lowercase: true,
    index: true
  },
  teamLead: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    index: true
  },
  team: [teamMemberSchema],
  status: {
    type: String,
    enum: {
      values: ['planning', 'active', 'on-hold', 'completed', 'cancelled', 'archived'],
      message: '{VALUE} is not a valid project status'
    },
    default: 'planning',
    index: true
  },
  priority: {
    type: String,
    enum: ['critical', 'high', 'medium', 'low'],
    default: 'medium'
  },
  visibility: {
    type: String,
    enum: ['public', 'private', 'team'],
    default: 'team'
  },
  // Dates
  startDate: {
    type: Date
  },
  endDate: {
    type: Date
  },
  completedDate: {
    type: Date
  },
  archivedDate: {
    type: Date
  },
  // Project details
  projectKey: {
    type: String,
    unique: true,
    sparse: true,
    uppercase: true,
    trim: true,
    maxlength: [10, 'Project key cannot exceed 10 characters']
  },
  category: {
    type: String,
    enum: ['web', 'mobile', 'desktop', 'api', 'infrastructure', 'data', 'design', 'other'],
    default: 'web'
  },
  tags: [{
    type: String,
    trim: true,
    lowercase: true
  }],
  // Project metrics
  budget: {
    amount: {
      type: Number,
      min: 0
    },
    currency: {
      type: String,
      default: 'USD'
    },
    spent: {
      type: Number,
      default: 0,
      min: 0
    }
  },
  // Progress tracking
  progress: {
    type: Number,
    default: 0,
    min: 0,
    max: 100
  },
  healthStatus: {
    type: String,
    enum: ['on-track', 'at-risk', 'delayed', 'blocked'],
    default: 'on-track'
  },
  // Client information
  client: {
    name: String,
    email: String,
    company: String,
    contactPerson: String
  },
  // Repository information
  repository: {
    type: {
      type: String,
      enum: ['github', 'gitlab', 'bitbucket', 'other']
    },
    url: String,
    branch: String
  },
  // Documentation
  documentationUrl: {
    type: String,
    validate: {
      validator: function(v) {
        if (!v) return true;
        return /^https?:\/\/.+/.test(v);
      },
      message: 'Documentation URL must be a valid URL'
    }
  },
  wikiUrl: {
    type: String,
    validate: {
      validator: function(v) {
        if (!v) return true;
        return /^https?:\/\/.+/.test(v);
      },
      message: 'Wiki URL must be a valid URL'
    }
  },
  // Milestones
  milestones: [milestoneSchema],
  // Settings
  settings: {
    allowPublicTasks: {
      type: Boolean,
      default: false
    },
    requireApproval: {
      type: Boolean,
      default: false
    },
    enableTimeTracking: {
      type: Boolean,
      default: true
    },
    enableNotifications: {
      type: Boolean,
      default: true
    },
    notificationChannels: {
      email: { type: Boolean, default: true },
      slack: { type: Boolean, default: false },
      discord: { type: Boolean, default: false }
    }
  },
  // Integrations
  integrations: {
    slack: {
      enabled: { type: Boolean, default: false },
      webhookUrl: String,
      channel: String
    },
    jira: {
      enabled: { type: Boolean, default: false },
      projectKey: String,
      apiUrl: String
    },
    github: {
      enabled: { type: Boolean, default: false },
      repoName: String,
      owner: String
    }
  },
  // Statistics
  stats: {
    totalTasks: { type: Number, default: 0 },
    completedTasks: { type: Number, default: 0 },
    totalSprints: { type: Number, default: 0 },
    completedSprints: { type: Number, default: 0 },
    totalMembers: { type: Number, default: 0 },
    totalFiles: { type: Number, default: 0 }
  },
  // Archive information
  isArchived: {
    type: Boolean,
    default: false,
    index: true
  },
  archivedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  archiveReason: {
    type: String,
    maxlength: [500, 'Archive reason cannot exceed 500 characters']
  },
  // Template
  isTemplate: {
    type: Boolean,
    default: false,
    index: true
  },
  templateCategory: {
    type: String
  },
  // Activity tracking
  lastActivityAt: {
    type: Date,
    default: Date.now,
    index: true
  },
  activityCount: {
    type: Number,
    default: 0
  }
}, { 
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for better query performance
// Replace legacy `owner` indexes with concrete fields
ProjectSchema.index({ admin: 1, status: 1 });
ProjectSchema.index({ teamLead: 1, status: 1 });
ProjectSchema.index({ createdBy: 1, status: 1 });
ProjectSchema.index({ 'team.user': 1, status: 1 });
ProjectSchema.index({ status: 1, priority: 1 });
ProjectSchema.index({ category: 1 });
ProjectSchema.index({ createdAt: -1 });
ProjectSchema.index({ lastActivityAt: -1 });
// Note: createdByUserCode already has index: true on the field
// Avoid duplicate index definitions to silence Mongoose warnings

// Compound indexes
ProjectSchema.index({ admin: 1, isArchived: 1 });
ProjectSchema.index({ teamLead: 1, isArchived: 1 });
ProjectSchema.index({ createdBy: 1, isArchived: 1 });
ProjectSchema.index({ 'team.user': 1, isArchived: 1 });

// Text index for search
ProjectSchema.index({ 
  title: 'text', 
  description: 'text', 
  tags: 'text',
  projectKey: 'text'
});

// Virtual for total team members
ProjectSchema.virtual('teamCount').get(function() {
  return this.team ? this.team.length : 0;
});

// Backwards-compat virtual: expose an `owner` field used by legacy code/UI
// Prefer teamLead, then admin, then createdBy
ProjectSchema.virtual('owner').get(function() {
  return this.teamLead || this.admin || this.createdBy || undefined;
});

// Virtual for checking if project is overdue
ProjectSchema.virtual('isOverdue').get(function() {
  if (!this.endDate || this.status === 'completed' || this.status === 'cancelled') {
    return false;
  }
  return new Date() > this.endDate;
});

// Virtual for days remaining
ProjectSchema.virtual('daysRemaining').get(function() {
  if (!this.endDate || this.status === 'completed' || this.status === 'cancelled') {
    return null;
  }
  const now = new Date();
  const diff = this.endDate - now;
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
});

// Virtual for completion percentage based on tasks
ProjectSchema.virtual('taskCompletionRate').get(function() {
  if (!this.stats.totalTasks || this.stats.totalTasks === 0) return 0;
  return Math.round((this.stats.completedTasks / this.stats.totalTasks) * 100);
});

// Virtual for budget utilization
ProjectSchema.virtual('budgetUtilization').get(function() {
  if (!this.budget.amount || this.budget.amount === 0) return 0;
  return Math.round((this.budget.spent / this.budget.amount) * 100);
});

// Virtual for checking if budget is exceeded
ProjectSchema.virtual('isBudgetExceeded').get(function() {
  if (!this.budget.amount) return false;
  return this.budget.spent > this.budget.amount;
});

// Virtual for active milestones
ProjectSchema.virtual('activeMilestones').get(function() {
  return this.milestones.filter(m => !m.isCompleted);
});

// Pre-save middleware to prevent owner from being in team array
ProjectSchema.pre('save', function(next) {
  try {
    if (this.team && this.team.length > 0 && this.owner) {
      const ownerId = this.owner.toString();
      this.team = this.team.filter(member => member.user?.toString() !== ownerId);
    }
    next();
  } catch (err) {
    // If owner is not defined in schema or missing, skip filtering safely
    next();
  }
});

// Pre-save middleware to update team count
ProjectSchema.pre('save', function(next) {
  if (this.isModified('team')) {
    this.stats.totalMembers = this.team.length + 1; // +1 for owner
  }
  next();
});

// Pre-save middleware to set completion date
ProjectSchema.pre('save', function(next) {
  if (this.isModified('status')) {
    if (this.status === 'completed' && !this.completedDate) {
      this.completedDate = new Date();
    }
    if (this.status === 'archived' && !this.archivedDate) {
      this.archivedDate = new Date();
      this.isArchived = true;
    }
  }
  next();
});

// Pre-save middleware to update last activity
ProjectSchema.pre('save', function(next) {
  if (this.isModified() && !this.isNew) {
    this.lastActivityAt = new Date();
    this.activityCount += 1;
  }
  next();
});

// Instance method to add team member
ProjectSchema.methods.addTeamMember = function(userId, role = 'member', permissions = {}) {
  // Check if user is already a team member
  const existing = this.team.find(m => m.user.toString() === userId.toString());
  if (existing) {
    throw new Error('User is already a team member');
  }
  
  // Check if user is the owner
  if (this.owner.toString() === userId.toString()) {
    throw new Error('Owner is automatically part of the team');
  }
  
  this.team.push({
    user: userId,
    role,
    permissions: {
      canEdit: permissions.canEdit !== undefined ? permissions.canEdit : true,
      canDelete: permissions.canDelete !== undefined ? permissions.canDelete : false,
      canInvite: permissions.canInvite !== undefined ? permissions.canInvite : false,
      canManageTasks: permissions.canManageTasks !== undefined ? permissions.canManageTasks : true,
      canManageSprints: permissions.canManageSprints !== undefined ? permissions.canManageSprints : false
    }
  });
  
  return this.save();
};

// Instance method to remove team member
ProjectSchema.methods.removeTeamMember = function(userId) {
  this.team = this.team.filter(m => m.user.toString() !== userId.toString());
  return this.save();
};

// Instance method to update team member role
ProjectSchema.methods.updateTeamMemberRole = function(userId, newRole) {
  const member = this.team.find(m => m.user.toString() === userId.toString());
  if (!member) {
    throw new Error('Team member not found');
  }
  member.role = newRole;
  return this.save();
};

// Instance method to update team member permissions
ProjectSchema.methods.updateTeamMemberPermissions = function(userId, permissions) {
  const member = this.team.find(m => m.user.toString() === userId.toString());
  if (!member) {
    throw new Error('Team member not found');
  }
  member.permissions = { ...member.permissions, ...permissions };
  return this.save();
};

// Instance method to check if user is team member
ProjectSchema.methods.isTeamMember = function(userId) {
  if (this.owner.toString() === userId.toString()) return true;
  return this.team.some(m => m.user.toString() === userId.toString());
};

// Instance method to check if user has permission
ProjectSchema.methods.hasPermission = function(userId, permission) {
  // Owner has all permissions
  if (this.owner.toString() === userId.toString()) return true;
  
  const member = this.team.find(m => m.user.toString() === userId.toString());
  if (!member) return false;
  
  // Admin has all permissions
  if (member.role === 'admin') return true;
  
  return member.permissions[permission] || false;
};

// Instance method to add milestone
ProjectSchema.methods.addMilestone = function(milestoneData) {
  this.milestones.push(milestoneData);
  return this.save();
};

// Instance method to complete milestone
ProjectSchema.methods.completeMilestone = function(milestoneId) {
  const milestone = this.milestones.id(milestoneId);
  if (milestone) {
    milestone.isCompleted = true;
    milestone.completedAt = new Date();
  }
  return this.save();
};

// Instance method to update progress
ProjectSchema.methods.updateProgress = function(newProgress) {
  this.progress = Math.max(0, Math.min(100, newProgress));
  return this.save();
};

// Instance method to update statistics
ProjectSchema.methods.updateStats = async function() {
  const Task = mongoose.model('Task');
  const Sprint = mongoose.model('Sprint');
  const File = mongoose.model('File');
  
  const [taskStats, sprintStats, fileCount] = await Promise.all([
    Task.aggregate([
      { $match: { project: this._id } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          completed: {
            $sum: { $cond: [{ $eq: ['$status', 'done'] }, 1, 0] }
          }
        }
      }
    ]),
    Sprint.aggregate([
      { $match: { project: this._id } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          completed: {
            $sum: { $cond: [{ $eq: ['$status', 'Completed'] }, 1, 0] }
          }
        }
      }
    ]),
    File.countDocuments({ project: this._id })
  ]);
  
  this.stats.totalTasks = taskStats[0]?.total || 0;
  this.stats.completedTasks = taskStats[0]?.completed || 0;
  this.stats.totalSprints = sprintStats[0]?.total || 0;
  this.stats.completedSprints = sprintStats[0]?.completed || 0;
  this.stats.totalFiles = fileCount;
  
  return this.save();
};

// Instance method to archive project
ProjectSchema.methods.archive = function(userId, reason = '') {
  this.isArchived = true;
  this.archivedDate = new Date();
  this.archivedBy = userId;
  this.archiveReason = reason;
  this.status = 'archived';
  return this.save();
};

// Instance method to unarchive project
ProjectSchema.methods.unarchive = function() {
  this.isArchived = false;
  this.archivedDate = null;
  this.archivedBy = null;
  this.archiveReason = null;
  this.status = 'active';
  return this.save();
};

// Helper to build membership filter for a user
ProjectSchema.statics.buildMembershipFilter = function(userId) {
  return {
    $or: [
      { admin: userId },
      { teamLead: userId },
      { createdBy: userId },
      { 'team.user': userId },
      // Legacy team shape support
      { team: userId }
    ]
  };
};

// Static method to find projects by "owner" concept (admin/teamLead/createdBy)
ProjectSchema.statics.findByOwner = function(ownerId, includeArchived = false) {
  const query = this.buildMembershipFilter(ownerId);
  if (!includeArchived) {
    query.isArchived = false;
  }
  
  return this.find(query)
    .sort({ lastActivityAt: -1 })
    .populate('admin', 'name email avatar')
    .populate('teamLead', 'name email avatar')
    .populate('createdBy', 'name email avatar')
    .populate('team.user', 'name email avatar');
};

// Static method to find projects where user is team member
ProjectSchema.statics.findByTeamMember = function(userId, includeArchived = false) {
  const query = this.buildMembershipFilter(userId);
  
  if (!includeArchived) {
    query.isArchived = false;
  }
  
  return this.find(query)
    .sort({ lastActivityAt: -1 })
    .populate('admin', 'name email avatar')
    .populate('teamLead', 'name email avatar')
    .populate('createdBy', 'name email avatar')
    .populate('team.user', 'name email avatar');
};

// Static method to find active projects
ProjectSchema.statics.findActive = function() {
  return this.find({
    status: 'active',
    isArchived: false
  })
  .sort({ priority: -1, lastActivityAt: -1 })
  .populate('owner', 'name email avatar');
};

// Static method to search projects
ProjectSchema.statics.searchProjects = function(searchTerm, userId, options = {}) {
  const query = {
    $text: { $search: searchTerm },
    ...this.buildMembershipFilter(userId),
    isArchived: false
  };
  
  if (options.status) {
    query.status = options.status;
  }
  
  if (options.category) {
    query.category = options.category;
  }
  
  return this.find(query, { score: { $meta: 'textScore' } })
    .sort({ score: { $meta: 'textScore' } })
    .limit(options.limit || 50)
  .populate('admin', 'name email avatar')
  .populate('teamLead', 'name email avatar')
  .populate('createdBy', 'name email avatar');
};

// Static method to get project statistics
ProjectSchema.statics.getProjectStatistics = async function(userId = null) {
  const matchStage = {};
  
  if (userId) {
    matchStage.$or = [
      { admin: mongoose.Types.ObjectId(userId) },
      { teamLead: mongoose.Types.ObjectId(userId) },
      { createdBy: mongoose.Types.ObjectId(userId) },
      { 'team.user': mongoose.Types.ObjectId(userId) },
      { team: mongoose.Types.ObjectId(userId) }
    ];
  }
  
  const stats = await this.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: null,
        totalProjects: { $sum: 1 },
        activeProjects: {
          $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] }
        },
        completedProjects: {
          $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] }
        },
        archivedProjects: {
          $sum: { $cond: ['$isArchived', 1, 0] }
        },
        avgProgress: { $avg: '$progress' },
        totalTasks: { $sum: '$stats.totalTasks' },
        completedTasks: { $sum: '$stats.completedTasks' }
      }
    }
  ]);
  
  return stats[0] || {};
};

// Static method to find overdue projects
ProjectSchema.statics.findOverdue = function(userId) {
  return this.find({
    ...this.buildMembershipFilter(userId),
    endDate: { $lt: new Date() },
    status: { $in: ['planning', 'active'] },
    isArchived: false
  })
  .sort({ endDate: 1 })
  .populate('admin', 'name email avatar')
  .populate('teamLead', 'name email avatar')
  .populate('createdBy', 'name email avatar');
};

// Static method to create from template
ProjectSchema.statics.createFromTemplate = async function(templateId, projectData) {
  const template = await this.findById(templateId);
  if (!template || !template.isTemplate) {
    throw new Error('Template not found');
  }
  
  const newProject = new this({
    ...projectData,
    settings: template.settings,
    category: template.category,
    isTemplate: false
  });
  
  return newProject.save();
};

module.exports = mongoose.model('Project', ProjectSchema);