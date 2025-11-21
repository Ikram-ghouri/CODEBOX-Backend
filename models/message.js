const mongoose = require('mongoose');

/**
 * Reaction schema for message reactions
 */
const reactionSchema = new mongoose.Schema({
  emoji: {
    type: String,
    required: true
  },
  users: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }]
}, { _id: false });

/**
 * Mention schema for tracking @mentions
 */
const mentionSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  startIndex: Number,
  endIndex: Number
}, { _id: false });

/**
 * Message schema representing a chat message with rich features.
 */
const MessageSchema = new mongoose.Schema({
  chatRoom: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'ChatRoom', 
    required: [true, 'Chat room is required'],
    index: true
  },
  sender: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User',
    required: function() {
      return !this.isAIGenerated; // Required unless AI-generated
    }
  },
  content: { 
    type: String, 
    required: [true, 'Message content is required'],
    trim: true,
    maxlength: [5000, 'Message cannot exceed 5000 characters']
  },
  type: { 
    type: String, 
    enum: {
      values: ['text', 'image', 'video', 'audio', 'file', 'system', 'ai-response', 'code', 'link'],
      message: '{VALUE} is not a valid message type'
    },
    default: 'text' 
  },
  // AI-related fields
  isAIGenerated: { 
    type: Boolean, 
    default: false,
    index: true
  },
  aiMetadata: {
    model: { type: String },
    tokens: { type: Number },
    responseTime: { type: Number }, // in milliseconds
    temperature: { type: Number },
    prompt: { type: String },
    systemPrompt: { type: String }
  },
  // Reply/Thread support
  replyTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Message'
  },
  threadId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Message'
  },
  replyCount: {
    type: Number,
    default: 0,
    min: 0
  },
  // Attachments
  attachments: [{
    file: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'File'
    },
    url: String,
    filename: String,
    mimetype: String,
    size: Number,
    thumbnail: String
  }],
  // Rich content
  links: [{
    url: String,
    title: String,
    description: String,
    image: String,
    domain: String
  }],
  // Mentions
  mentions: [mentionSchema],
  // Reactions
  reactions: [reactionSchema],
  // Message status
  status: {
    type: String,
    enum: ['sending', 'sent', 'delivered', 'read', 'failed'],
    default: 'sent'
  },
  isEdited: {
    type: Boolean,
    default: false
  },
  editedAt: {
    type: Date
  },
  editHistory: [{
    content: String,
    editedAt: {
      type: Date,
      default: Date.now
    }
  }],
  isDeleted: {
    type: Boolean,
    default: false
  },
  deletedAt: {
    type: Date
  },
  deletedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  isPinned: {
    type: Boolean,
    default: false,
    index: true
  },
  pinnedAt: {
    type: Date
  },
  pinnedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  // Read receipts
  readBy: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    readAt: {
      type: Date,
      default: Date.now
    }
  }],
  // Delivery tracking
  deliveredTo: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    deliveredAt: {
      type: Date,
      default: Date.now
    }
  }],
  // Moderation
  isReported: {
    type: Boolean,
    default: false
  },
  reportedBy: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    reason: String,
    reportedAt: {
      type: Date,
      default: Date.now
    }
  }],
  isModerated: {
    type: Boolean,
    default: false
  },
  moderatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  moderatedAt: {
    type: Date
  },
  moderationReason: {
    type: String
  },
  // Metadata
  metadata: {
    ipAddress: String,
    userAgent: String,
    platform: String,
    clientVersion: String
  }
}, { 
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for better query performance
MessageSchema.index({ chatRoom: 1, createdAt: -1 });
MessageSchema.index({ sender: 1, createdAt: -1 });
MessageSchema.index({ threadId: 1, createdAt: 1 });
MessageSchema.index({ replyTo: 1 });
MessageSchema.index({ isDeleted: 1 });
MessageSchema.index({ isPinned: 1, chatRoom: 1 });
MessageSchema.index({ 'mentions.user': 1 });
MessageSchema.index({ status: 1 });

// Compound indexes
MessageSchema.index({ chatRoom: 1, isDeleted: 1, createdAt: -1 });
MessageSchema.index({ sender: 1, type: 1, createdAt: -1 });

// Text index for search
MessageSchema.index({ content: 'text' });

// Virtual for total reactions count
MessageSchema.virtual('totalReactions').get(function() {
  if (!this.reactions || this.reactions.length === 0) return 0;
  return this.reactions.reduce((total, reaction) => total + reaction.users.length, 0);
});

// Virtual for checking if message is a thread starter
MessageSchema.virtual('isThread').get(function() {
  return this.replyCount > 0;
});

// Virtual for checking if message has attachments
MessageSchema.virtual('hasAttachments').get(function() {
  return this.attachments && this.attachments.length > 0;
});

// Virtual for checking if message has been read by all
MessageSchema.virtual('isReadByAll').get(function() {
  // This would need the chat room member count for accurate calculation
  return false; // Placeholder
});

// Virtual for formatted content (without deleted text)
MessageSchema.virtual('displayContent').get(function() {
  if (this.isDeleted) {
    return '[Message deleted]';
  }
  if (this.isModerated) {
    return '[Message removed by moderator]';
  }
  return this.content;
});

// Pre-save middleware to update chat room's last message
MessageSchema.pre('save', async function(next) {
  if (this.isNew && !this.isDeleted) {
    try {
      const ChatRoom = mongoose.model('ChatRoom');
      await ChatRoom.findByIdAndUpdate(this.chatRoom, {
        lastMessage: {
          content: this.content,
          sender: this.sender,
          timestamp: this.createdAt,
          type: this.type
        },
        $inc: { messageCount: 1 },
        lastActivity: new Date()
      });
    } catch (error) {
      console.error('Error updating chat room last message:', error);
    }
  }
  next();
});

// Pre-save middleware to track edit history
MessageSchema.pre('save', function(next) {
  if (this.isModified('content') && !this.isNew && !this.isDeleted) {
    if (!this.isEdited) {
      // First edit - save original content
      this.editHistory.push({
        content: this.content,
        editedAt: new Date()
      });
    }
    this.isEdited = true;
    this.editedAt = new Date();
  }
  next();
});

// Pre-save middleware to increment reply count
MessageSchema.pre('save', async function(next) {
  if (this.isNew && this.replyTo) {
    try {
      await this.constructor.findByIdAndUpdate(this.replyTo, {
        $inc: { replyCount: 1 }
      });
    } catch (error) {
      console.error('Error incrementing reply count:', error);
    }
  }
  next();
});

// Instance method to add reaction
MessageSchema.methods.addReaction = function(userId, emoji) {
  let reaction = this.reactions.find(r => r.emoji === emoji);
  
  if (reaction) {
    // Check if user already reacted with this emoji
    if (!reaction.users.includes(userId)) {
      reaction.users.push(userId);
    }
  } else {
    // Create new reaction
    this.reactions.push({
      emoji,
      users: [userId]
    });
  }
  
  return this.save();
};

// Instance method to remove reaction
MessageSchema.methods.removeReaction = function(userId, emoji) {
  const reaction = this.reactions.find(r => r.emoji === emoji);
  
  if (reaction) {
    reaction.users = reaction.users.filter(id => id.toString() !== userId.toString());
    
    // Remove reaction if no users left
    if (reaction.users.length === 0) {
      this.reactions = this.reactions.filter(r => r.emoji !== emoji);
    }
  }
  
  return this.save();
};

// Instance method to mark as read by user
MessageSchema.methods.markAsRead = function(userId) {
  // Check if already marked as read
  const alreadyRead = this.readBy.some(r => r.user.toString() === userId.toString());
  
  if (!alreadyRead) {
    this.readBy.push({
      user: userId,
      readAt: new Date()
    });
  }
  
  return this.save();
};

// Instance method to mark as delivered to user
MessageSchema.methods.markAsDelivered = function(userId) {
  const alreadyDelivered = this.deliveredTo.some(d => d.user.toString() === userId.toString());
  
  if (!alreadyDelivered) {
    this.deliveredTo.push({
      user: userId,
      deliveredAt: new Date()
    });
  }
  
  return this.save();
};

// Instance method to pin message
MessageSchema.methods.pin = function(userId) {
  this.isPinned = true;
  this.pinnedAt = new Date();
  this.pinnedBy = userId;
  return this.save();
};

// Instance method to unpin message
MessageSchema.methods.unpin = function() {
  this.isPinned = false;
  this.pinnedAt = null;
  this.pinnedBy = null;
  return this.save();
};

// Instance method to edit message
MessageSchema.methods.editContent = function(newContent) {
  // Save current content to history
  this.editHistory.push({
    content: this.content,
    editedAt: new Date()
  });
  
  this.content = newContent;
  this.isEdited = true;
  this.editedAt = new Date();
  
  return this.save();
};

// Instance method to soft delete message
MessageSchema.methods.softDelete = function(userId) {
  this.isDeleted = true;
  this.deletedAt = new Date();
  this.deletedBy = userId;
  return this.save();
};

// Instance method to report message
MessageSchema.methods.report = function(userId, reason) {
  this.isReported = true;
  this.reportedBy.push({
    user: userId,
    reason,
    reportedAt: new Date()
  });
  return this.save();
};

// Instance method to moderate message
MessageSchema.methods.moderate = function(userId, reason) {
  this.isModerated = true;
  this.moderatedBy = userId;
  this.moderatedAt = new Date();
  this.moderationReason = reason;
  return this.save();
};

// Static method to find messages by chat room
MessageSchema.statics.findByChatRoom = function(chatRoomId, options = {}) {
  const query = {
    chatRoom: chatRoomId,
    isDeleted: false
  };
  
  const limit = options.limit || 50;
  const skip = options.skip || 0;
  
  return this.find(query)
    .sort({ createdAt: options.ascending ? 1 : -1 })
    .skip(skip)
    .limit(limit)
    .populate('sender', 'name email avatar')
    .populate('replyTo', 'content sender')
    .populate('mentions.user', 'name email');
};

// Static method to find thread messages
MessageSchema.statics.findThreadMessages = function(threadId) {
  return this.find({
    $or: [
      { _id: threadId },
      { threadId: threadId }
    ],
    isDeleted: false
  })
  .sort({ createdAt: 1 })
  .populate('sender', 'name email avatar');
};

// Static method to find pinned messages
MessageSchema.statics.findPinnedMessages = function(chatRoomId) {
  return this.find({
    chatRoom: chatRoomId,
    isPinned: true,
    isDeleted: false
  })
  .sort({ pinnedAt: -1 })
  .populate('sender', 'name email avatar')
  .populate('pinnedBy', 'name email');
};

// Static method to search messages
MessageSchema.statics.searchMessages = function(chatRoomId, searchTerm, options = {}) {
  const query = {
    chatRoom: chatRoomId,
    $text: { $search: searchTerm },
    isDeleted: false
  };
  
  if (options.type) {
    query.type = options.type;
  }
  
  if (options.sender) {
    query.sender = options.sender;
  }
  
  return this.find(query, { score: { $meta: 'textScore' } })
    .sort({ score: { $meta: 'textScore' } })
    .limit(options.limit || 50)
    .populate('sender', 'name email avatar');
};

// Static method to find messages with mentions for user
MessageSchema.statics.findMentionsForUser = function(userId, options = {}) {
  return this.find({
    'mentions.user': userId,
    isDeleted: false
  })
  .sort({ createdAt: -1 })
  .limit(options.limit || 50)
  .populate('sender', 'name email avatar')
  .populate('chatRoom', 'name type');
};

// Static method to find unread messages for user in chat room
MessageSchema.statics.findUnreadForUser = function(chatRoomId, userId, lastReadDate) {
  return this.find({
    chatRoom: chatRoomId,
    createdAt: { $gt: lastReadDate },
    sender: { $ne: userId },
    isDeleted: false
  })
  .sort({ createdAt: 1 })
  .populate('sender', 'name email avatar');
};

// Static method to get message statistics
MessageSchema.statics.getMessageStats = async function(chatRoomId = null, startDate = null, endDate = null) {
  const matchStage = { isDeleted: false };
  
  if (chatRoomId) {
    matchStage.chatRoom = mongoose.Types.ObjectId(chatRoomId);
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
        totalMessages: { $sum: 1 },
        textMessages: {
          $sum: { $cond: [{ $eq: ['$type', 'text'] }, 1, 0] }
        },
        mediaMessages: {
          $sum: { $cond: [{ $in: ['$type', ['image', 'video', 'audio', 'file']] }, 1, 0] }
        },
        aiMessages: {
          $sum: { $cond: ['$isAIGenerated', 1, 0] }
        },
        editedMessages: {
          $sum: { $cond: ['$isEdited', 1, 0] }
        },
        pinnedMessages: {
          $sum: { $cond: ['$isPinned', 1, 0] }
        },
        totalReactions: {
          $sum: { $size: '$reactions' }
        },
        messagesWithAttachments: {
          $sum: { $cond: [{ $gt: [{ $size: '$attachments' }, 0] }, 1, 0] }
        }
      }
    }
  ]);
  
  return stats[0] || {};
};

// Static method to clean up old deleted messages
MessageSchema.statics.cleanupDeletedMessages = async function(daysOld = 30) {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - daysOld);
  
  return this.deleteMany({
    isDeleted: true,
    deletedAt: { $lt: cutoffDate }
  });
};

module.exports = mongoose.model('Message', MessageSchema);