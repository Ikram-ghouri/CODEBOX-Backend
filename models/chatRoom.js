const mongoose = require('mongoose');

/**
 * ChatRoom schema representing a group chat or direct message channel.
 * Includes name, members, type, permissions, and activity tracking.
 */
const ChatRoomSchema = new mongoose.Schema({
  name: { 
    type: String, 
    required: [true, 'Chat room name is required'],
    trim: true,
    maxlength: [100, 'Name cannot exceed 100 characters']
  },
  description: {
    type: String,
    trim: true,
    maxlength: [500, 'Description cannot exceed 500 characters']
  },
  type: { 
    type: String, 
    enum: {
      values: ['group', 'direct', 'project', 'team', 'announcement'],
      message: '{VALUE} is not a valid chat room type'
    },
    default: 'group',
    required: true
  },
  members: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    role: {
      type: String,
      enum: ['owner', 'admin', 'moderator', 'member'],
      default: 'member'
    },
    joinedAt: {
      type: Date,
      default: Date.now
    },
    lastRead: {
      type: Date,
      default: Date.now
    },
    notifications: {
      type: String,
      enum: ['all', 'mentions', 'none'],
      default: 'all'
    },
    isMuted: {
      type: Boolean,
      default: false
    },
    isPinned: {
      type: Boolean,
      default: false
    }
  }],
  owner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Chat room owner is required']
  },
  avatar: {
    type: String,
    validate: {
      validator: function(v) {
        if (!v) return true;
        return /^https?:\/\/.+/.test(v);
      },
      message: 'Avatar must be a valid URL'
    }
  },
  project: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Project'
  },
  task: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Task'
  },
  isPrivate: {
    type: Boolean,
    default: false
  },
  isArchived: {
    type: Boolean,
    default: false
  },
  archivedAt: {
    type: Date
  },
  maxMembers: {
    type: Number,
    default: 100,
    min: [2, 'At least 2 members required'],
    max: [500, 'Cannot exceed 500 members']
  },
  settings: {
    allowFileSharing: {
      type: Boolean,
      default: true
    },
    allowLinks: {
      type: Boolean,
      default: true
    },
    requireApproval: {
      type: Boolean,
      default: false
    },
    onlyAdminsCanPost: {
      type: Boolean,
      default: false
    },
    allowReactions: {
      type: Boolean,
      default: true
    }
  },
  lastMessage: {
    content: String,
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    timestamp: Date,
    type: {
      type: String,
      enum: ['text', 'image', 'video', 'file', 'ai-response'],
      default: 'text'
    }
  },
  messageCount: {
    type: Number,
    default: 0,
    min: 0
  },
  lastActivity: {
    type: Date,
    default: Date.now
  },
  tags: [{
    type: String,
    trim: true,
    lowercase: true
  }],
  pinnedMessages: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Message'
  }]
}, { 
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for better query performance
ChatRoomSchema.index({ 'members.user': 1 });
ChatRoomSchema.index({ owner: 1 });
ChatRoomSchema.index({ type: 1 });
ChatRoomSchema.index({ project: 1 });
ChatRoomSchema.index({ isArchived: 1 });
ChatRoomSchema.index({ lastActivity: -1 });
ChatRoomSchema.index({ createdAt: -1 });

// Compound indexes
ChatRoomSchema.index({ type: 1, isArchived: 1 });
ChatRoomSchema.index({ 'members.user': 1, isArchived: 1 });

// Text index for search
ChatRoomSchema.index({ name: 'text', description: 'text', tags: 'text' });

// Virtual for total member count
ChatRoomSchema.virtual('memberCount').get(function() {
  return this.members ? this.members.length : 0;
});

// Virtual for active member count (not muted)
ChatRoomSchema.virtual('activeMemberCount').get(function() {
  return this.members ? this.members.filter(m => !m.isMuted).length : 0;
});

// Virtual for checking if room is full
ChatRoomSchema.virtual('isFull').get(function() {
  return this.memberCount >= this.maxMembers;
});

// Virtual for unread message count (requires context - calculated in methods)
ChatRoomSchema.virtual('unreadCount').get(function() {
  // This should be calculated based on user context
  return 0;
});

// Virtual for checking if room is direct message
ChatRoomSchema.virtual('isDirectMessage').get(function() {
  return this.type === 'direct';
});

// Pre-save middleware to update last activity
ChatRoomSchema.pre('save', function(next) {
  if (this.isModified() && !this.isNew) {
    this.lastActivity = new Date();
  }
  next();
});

// Pre-save middleware to validate direct messages have exactly 2 members
ChatRoomSchema.pre('save', function(next) {
  if (this.type === 'direct' && this.members.length !== 2) {
    return next(new Error('Direct messages must have exactly 2 members'));
  }
  next();
});

// Pre-save middleware to set owner as admin in members
ChatRoomSchema.pre('save', function(next) {
  const ownerMember = this.members.find(m => m.user.toString() === this.owner.toString());
  if (ownerMember && ownerMember.role !== 'owner') {
    ownerMember.role = 'owner';
  }
  next();
});

// Pre-save middleware to set archived date
ChatRoomSchema.pre('save', function(next) {
  if (this.isModified('isArchived') && this.isArchived && !this.archivedAt) {
    this.archivedAt = new Date();
  }
  if (this.isModified('isArchived') && !this.isArchived) {
    this.archivedAt = null;
  }
  next();
});

// Instance method to add member
ChatRoomSchema.methods.addMember = function(userId, role = 'member') {
  // Check if room is full
  if (this.isFull) {
    throw new Error('Chat room is full');
  }
  
  // Check if member already exists
  const existingMember = this.members.find(m => m.user.toString() === userId.toString());
  if (existingMember) {
    throw new Error('User is already a member');
  }
  
  // Add member
  this.members.push({
    user: userId,
    role,
    joinedAt: new Date(),
    lastRead: new Date()
  });
  
  return this.save();
};

// Instance method to remove member
ChatRoomSchema.methods.removeMember = function(userId) {
  // Cannot remove from direct messages
  if (this.type === 'direct') {
    throw new Error('Cannot remove members from direct messages');
  }
  
  // Cannot remove owner
  if (this.owner.toString() === userId.toString()) {
    throw new Error('Cannot remove the owner');
  }
  
  this.members = this.members.filter(m => m.user.toString() !== userId.toString());
  return this.save();
};

// Instance method to update member role
ChatRoomSchema.methods.updateMemberRole = function(userId, newRole) {
  const member = this.members.find(m => m.user.toString() === userId.toString());
  
  if (!member) {
    throw new Error('Member not found');
  }
  
  // Cannot change owner role
  if (member.role === 'owner') {
    throw new Error('Cannot change owner role');
  }
  
  member.role = newRole;
  return this.save();
};

// Instance method to update member last read
ChatRoomSchema.methods.updateLastRead = function(userId) {
  const member = this.members.find(m => m.user.toString() === userId.toString());
  
  if (member) {
    member.lastRead = new Date();
    return this.save();
  }
  
  return Promise.resolve(this);
};

// Instance method to toggle mute for member
ChatRoomSchema.methods.toggleMute = function(userId) {
  const member = this.members.find(m => m.user.toString() === userId.toString());
  
  if (member) {
    member.isMuted = !member.isMuted;
    return this.save();
  }
  
  throw new Error('Member not found');
};

// Instance method to toggle pin for member
ChatRoomSchema.methods.togglePin = function(userId) {
  const member = this.members.find(m => m.user.toString() === userId.toString());
  
  if (member) {
    member.isPinned = !member.isPinned;
    return this.save();
  }
  
  throw new Error('Member not found');
};

// Instance method to update last message
ChatRoomSchema.methods.updateLastMessage = function(messageData) {
  this.lastMessage = {
    content: messageData.content,
    sender: messageData.sender,
    timestamp: messageData.timestamp || new Date(),
    type: messageData.type || 'text'
  };
  this.messageCount += 1;
  this.lastActivity = new Date();
  
  return this.save();
};

// Instance method to pin message
ChatRoomSchema.methods.pinMessage = function(messageId) {
  if (!this.pinnedMessages.includes(messageId)) {
    this.pinnedMessages.push(messageId);
    return this.save();
  }
  return Promise.resolve(this);
};

// Instance method to unpin message
ChatRoomSchema.methods.unpinMessage = function(messageId) {
  this.pinnedMessages = this.pinnedMessages.filter(id => id.toString() !== messageId.toString());
  return this.save();
};

// Instance method to archive chat room
ChatRoomSchema.methods.archive = function() {
  this.isArchived = true;
  this.archivedAt = new Date();
  return this.save();
};

// Instance method to unarchive chat room
ChatRoomSchema.methods.unarchive = function() {
  this.isArchived = false;
  this.archivedAt = null;
  return this.save();
};

// Instance method to check if user is member
ChatRoomSchema.methods.isMember = function(userId) {
  return this.members.some(m => m.user.toString() === userId.toString());
};

// Instance method to check if user has admin privileges
ChatRoomSchema.methods.isAdmin = function(userId) {
  const member = this.members.find(m => m.user.toString() === userId.toString());
  return member && ['owner', 'admin'].includes(member.role);
};

// Instance method to check if user can post
ChatRoomSchema.methods.canPost = function(userId) {
  if (!this.isMember(userId)) return false;
  if (!this.settings.onlyAdminsCanPost) return true;
  return this.isAdmin(userId);
};

// Instance method to get unread count for user
ChatRoomSchema.methods.getUnreadCount = async function(userId) {
  const member = this.members.find(m => m.user.toString() === userId.toString());
  if (!member) return 0;
  
  const Message = mongoose.model('Message');
  const count = await Message.countDocuments({
    chatRoom: this._id,
    createdAt: { $gt: member.lastRead }
  });
  
  return count;
};

// Static method to find rooms for user
ChatRoomSchema.statics.findForUser = function(userId, includeArchived = false) {
  const query = {
    'members.user': userId
  };
  
  if (!includeArchived) {
    query.isArchived = false;
  }
  
  return this.find(query)
    .populate('owner', 'name email avatar')
    .populate('members.user', 'name email avatar')
    .populate('project', 'title')
    .sort({ lastActivity: -1 });
};

// Static method to find direct message between two users
ChatRoomSchema.statics.findDirectMessage = function(userId1, userId2) {
  return this.findOne({
    type: 'direct',
    'members.user': { $all: [userId1, userId2] }
  })
  .populate('members.user', 'name email avatar');
};

// Static method to create direct message
ChatRoomSchema.statics.createDirectMessage = async function(userId1, userId2) {
  // Check if direct message already exists
  const existing = await this.findDirectMessage(userId1, userId2);
  if (existing) return existing;
  
  // Create new direct message
  const User = mongoose.model('User');
  const users = await User.find({ _id: { $in: [userId1, userId2] } }, 'name');
  
  const chatRoom = new this({
    name: users.map(u => u.name).join(', '),
    type: 'direct',
    owner: userId1,
    members: [
      { user: userId1, role: 'member' },
      { user: userId2, role: 'member' }
    ],
    isPrivate: true
  });
  
  return chatRoom.save();
};

// Static method to find or create project chat room
ChatRoomSchema.statics.findOrCreateProjectRoom = async function(projectId, projectName, ownerId) {
  let room = await this.findOne({ project: projectId, type: 'project' });
  
  if (!room) {
    room = new this({
      name: `${projectName} - Project Chat`,
      type: 'project',
      project: projectId,
      owner: ownerId,
      members: [{ user: ownerId, role: 'owner' }],
      isPrivate: false
    });
    await room.save();
  }
  
  return room;
};

// Static method to get chat room statistics
ChatRoomSchema.statics.getStatistics = async function(userId = null) {
  const matchStage = {};
  
  if (userId) {
    matchStage['members.user'] = mongoose.Types.ObjectId(userId);
  }
  
  const stats = await this.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: null,
        totalRooms: { $sum: 1 },
        directMessages: {
          $sum: { $cond: [{ $eq: ['$type', 'direct'] }, 1, 0] }
        },
        groupChats: {
          $sum: { $cond: [{ $eq: ['$type', 'group'] }, 1, 0] }
        },
        projectChats: {
          $sum: { $cond: [{ $eq: ['$type', 'project'] }, 1, 0] }
        },
        archivedRooms: {
          $sum: { $cond: ['$isArchived', 1, 0] }
        },
        totalMessages: { $sum: '$messageCount' },
        averageMembers: { $avg: { $size: '$members' } }
      }
    }
  ]);
  
  return stats[0] || {};
};

// Static method to clean up empty rooms
ChatRoomSchema.statics.cleanupEmptyRooms = async function(daysOld = 30) {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - daysOld);
  
  return this.deleteMany({
    messageCount: 0,
    type: { $ne: 'direct' }, // Don't delete direct messages
    createdAt: { $lt: cutoffDate }
  });
};

module.exports = mongoose.model('ChatRoom', ChatRoomSchema);