const mongoose = require('mongoose');

/**
 * Action schema for notification actions (e.g., "View Task", "Accept Invitation")
 */
const actionSchema = new mongoose.Schema({
  label: {
    type: String,
    required: true
  },
  url: {
    type: String,
    required: true
  },
  type: {
    type: String,
    enum: ['primary', 'secondary', 'danger'],
    default: 'primary'
  }
}, { _id: false });

const NotificationSchema = new mongoose.Schema({
  title: { 
    type: String, 
    required: [true, 'Title is required'],
    trim: true,
    maxlength: [200, 'Title cannot exceed 200 characters']
  },
  message: { 
    type: String, 
    required: [true, 'Message is required'],
    trim: true,
    maxlength: [1000, 'Message cannot exceed 1000 characters']
  },
  type: { 
    type: String, 
    enum: {
      values: ['info', 'success', 'warning', 'error', 'task', 'project', 'call', 'message', 'mention', 'deadline', 'invitation', 'system'],
      message: '{VALUE} is not a valid notification type'
    },
    default: 'info',
    index: true
  },
  priority: {
    type: String,
    enum: ['low', 'normal', 'high', 'urgent'],
    default: 'normal',
    index: true
  },
  category: {
    type: String,
    enum: ['general', 'task_management', 'collaboration', 'security', 'system', 'billing'],
    default: 'general'
  },
  userId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User', 
    required: [true, 'User ID is required'],
    index: true
  },
  fromUser: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  // Related entities
  projectId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Project',
    index: true
  },
  taskId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Task',
    index: true
  },
  callId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Call'
  },
  messageId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Message'
  },
  chatRoomId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ChatRoom'
  },
  sprintId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Sprint'
  },
  // Status tracking
  isRead: { 
    type: Boolean, 
    default: false,
    index: true
  },
  readAt: { 
    type: Date
  },
  isDelivered: {
    type: Boolean,
    default: false
  },
  deliveredAt: {
    type: Date
  },
  isSeen: {
    type: Boolean,
    default: false
  },
  seenAt: {
    type: Date
  },
  // Actions
  actions: [actionSchema],
  actionUrl: {
    type: String,
    maxlength: [500, 'Action URL cannot exceed 500 characters']
  },
  // Rich content
  icon: {
    type: String
  },
  image: {
    type: String,
    validate: {
      validator: function(v) {
        if (!v) return true;
        return /^https?:\/\/.+/.test(v);
      },
      message: 'Image must be a valid URL'
    }
  },
  metadata: {
    type: Map,
    of: mongoose.Schema.Types.Mixed,
    default: {}
  },
  // Delivery channels
  channels: {
    push: {
      sent: { type: Boolean, default: false },
      sentAt: Date,
      status: {
        type: String,
        enum: ['pending', 'sent', 'delivered', 'failed']
      },
      error: String
    },
    email: {
      sent: { type: Boolean, default: false },
      sentAt: Date,
      status: {
        type: String,
        enum: ['pending', 'sent', 'delivered', 'opened', 'clicked', 'bounced', 'failed']
      },
      error: String
    },
    sms: {
      sent: { type: Boolean, default: false },
      sentAt: Date,
      status: {
        type: String,
        enum: ['pending', 'sent', 'delivered', 'failed']
      },
      error: String
    }
  },
  // Expiration
  expiresAt: {
    type: Date,
    index: true
  },
  // Grouping
  groupKey: {
    type: String,
    index: true
  },
  groupCount: {
    type: Number,
    default: 1,
    min: 1
  },
  // Archived/dismissed
  isArchived: {
    type: Boolean,
    default: false,
    index: true
  },
  archivedAt: {
    type: Date
  },
  isDismissed: {
    type: Boolean,
    default: false
  },
  dismissedAt: {
    type: Date
  },
  // Scheduled notifications
  isScheduled: {
    type: Boolean,
    default: false
  },
  scheduledFor: {
    type: Date,
    index: true
  },
  // Retry logic for failed deliveries
  retryCount: {
    type: Number,
    default: 0,
    min: 0,
    max: 3
  },
  lastRetryAt: {
    type: Date
  }
}, { 
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for efficient queries
NotificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
NotificationSchema.index({ userId: 1, isArchived: 1, createdAt: -1 });
NotificationSchema.index({ userId: 1, type: 1, isRead: 1 });
NotificationSchema.index({ userId: 1, priority: 1, isRead: 1 });
NotificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 2592000 }); // Auto-delete after 30 days
// Field-level index on expiresAt is already defined; avoid redefining to prevent duplicates

