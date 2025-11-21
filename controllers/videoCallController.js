/**
 * Video/Voice Call Controller
 * Handles WebRTC signaling for video/voice calls using Socket.IO
 * Includes screen sharing functionality
 */

const Call = require('../models/call');
const mongoose = require('mongoose');

// In-memory storage for active calls (consider Redis for production)
const activeCalls = new Map();

/**
 * Validate MongoDB ObjectId
 */
const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

/**
 * Initialize a new video/voice call
 */
exports.initiateCall = async (req, res) => {
  try {
    const { participants, callType = 'video', chatRoomId } = req.body || {};
    const callerId = (req.user && (req.user._id || req.user.id)) || null;

    if (!callerId) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    // Validation
    if (!participants || !Array.isArray(participants) || participants.length === 0) {
      return res.status(400).json({ 
        success: false,
        message: 'Participants array is required and must not be empty' 
      });
    }

    // Normalize call type: accept 'voice' from older clients but store as 'audio'
    const callTypeNormalized = (callType === 'voice') ? 'audio' : callType;
    if (!['video', 'audio'].includes(callTypeNormalized)) {
      return res.status(400).json({ 
        success: false,
        message: 'Call type must be either "video" or "audio"' 
      });
    }

    // Validate participant IDs
    const invalidIds = participants.filter(id => !isValidObjectId(id));
    if (invalidIds.length > 0) {
      return res.status(400).json({ 
        success: false,
        message: 'Invalid participant IDs provided' 
      });
    }

    // Generate unique call ID
    const callId = `call_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    // Create participant subdocuments and status map
    const participantsStatus = new Map();
    participantsStatus.set(callerId.toString(), 'connected');
    participants.forEach(id => participantsStatus.set(id.toString(), 'ringing'));

    const participantDocs = [
      { user: callerId, status: 'joined', mediaStatus: { audio: true, video: callTypeNormalized === 'video' } },
      ...participants.map(id => ({ user: id, status: 'ringing' }))
    ];

    // Create call record in database
    const newCall = new Call({
      callId,
      caller: callerId,
      participants: participantDocs,
      callType: callTypeNormalized,
      chatRoomId: (chatRoomId && isValidObjectId(chatRoomId)) ? chatRoomId : null,
      status: 'ringing',
      startTime: new Date(),
      participantsStatus: Object.fromEntries(participantsStatus),
      screenSharingStatus: {
        isActive: false,
        sharedBy: null
      }
    });

    await newCall.save();

    // Store in active calls map for quick access
    activeCalls.set(callId, newCall);

    // Emit call initiation to all participants
    const io = req.app.get('io');
    if (io) {
      participants.forEach(participantId => {
        const room = `user_${participantId}`;
        const payload = {
          callId,
          caller: {
            id: callerId,
            name: req.user.name
          },
          callType: callTypeNormalized,
          chatRoomId: (chatRoomId && isValidObjectId(chatRoomId)) ? chatRoomId : null,
          timestamp: new Date()
        };
        
        console.log(`[CALL] 📤 Emitting incomingCall to room: ${room}`, { participantId, callerId });
        console.log(`[CALL] 📤 Payload:`, JSON.stringify(payload, null, 2));
        
        io.to(room).emit('incomingCall', payload);
        
        // Check if participant is in the room
        const rooms = io.sockets.adapter.rooms;
        const socketIds = rooms.get(room);
        console.log(`[CALL] 📊 Room ${room} has ${socketIds ? socketIds.size : 0} socket(s)`);
        if (socketIds) {
          socketIds.forEach(socketId => {
            const socket = io.sockets.sockets.get(socketId);
            console.log(`[CALL] 🔌 Socket ${socketId} - userId: ${socket?.userId || 'unknown'}`);
          });
        }
      });
    } else {
      console.error('[CALL] ❌ Socket.IO instance not found!');
    }

    console.log(`[CALL] Call initiated: ${callId} by user ${callerId}`);

    res.status(201).json({
      success: true,
      callId,
      status: 'initiated',
      callType: callTypeNormalized,
      participants: newCall.participants,
      message: 'Call initiated successfully'
    });

  } catch (error) {
    console.error('[CALL] Error initiating call:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to initiate call',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Accept an incoming call
 */
exports.acceptCall = async (req, res) => {
  try {
    const { callId } = req.params;
    const userId = req.user._id.toString();

    if (!callId) {
      return res.status(400).json({ 
        success: false,
        message: 'Call ID is required' 
      });
    }

    // Try to get from memory first, then database
    let call = activeCalls.get(callId);
    if (!call) {
      call = await Call.findOne({ callId });
      if (call) {
        activeCalls.set(callId, call);
      }
    }

    if (!call) {
      return res.status(404).json({ 
        success: false,
        message: 'Call not found' 
      });
    }

    // Check if user is a participant
    const isParticipant = call.participants.some(p => {
      if (!p) return false;
      if (typeof p === 'string' || (p instanceof mongoose.Types.ObjectId)) return p.toString() === userId;
      return p.user && p.user.toString() === userId;
    });
    if (!isParticipant) {
      return res.status(403).json({ 
        success: false,
        message: 'Not a participant in this call' 
      });
    }

    // Check if call is still valid
    if (call.status === 'ended') {
      return res.status(400).json({ 
        success: false,
        message: 'Call has already ended' 
      });
    }

    // Update participant status
    let participantsStatus;
    if (call.participantsStatus instanceof Map) {
      participantsStatus = call.participantsStatus;
    } else if (call.participantsStatus && typeof call.participantsStatus === 'object') {
      participantsStatus = new Map(Object.entries(call.participantsStatus));
    } else {
      // Initialize if undefined/null
      participantsStatus = new Map();
    }
    
    participantsStatus.set(userId, 'connected');
    call.participantsStatus = Object.fromEntries(participantsStatus);
    call.status = 'active';
    call.markModified('participantsStatus');
    
    await call.save();

    // Update in memory
    activeCalls.set(callId, call);

    // Notify all participants
    const io = req.app.get('io');
    if (io) {
      call.participants.forEach(participant => {
        const pid = participant?.user || participant;
        io.to(`user_${pid}`).emit('callAccepted', {
          callId,
          acceptedBy: userId,
          acceptedByName: req.user.name,
          participants: call.participants,
          participantsStatus: call.participantsStatus,
          timestamp: new Date()
        });
      });
    }

    console.log(`[CALL] Call accepted: ${callId} by user ${userId}`);

    res.json({
      success: true,
      callId,
      status: 'accepted',
      participants: call.participants,
      participantsStatus: call.participantsStatus
    });

  } catch (error) {
    console.error('[CALL] Error accepting call:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to accept call',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Reject an incoming call
 */
exports.rejectCall = async (req, res) => {
  try {
    const { callId } = req.params;
    const userId = req.user._id.toString();

    if (!callId) {
      return res.status(400).json({ 
        success: false,
        message: 'Call ID is required' 
      });
    }

    let call = activeCalls.get(callId);
    if (!call) {
      call = await Call.findOne({ callId });
      if (call) {
        activeCalls.set(callId, call);
      }
    }

    if (!call) {
      return res.status(404).json({ 
        success: false,
        message: 'Call not found' 
      });
    }

    // Update participant status
    const participantsStatus = call.participantsStatus instanceof Map 
      ? call.participantsStatus 
      : new Map(Object.entries(call.participantsStatus));
    
    participantsStatus.set(userId, 'rejected');
    call.participantsStatus = Object.fromEntries(participantsStatus);
    call.markModified('participantsStatus');
    
    await call.save();

    // Notify caller and other participants
    const io = req.app.get('io');
    if (io) {
      io.to(`user_${call.caller}`).emit('callRejected', {
        callId,
        rejectedBy: userId,
        rejectedByName: req.user.name,
        timestamp: new Date()
      });
    }

    // Check if anyone else is connected
    const connectedCount = Array.from(participantsStatus.values())
      .filter(status => status === 'connected').length;

    if (connectedCount <= 1) {
      // End call if no one else is connected
      call.status = 'rejected';
      call.endTime = new Date();
      await call.save();
      activeCalls.delete(callId);

      if (io) {
        call.participants.forEach(participantId => {
          io.to(`user_${participantId}`).emit('callEnded', {
            callId,
            reason: 'rejected',
            timestamp: new Date()
          });
        });
      }
    }

    console.log(`[CALL] Call rejected: ${callId} by user ${userId}`);

    res.json({ 
      success: true,
      message: 'Call rejected',
      callId
    });

  } catch (error) {
    console.error('[CALL] Error rejecting call:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to reject call',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * End a call
 */
exports.endCall = async (req, res) => {
  try {
    const { callId } = req.params;
    const userId = req.user._id.toString();

    if (!callId) {
      return res.status(400).json({ 
        success: false,
        message: 'Call ID is required' 
      });
    }

    let call = activeCalls.get(callId);
    if (!call) {
      call = await Call.findOne({ callId });
    }

    if (!call) {
      return res.status(404).json({ 
        success: false,
        message: 'Call not found' 
      });
    }

    // Check if user is a participant
    const isParticipant = call.participants.some(p => {
      if (!p) return false;
      if (typeof p === 'string' || (p instanceof mongoose.Types.ObjectId)) return p.toString() === userId;
      return p.user && p.user.toString() === userId;
    });
    if (!isParticipant) {
      return res.status(403).json({ 
        success: false,
        message: 'Not a participant in this call'
      });
    }

    // Update participant status
    let participantsStatus;
    if (call.participantsStatus instanceof Map) {
      participantsStatus = call.participantsStatus;
    } else if (call.participantsStatus && typeof call.participantsStatus === 'object') {
      participantsStatus = new Map(Object.entries(call.participantsStatus));
    } else {
      participantsStatus = new Map();
    }
    
    participantsStatus.set(userId, 'disconnected');
    call.participantsStatus = Object.fromEntries(participantsStatus);

    // Check if all participants disconnected
    const connectedCount = Array.from(participantsStatus.values())
      .filter(status => status === 'connected').length;

    const io = req.app.get('io');

    if (connectedCount === 0) {
      // End call for everyone
      call.status = 'ended';
      call.endTime = new Date();
      
      if (call.startTime) {
        call.duration = Math.floor((call.endTime - call.startTime) / 1000);
      }
      
      call.markModified('participantsStatus');
      await call.save();

      if (io) {
        call.participants.forEach(participantId => {
          io.to(`user_${participantId}`).emit('callEnded', {
            callId,
            endedBy: userId,
            endedByName: req.user.name,
            reason: 'all_participants_disconnected',
            duration: call.duration,
            timestamp: new Date()
          });
        });
      }

      activeCalls.delete(callId);
      console.log(`[CALL] Call ended: ${callId}`);
    } else {
      // Notify others that participant left
      call.markModified('participantsStatus');
      await call.save();
      
      if (io) {
        call.participants.forEach(participantId => {
          if (participantId.toString() !== userId) {
            io.to(`user_${participantId}`).emit('participantLeft', {
              callId,
              participantId: userId,
              participantName: req.user.name,
              remainingParticipants: connectedCount,
              timestamp: new Date()
            });
          }
        });
      }

      console.log(`[CALL] Participant left: ${userId} from call ${callId}`);
    }

    res.json({ 
      success: true,
      message: 'Call ended',
      callId,
      status: connectedCount === 0 ? 'ended' : 'participant_left'
    });

  } catch (error) {
    console.error('[CALL] Error ending call:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to end call',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Start screen sharing
 */
exports.startScreenShare = async (req, res) => {
  try {
    const { callId } = req.params;
    const userId = req.user._id.toString();

    if (!callId) {
      return res.status(400).json({ 
        success: false,
        message: 'Call ID is required' 
      });
    }

    let call = activeCalls.get(callId);
    if (!call) {
      call = await Call.findOne({ callId });
      if (call) {
        activeCalls.set(callId, call);
      }
    }

    if (!call) {
      return res.status(404).json({ 
        success: false,
        message: 'Call not found' 
      });
    }

    const isParticipant = call.participants.some(p => p.toString() === userId);
    if (!isParticipant) {
      return res.status(403).json({ 
        success: false,
        message: 'Not a participant in this call' 
      });
    }

    // Check if call is active
    if (call.status !== 'active') {
      return res.status(400).json({ 
        success: false,
        message: 'Cannot share screen in inactive call' 
      });
    }

    // Check if someone else is already sharing
    if (call.screenSharingStatus.isActive && 
        call.screenSharingStatus.sharedBy && 
        call.screenSharingStatus.sharedBy.toString() !== userId) {
      return res.status(409).json({ 
        success: false,
        message: 'Screen sharing already active by another participant',
        sharedBy: call.screenSharingStatus.sharedBy
      });
    }

    // Update screen sharing status
    call.screenSharingStatus = {
      isActive: true,
      sharedBy: userId,
      startedAt: new Date()
    };
    call.markModified('screenSharingStatus');
    await call.save();

    // Update in memory
    activeCalls.set(callId, call);

    // Notify all participants
    const io = req.app.get('io');
    if (io) {
      call.participants.forEach(participantId => {
        io.to(`user_${participantId}`).emit('screenShareStarted', {
          callId,
          sharedBy: userId,
          sharedByName: req.user.name,
          timestamp: new Date()
        });
      });
    }

    console.log(`[CALL] Screen share started: ${callId} by user ${userId}`);

    res.json({
      success: true,
      message: 'Screen sharing started',
      callId,
      sharedBy: userId
    });

  } catch (error) {
    console.error('[CALL] Error starting screen share:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to start screen sharing',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Stop screen sharing
 */
exports.stopScreenShare = async (req, res) => {
  try {
    const { callId } = req.params;
    const userId = req.user._id.toString();

    if (!callId) {
      return res.status(400).json({ 
        success: false,
        message: 'Call ID is required' 
      });
    }

    let call = activeCalls.get(callId);
    if (!call) {
      call = await Call.findOne({ callId });
      if (call) {
        activeCalls.set(callId, call);
      }
    }

    if (!call) {
      return res.status(404).json({ 
        success: false,
        message: 'Call not found' 
      });
    }

    const isParticipant = call.participants.some(p => p.toString() === userId);
    if (!isParticipant) {
      return res.status(403).json({ 
        success: false,
        message: 'Not a participant in this call' 
      });
    }

    // Check if user is the one sharing
    if (!call.screenSharingStatus.isActive) {
      return res.status(400).json({ 
        success: false,
        message: 'Screen sharing is not active' 
      });
    }

    if (call.screenSharingStatus.sharedBy && 
        call.screenSharingStatus.sharedBy.toString() !== userId) {
      return res.status(403).json({ 
        success: false,
        message: 'You are not sharing your screen' 
      });
    }

    // Calculate duration
    const duration = call.screenSharingStatus.startedAt 
      ? Math.floor((new Date() - call.screenSharingStatus.startedAt) / 1000)
      : 0;

    // Update screen sharing status
    call.screenSharingStatus = {
      isActive: false,
      sharedBy: null,
      startedAt: null
    };
    call.markModified('screenSharingStatus');
    await call.save();

    // Update in memory
    activeCalls.set(callId, call);

    // Notify all participants
    const io = req.app.get('io');
    if (io) {
      call.participants.forEach(participantId => {
        io.to(`user_${participantId}`).emit('screenShareStopped', {
          callId,
          stoppedBy: userId,
          stoppedByName: req.user.name,
          duration,
          timestamp: new Date()
        });
      });
    }

    console.log(`[CALL] Screen share stopped: ${callId} by user ${userId}`);

    res.json({
      success: true,
      message: 'Screen sharing stopped',
      callId,
      duration
    });

  } catch (error) {
    console.error('[CALL] Error stopping screen share:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to stop screen sharing',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Get call information
 */
exports.getCallInfo = async (req, res) => {
  try {
    const { callId } = req.params;
    const userId = req.user._id.toString();

    if (!callId) {
      return res.status(400).json({ 
        success: false,
        message: 'Call ID is required' 
      });
    }

    let call = activeCalls.get(callId);
    if (!call) {
      call = await Call.findOne({ callId })
        .populate('caller', 'name email')
        .populate('participants', 'name email');
    }

    if (!call) {
      return res.status(404).json({ 
        success: false,
        message: 'Call not found' 
      });
    }

    const isParticipant = call.participants.some(p => 
      (p._id || p).toString() === userId
    );
    if (!isParticipant) {
      return res.status(403).json({ 
        success: false,
        message: 'Not authorized to view this call' 
      });
    }

    res.json({
      success: true,
      call: {
        callId: call.callId,
        caller: call.caller,
        participants: call.participants,
        callType: call.callType,
        chatRoomId: call.chatRoomId,
        status: call.status,
        startTime: call.startTime,
        endTime: call.endTime,
        duration: call.duration,
        participantsStatus: call.participantsStatus,
        screenSharingStatus: call.screenSharingStatus
      }
    });

  } catch (error) {
    console.error('[CALL] Error getting call info:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to get call info',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Get active calls for user
 */
exports.getActiveCalls = async (req, res) => {
  try {
    const userId = req.user._id.toString();
    const userCalls = [];

    // Check memory first
    activeCalls.forEach(call => {
      const isParticipant = call.participants.some(p => p.toString() === userId);
      if (isParticipant && call.status === 'active') {
        userCalls.push({
          callId: call.callId,
          caller: call.caller,
          participants: call.participants,
          callType: call.callType,
          chatRoomId: call.chatRoomId,
          startTime: call.startTime,
          participantsStatus: call.participantsStatus,
          screenSharingStatus: call.screenSharingStatus
        });
      }
    });

    // Also check database for any missed calls
    const dbCalls = await Call.find({
      participants: userId,
      status: 'active'
    })
    .populate('caller', 'name email')
    .populate('participants', 'name email')
    .lean();

    // Merge results (avoid duplicates)
    const callIds = new Set(userCalls.map(c => c.callId));
    dbCalls.forEach(call => {
      if (!callIds.has(call.callId)) {
        userCalls.push(call);
        activeCalls.set(call.callId, call);
      }
    });

    res.json({
      success: true,
      calls: userCalls,
      count: userCalls.length
    });

  } catch (error) {
    console.error('[CALL] Error getting active calls:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to get active calls',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Get call history for user
 */
exports.getCallHistory = async (req, res) => {
  try {
    const userId = req.user._id;
    const { page = 1, limit = 20 } = req.query;

    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);

    if (pageNum < 1 || limitNum < 1 || limitNum > 100) {
      return res.status(400).json({ 
        success: false,
        message: 'Invalid pagination parameters' 
      });
    }

    const calls = await Call.find({
      participants: userId,
      status: { $in: ['ended', 'rejected'] }
    })
    .populate('caller', 'name email')
    .populate('participants', 'name email')
    .sort({ createdAt: -1 })
    .limit(limitNum)
    .skip((pageNum - 1) * limitNum)
    .lean();

    const total = await Call.countDocuments({
      participants: userId,
      status: { $in: ['ended', 'rejected'] }
    });

    res.json({
      success: true,
      calls,
      pagination: {
        total,
        totalPages: Math.ceil(total / limitNum),
        currentPage: pageNum,
        limit: limitNum,
        hasMore: pageNum * limitNum < total
      }
    });

  } catch (error) {
    console.error('[CALL] Error getting call history:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to get call history',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// Cleanup function to remove stale calls from memory
exports.cleanupStaleCalls = () => {
  const now = new Date();
  const staleThreshold = 24 * 60 * 60 * 1000; // 24 hours

  activeCalls.forEach((call, callId) => {
    const callAge = now - new Date(call.startTime);
    if (callAge > staleThreshold && call.status !== 'active') {
      activeCalls.delete(callId);
    }
  });
};

module.exports = exports;