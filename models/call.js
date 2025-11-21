const mongoose = require('mongoose');

const participantSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  joinedAt: {
    type: Date,
    default: Date.now
  },
  leftAt: {
    type: Date
  },
  status: {
    type: String,
    enum: ['invited', 'ringing', 'joined', 'left', 'rejected', 'missed'],
    default: 'invited'
  },
  mediaStatus: {
    audio: { type: Boolean, default: true },
    video: { type: Boolean, default: true },
    screenShare: { type: Boolean, default: false }
  },
  connectionQuality: {
    type: String,
    enum: ['excellent', 'good', 'fair', 'poor'],
    default: 'good'
  },
  deviceInfo: {
    browser: String,
    os: String,
    device: String
  }
}, { _id: false });

const screenShareSessionSchema = new mongoose.Schema({
  sharedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  startedAt: {
    type: Date,
    required: true,
    default: Date.now
  },
  endedAt: {
    type: Date
  },
  duration: {
    type: Number, // in seconds
    default: 0
  }
}, { _id: true });

const callSchema = new mongoose.Schema({
  callId: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  caller: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  participants: [participantSchema],
  callType: {
    type: String,
    enum: ['video', 'audio'],
    required: true
  },
  chatRoomId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ChatRoom'
  },
  projectId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Project'
  },
  taskId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Task'
  },
  status: {
    type: String,
    enum: ['initiating', 'ringing', 'connecting', 'active', 'ended', 'rejected', 'missed', 'failed'],
    default: 'initiating'
  },
  startTime: {
    type: Date,
    default: Date.now
  },
  connectedAt: {
    type: Date
  },
  endTime: {
    type: Date
  },
  duration: {
    type: Number, // in seconds
    default: 0
  },
  endReason: {
    type: String,
    enum: ['completed', 'caller_ended', 'participant_ended', 'timeout', 'error', 'rejected', 'no_answer'],
    default: 'completed'
  },
  screenSharingStatus: {
    isActive: {
      type: Boolean,
      default: false
    },
    sharedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    startedAt: {
      type: Date,
      default: null
    }
  },
  screenSharingSessions: [screenShareSessionSchema],
  recording: {
    isRecording: {
      type: Boolean,
      default: false
    },
    startedAt: Date,
    stoppedAt: Date,
    duration: Number, // in seconds
    fileUrl: String,
    fileSize: Number, // in bytes
    initiatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }
  },
  quality: {
    averageBitrate: Number,
    packetLoss: Number, // percentage
    latency: Number, // in ms
    jitter: Number // in ms
  },
  metadata: {
    serverRegion: String,
    iceServers: [String],
    codec: String
  },
  maxParticipants: {
    type: Number,
    default: 10,
    min: 2,
    max: 50
  },
  isScheduled: {
    type: Boolean,
    default: false
  },
  scheduledFor: {
    type: Date
  },
  title: {
    type: String,
    trim: true,
    maxlength: [200, 'Title cannot exceed 200 characters']
  },
  description: {
    type: String,
    trim: true,
    maxlength: [1000, 'Description cannot exceed 1000 characters']
  },
  tags: [{
    type: String,
    trim: true
  }],
  isPrivate: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for better query performance
callSchema.index({ caller: 1, status: 1 });
callSchema.index({ status: 1, startTime: -1 });
callSchema.index({ 'participants.user': 1 });
callSchema.index({ createdAt: -1 });
callSchema.index({ 'screenSharingStatus.isActive': 1 });
callSchema.index({ projectId: 1 });
callSchema.index({ chatRoomId: 1 });
callSchema.index({ scheduledFor: 1, isScheduled: 1 });

// Compound indexes
callSchema.index({ caller: 1, createdAt: -1 });
callSchema.index({ status: 1, callType: 1 });

// Virtual for active participants count
callSchema.virtual('activeParticipantsCount').get(function() {
  return this.participants.filter(p => p.status === 'joined').length;
});

// Virtual for total participants invited
callSchema.virtual('totalParticipants').get(function() {
  return this.participants.length;
});