// Compound indexes
NotificationSchema.index({ groupKey: 1, userId: 1, isRead: 1 });
NotificationSchema.index({ isScheduled: 1, scheduledFor: 1 });

// Virtual for checking if notification has expired
NotificationSchema.virtual('isExpired').get(function() {
  return this.expiresAt && new Date() > this.expiresAt;
});

// Virtual for checking if notification is urgent
NotificationSchema.virtual('isUrgent').get(function() {
  return this.priority === 'urgent' || this.priority === 'high';
});

// Virtual for time since creation
NotificationSchema.virtual('timeAgo').get(function() {
  const now = new Date();
  const diff = now - this.createdAt;
  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  
  if (days > 0) return `${days}d ago`;
  if (hours > 0) return `${hours}h ago`;
  if (minutes > 0) return `${minutes}m ago`;
  return 'just now';
});

// Virtual for checking if any channel succeeded
NotificationSchema.virtual('isDeliveredToAnyChannel').get(function() {
  return this.channels.push.sent || this.channels.email.sent || this.channels.sms.sent;
});

// Pre-save middleware to set readAt timestamp
NotificationSchema.pre('save', function(next) {
  if (this.isModified('isRead') && this.isRead && !this.readAt) {
    this.readAt = new Date();
  }
  next();
});

// Pre-save middleware to set deliveredAt timestamp
NotificationSchema.pre('save', function(next) {
  if (this.isModified('isDelivered') && this.isDelivered && !this.deliveredAt) {
    this.deliveredAt = new Date();
  }
  next();
});

// Pre-save middleware to set seenAt timestamp
NotificationSchema.pre('save', function(next) {
  if (this.isModified('isSeen') && this.isSeen && !this.seenAt) {
    this.seenAt = new Date();
  }
  next();
});

// Pre-save middleware to set archivedAt timestamp
NotificationSchema.pre('save', function(next) {
  if (this.isModified('isArchived') && this.isArchived && !this.archivedAt) {
    this.archivedAt = new Date();
  }
  next();
});

// Pre-save middleware to set dismissedAt timestamp
NotificationSchema.pre('save', function(next) {
  if (this.isModified('isDismissed') && this.isDismissed && !this.dismissedAt) {
    this.dismissedAt = new Date();
  }
  next();
});

// Instance method to mark as read
NotificationSchema.methods.markAsRead = function() {
  this.isRead = true;
  this.readAt = new Date();
  return this.save();
};

// Instance method to mark as delivered
NotificationSchema.methods.markAsDelivered = function() {
  this.isDelivered = true;
  this.deliveredAt = new Date();
  return this.save();
};

// Instance method to mark as seen
NotificationSchema.methods.markAsSeen = function() {
  this.isSeen = true;
  this.seenAt = new Date();
  return this.save();
};

// Instance method to archive notification
NotificationSchema.methods.archive = function() {
  this.isArchived = true;
  this.archivedAt = new Date();
  return this.save();
};

// Instance method to dismiss notification
NotificationSchema.methods.dismiss = function() {
  this.isDismissed = true;
  this.dismissedAt = new Date();
  return this.save();
};

// Instance method to update channel status
NotificationSchema.methods.updateChannelStatus = function(channel, status, error = null) {
  if (!['push', 'email', 'sms'].includes(channel)) {
    throw new Error('Invalid channel');
  }
  
  this.channels[channel].status = status;
  this.channels[channel].sent = ['sent', 'delivered', 'opened', 'clicked'].includes(status);
  this.channels[channel].sentAt = new Date();
  
  if (error) {
    this.channels[channel].error = error;
  }
  
  return this.save();
};

// Instance method to increment retry count
NotificationSchema.methods.incrementRetry = function() {
  if (this.retryCount < 3) {
    this.retryCount += 1;
    this.lastRetryAt = new Date();
    return this.save();
  }
  throw new Error('Maximum retry count reached');
};

// Static method to find notifications for user
NotificationSchema.statics.findForUser = function(userId, options = {}) {
  const query = {
    userId
  };
  
  // Filter by read status
  if (options.unreadOnly) {
    query.isRead = false;
  }
  
  // Filter by type
  if (options.type) {
    query.type = options.type;
  }
  
  // Filter by priority
  if (options.priority) {
    query.priority = options.priority;
  }
  
  // Exclude archived unless requested
  if (!options.includeArchived) {
    query.isArchived = false;
  }
  
  // Exclude expired
  if (!options.includeExpired) {
    query.$or = [
      { expiresAt: { $exists: false } },
      { expiresAt: { $gt: new Date() } }
    ];
  }
  
  return this.find(query)
    .sort({ priority: -1, createdAt: -1 })
    .limit(options.limit || 50)
    .skip(options.skip || 0)
    .populate('fromUser', 'name email avatar')
    .populate('projectId', 'title')
    .populate('taskId', 'title');
};