// Virtual for call duration in human-readable format
callSchema.virtual('durationFormatted').get(function() {
  if (!this.duration) return '0s';
  
  const hours = Math.floor(this.duration / 3600);
  const minutes = Math.floor((this.duration % 3600) / 60);
  const seconds = this.duration % 60;
  
  if (hours > 0) {
    return `${hours}h ${minutes}m ${seconds}s`;
  } else if (minutes > 0) {
    return `${minutes}m ${seconds}s`;
  } else {
    return `${seconds}s`;
  }
});

// Virtual for checking if call is ongoing
callSchema.virtual('isActive').get(function() {
  return ['connecting', 'active'].includes(this.status);
});

// Virtual for checking if call can be joined
callSchema.virtual('canJoin').get(function() {
  return ['ringing', 'connecting', 'active'].includes(this.status) && 
         this.activeParticipantsCount < this.maxParticipants;
});

// Pre-save middleware to calculate duration when call ends
callSchema.pre('save', function(next) {
  if (this.isModified('status') && this.status === 'ended' && this.connectedAt && !this.endTime) {
    this.endTime = new Date();
    this.duration = Math.floor((this.endTime - this.connectedAt) / 1000); // Calculate duration in seconds
  }
  
  // Set connectedAt when status changes to active
  if (this.isModified('status') && this.status === 'active' && !this.connectedAt) {
    this.connectedAt = new Date();
  }
  
  next();
});

// Pre-save middleware to end active screen sharing sessions
callSchema.pre('save', function(next) {
  if (this.isModified('status') && this.status === 'ended') {
    // End any active screen sharing session
    if (this.screenSharingStatus.isActive) {
      const activeSession = this.screenSharingSessions.find(s => !s.endedAt);
      if (activeSession) {
        activeSession.endedAt = new Date();
        activeSession.duration = Math.floor((activeSession.endedAt - activeSession.startedAt) / 1000);
      }
      
      this.screenSharingStatus.isActive = false;
      this.screenSharingStatus.sharedBy = null;
      this.screenSharingStatus.startedAt = null;
    }
    
    // Stop recording if active
    if (this.recording.isRecording) {
      this.recording.isRecording = false;
      this.recording.stoppedAt = new Date();
      if (this.recording.startedAt) {
        this.recording.duration = Math.floor((this.recording.stoppedAt - this.recording.startedAt) / 1000);
      }
    }
  }
  
  next();
});

// Instance method to add participant
callSchema.methods.addParticipant = function(userId, deviceInfo = {}) {
  const existingParticipant = this.participants.find(p => p.user.toString() === userId.toString());
  
  if (existingParticipant) {
    existingParticipant.status = 'ringing';
    existingParticipant.deviceInfo = deviceInfo;
  } else {
    this.participants.push({
      user: userId,
      status: 'ringing',
      deviceInfo
    });
  }
  
  return this.save();
};

// Instance method to update participant status
callSchema.methods.updateParticipantStatus = function(userId, status, mediaStatus = null) {
  const participant = this.participants.find(p => p.user.toString() === userId.toString());
  
  if (participant) {
    participant.status = status;
    
    if (status === 'joined' && !participant.joinedAt) {
      participant.joinedAt = new Date();
    }
    
    if (status === 'left' && !participant.leftAt) {
      participant.leftAt = new Date();
    }
    
    if (mediaStatus) {
      participant.mediaStatus = { ...participant.mediaStatus, ...mediaStatus };
    }
  }
  
  return this.save();
};

// Instance method to toggle participant media
callSchema.methods.toggleParticipantMedia = function(userId, mediaType, enabled) {
  const participant = this.participants.find(p => p.user.toString() === userId.toString());
  
  if (participant && participant.mediaStatus) {
    participant.mediaStatus[mediaType] = enabled;
  }
  
  return this.save();
};

// Instance method to start screen sharing
callSchema.methods.startScreenShare = function(userId) {
  // End any existing screen share
  if (this.screenSharingStatus.isActive) {
    this.endScreenShare();
  }
  
  this.screenSharingStatus.isActive = true;
  this.screenSharingStatus.sharedBy = userId;
  this.screenSharingStatus.startedAt = new Date();
  
  // Add to sessions
  this.screenSharingSessions.push({
    sharedBy: userId,
    startedAt: new Date()
  });
  
  // Update participant media status
  const participant = this.participants.find(p => p.user.toString() === userId.toString());
  if (participant) {
    participant.mediaStatus.screenShare = true;
  }
  
  return this.save();
};

// Instance method to end screen sharing
callSchema.methods.endScreenShare = function() {
  if (this.screenSharingStatus.isActive) {
    const activeSession = this.screenSharingSessions.find(s => !s.endedAt);
    
    if (activeSession) {
      activeSession.endedAt = new Date();
      activeSession.duration = Math.floor((activeSession.endedAt - activeSession.startedAt) / 1000);
    }
    
    // Update participant media status
    if (this.screenSharingStatus.sharedBy) {
      const participant = this.participants.find(
        p => p.user.toString() === this.screenSharingStatus.sharedBy.toString()
      );
      if (participant) {
        participant.mediaStatus.screenShare = false;
      }
    }
    
    this.screenSharingStatus.isActive = false;
    this.screenSharingStatus.sharedBy = null;
    this.screenSharingStatus.startedAt = null;
  }
  
  return this.save();
};

// Instance method to start recording
callSchema.methods.startRecording = function(userId) {
  if (!this.recording.isRecording) {
    this.recording.isRecording = true;
    this.recording.startedAt = new Date();
    this.recording.initiatedBy = userId;
  }
  
  return this.save();
};

// Instance method to stop recording
callSchema.methods.stopRecording = function(fileUrl = null, fileSize = null) {
  if (this.recording.isRecording) {
    this.recording.isRecording = false;
    this.recording.stoppedAt = new Date();
    this.recording.duration = Math.floor((this.recording.stoppedAt - this.recording.startedAt) / 1000);
    
    if (fileUrl) this.recording.fileUrl = fileUrl;
    if (fileSize) this.recording.fileSize = fileSize;
  }
  
  return this.save();
};

// Instance method to end call
callSchema.methods.endCall = function(reason = 'completed') {
  this.status = 'ended';
  this.endTime = new Date();
  this.endReason = reason;
  
  if (this.connectedAt) {
    this.duration = Math.floor((this.endTime - this.connectedAt) / 1000);
  }
  
  return this.save();
};

// Static method to find active calls for a user
callSchema.statics.findActiveCallsForUser = function(userId) {
  return this.find({
    $or: [
      { caller: userId },
      { 'participants.user': userId }
    ],
    status: { $in: ['ringing', 'connecting', 'active'] }
  }).populate('caller participants.user', 'name email avatar');
};

// Static method to find call history for a user
callSchema.statics.findCallHistoryForUser = function(userId, limit = 50) {
  return this.find({
    $or: [
      { caller: userId },
      { 'participants.user': userId }
    ],
    status: 'ended'
  })
  .sort({ createdAt: -1 })
  .limit(limit)
  .populate('caller participants.user', 'name email avatar');
};

// Static method to get call statistics
callSchema.statics.getCallStatistics = async function(userId = null, startDate = null, endDate = null) {
  const matchStage = {};
  
  if (userId) {
    matchStage.$or = [
      { caller: mongoose.Types.ObjectId(userId) },
      { 'participants.user': mongoose.Types.ObjectId(userId) }
    ];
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
        totalCalls: { $sum: 1 },
        completedCalls: {
          $sum: { $cond: [{ $eq: ['$status', 'ended'] }, 1, 0] }
        },
        missedCalls: {
          $sum: { $cond: [{ $eq: ['$status', 'missed'] }, 1, 0] }
        },
        rejectedCalls: {
          $sum: { $cond: [{ $eq: ['$status', 'rejected'] }, 1, 0] }
        },
        totalDuration: { $sum: '$duration' },
        averageDuration: { $avg: '$duration' },
        videoCalls: {
          $sum: { $cond: [{ $eq: ['$callType', 'video'] }, 1, 0] }
        },
        audioCalls: {
          $sum: { $cond: [{ $eq: ['$callType', 'audio'] }, 1, 0] }
        },
        callsWithScreenShare: {
          $sum: { $cond: [{ $gt: [{ $size: '$screenSharingSessions' }, 0] }, 1, 0] }
        }
      }
    }
  ]);
  
  return stats[0] || {};
};

// Static method to clean up old calls
callSchema.statics.cleanupOldCalls = async function(daysOld = 90) {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - daysOld);
  
  return this.deleteMany({
    status: 'ended',
    createdAt: { $lt: cutoffDate }
  });
};

module.exports = mongoose.model('Call', callSchema);