// Static method to get unread count
NotificationSchema.statics.getUnreadCount = function(userId, options = {}) {
  const query = {
    userId,
    isRead: false,
    isArchived: false
  };
  
  if (options.type) {
    query.type = options.type;
  }
  
  // Exclude expired
  query.$or = [
    { expiresAt: { $exists: false } },
    { expiresAt: { $gt: new Date() } }
  ];
  
  return this.countDocuments(query);
};

// Static method to mark all as read for user
NotificationSchema.statics.markAllAsRead = async function(userId, options = {}) {
  const query = {
    userId,
    isRead: false
  };
  
  if (options.type) {
    query.type = options.type;
  }
  
  return this.updateMany(query, {
    $set: {
      isRead: true,
      readAt: new Date()
    }
  });
};

// Static method to archive old read notifications
NotificationSchema.statics.archiveOldRead = async function(userId, daysOld = 7) {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - daysOld);
  
  return this.updateMany(
    {
      userId,
      isRead: true,
      readAt: { $lt: cutoffDate },
      isArchived: false
    },
    {
      $set: {
        isArchived: true,
        archivedAt: new Date()
      }
    }
  );
};

// Static method to create grouped notification
NotificationSchema.statics.createGrouped = async function(notificationData) {
  const { groupKey, userId } = notificationData;
  
  if (!groupKey) {
    // No grouping, create normal notification
    return this.create(notificationData);
  }
  
  // Find existing notification with same group key
  const existing = await this.findOne({
    groupKey,
    userId,
    isRead: false,
    isArchived: false
  });
  
  if (existing) {
    // Update existing notification
    existing.groupCount += 1;
    existing.message = notificationData.message || existing.message;
    existing.updatedAt = new Date();
    return existing.save();
  }
  
  // Create new grouped notification
  return this.create(notificationData);
};

// Static method to find scheduled notifications ready to send
NotificationSchema.statics.findScheduledToSend = function() {
  return this.find({
    isScheduled: true,
    scheduledFor: { $lte: new Date() },
    isDelivered: false
  });
};

// Static method to find failed notifications for retry
NotificationSchema.statics.findFailedForRetry = function() {
  const retryAfter = new Date(Date.now() - 5 * 60 * 1000); // 5 minutes ago
  
  return this.find({
    retryCount: { $lt: 3 },
    $or: [
      { 'channels.push.status': 'failed' },
      { 'channels.email.status': 'failed' },
      { 'channels.sms.status': 'failed' }
    ],
    $or: [
      { lastRetryAt: { $exists: false } },
      { lastRetryAt: { $lt: retryAfter } }
    ]
  }).limit(100);
};

// Static method to get notification statistics
NotificationSchema.statics.getStatistics = async function(userId = null, startDate = null, endDate = null) {
  const matchStage = {};
  
  if (userId) {
    matchStage.userId = mongoose.Types.ObjectId(userId);
  }
  
  if (startDate || endDate) {
    matchStage.createdAt = {};
    if (startDate) matchStage.createdAt.$gte = new Date(startDate);
    if (endDate) matchStage.createdAt.$lte = new Date(endDate);
  }
  
  const stats = await this.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: null,
        totalNotifications: { $sum: 1 },
        unreadNotifications: {
          $sum: { $cond: ['$isRead', 0, 1] }
        },
        readNotifications: {
          $sum: { $cond: ['$isRead', 1, 0] }
        },
        archivedNotifications: {
          $sum: { $cond: ['$isArchived', 1, 0] }
        },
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
        },
        pushSent: {
          $sum: { $cond: ['$channels.push.sent', 1, 0] }
        },
        emailSent: {
          $sum: { $cond: ['$channels.email.sent', 1, 0] }
        },
        smsSent: {
          $sum: { $cond: ['$channels.sms.sent', 1, 0] }
        }
      }
    }
  ]);
  
  return stats[0] || {};
};

// Static method to clean up old archived notifications
NotificationSchema.statics.cleanupOld = async function(daysOld = 30) {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - daysOld);
  
  return this.deleteMany({
    $or: [
      { isArchived: true, archivedAt: { $lt: cutoffDate } },
      { isRead: true, readAt: { $lt: cutoffDate } }
    ]
  });
};

// Static method to clean up expired notifications
NotificationSchema.statics.cleanupExpired = async function() {
  return this.deleteMany({
    expiresAt: { $lt: new Date() }
  });
};

module.exports = mongoose.model('Notification', NotificationSchema);