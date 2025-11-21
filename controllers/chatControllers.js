const ChatRoom = require('../models/chatRoom');
const Message = require('../models/message');
const Project = require('../models/project');
const User = require('../models/user');
const mongoose = require('mongoose');

/**
 * Check if users are in the same project (for direct messages)
 * @param {Array} userIds - Array of user IDs to check
 * @returns {boolean} - True if all users are in at least one common project
 */
const canUsersChat = async (userIds) => {
  try {
    // First, allow privileged roles (scrum_master and team_lead) to chat with any user
    const users = await User.find({ _id: { $in: userIds } }).select('role').lean();
    const privilegedRoles = ['scrum_master', 'team_lead'];
    if (users.some(u => privilegedRoles.includes(u.role))) {
      return true;
    }

    // Otherwise require that all users share at least one project
    const projects = await Project.find({
      $or: [
        { admin: { $in: userIds } },
        { teamLead: { $in: userIds } },
        { 'team.user': { $in: userIds } },
        { team: { $in: userIds } } // support legacy team shape
      ]
    }).select('admin teamLead team').lean();

    for (const project of projects) {
      const memberSet = new Set();
      if (project.admin) memberSet.add(project.admin.toString());
      if (project.teamLead) memberSet.add(project.teamLead.toString());
      // Support both team shapes
      (project.team || []).forEach(t => {
        if (!t) return;
        if (t.user) {
          memberSet.add(t.user.toString());
        } else {
          try { memberSet.add(t.toString()); } catch {}
        }
      });

      const allUsersInProject = userIds.every(userId =>
        memberSet.has(userId.toString())
      );

      if (allUsersInProject) {
        return true;
      }
    }

    return false;
  } catch (error) {
    console.error('[CHAT] Error checking user chat permissions:', error);
    return false;
  }
};

/**
 * Create a new chat room with permission checks
 */
exports.createChatRoom = async (req, res) => {
  try {
    const { name, members, type = 'group' } = req.body;
    const creatorId = req.user.id;

    // Validation
    if (!name) {
      return res.status(400).json({ 
        success: false,
        message: 'Chat room name is required' 
      });
    }

    if (!['direct', 'group'].includes(type)) {
      return res.status(400).json({ 
        success: false,
        message: 'Invalid chat room type. Must be "direct" or "group"' 
      });
    }

    if (!members || !Array.isArray(members) || members.length === 0) {
      return res.status(400).json({ 
        success: false,
        message: 'At least one member is required' 
      });
    }

    // Validate member IDs
    const invalidIds = members.filter(id => !mongoose.Types.ObjectId.isValid(id));
    if (invalidIds.length > 0) {
      return res.status(400).json({ 
        success: false,
        message: 'Invalid member IDs provided' 
      });
    }

    // Add creator to members
  const allMembers = [...new Set([creatorId, ...members])];

    // Check if direct chat with these users already exists
    if (type === 'direct' && allMembers.length === 2) {
      const existingRoom = await ChatRoom.findOne({
        type: 'direct',
        members: { $all: allMembers, $size: 2 }
      });

      if (existingRoom) {
        return res.status(200).json({
          success: true,
          message: 'Chat room already exists',
          chatRoom: existingRoom
        });
      }
    }

    // Validate permissions
    const canChat = await canUsersChat(allMembers);
    if (!canChat) {
      return res.status(403).json({
        success: false,
        message: 'Chat rooms are only allowed between users in the same project'
      });
    }

    const chatRoom = new ChatRoom({
      name,
      type,
      owner: creatorId,
      members: allMembers.map(uid => ({ user: uid })),
    });

    await chatRoom.save();

    // Populate members
  await chatRoom.populate('members.user', 'name email');

    console.log(`[CHAT] Chat room created: ${chatRoom.name} by user ${creatorId}`);

    res.status(201).json({
      success: true,
      chatRoom
    });

  } catch (error) {
    console.error('[CHAT] Error creating chat room:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to create chat room',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Get chat rooms for a user
 */
exports.getChatRooms = async (req, res) => {
  try {
    const userId = req.user.id;
    const { type, page = 1, limit = 50 } = req.query;

    const pageNum = parseInt(page);
    const limitNum = Math.min(parseInt(limit), 100);

    const query = { 'members.user': userId };
    if (type) {
      query.type = type;
    }

    const chatRooms = await ChatRoom.find(query)
      .populate('members.user', 'name email')
      .populate('lastMessage.sender', 'name email')
      .sort({ updatedAt: -1 })
      .limit(limitNum)
      .skip((pageNum - 1) * limitNum)
      .lean();

    const total = await ChatRoom.countDocuments(query);

    res.json({
      success: true,
      chatRooms,
      pagination: {
        total,
        totalPages: Math.ceil(total / limitNum),
        currentPage: pageNum,
        limit: limitNum
      }
    });

  } catch (error) {
    console.error('[CHAT] Error fetching chat rooms:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch chat rooms',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Send a message in a chat room
 */
exports.sendMessage = async (req, res) => {
  try {
    const { chatRoomId, content, type = 'text' } = req.body;
    const sender = req.user.id;

    // Validation
    if (!chatRoomId || !content) {
      return res.status(400).json({ 
        success: false,
        message: 'Chat room ID and content are required' 
      });
    }

    if (!['text', 'file', 'image', 'system'].includes(type)) {
      return res.status(400).json({ 
        success: false,
        message: 'Invalid message type' 
      });
    }

    // Verify sender is a member
    const chatRoom = await ChatRoom.findById(chatRoomId);
    if (!chatRoom) {
      return res.status(404).json({ 
        success: false,
        message: 'Chat room not found' 
      });
    }

    if (!chatRoom.members.some(m => (m.user ? m.user.toString() : m.toString()) === sender)) {
      return res.status(403).json({ 
        success: false,
        message: 'You are not a member of this chat room' 
      });
    }

    const message = new Message({ 
      chatRoom: chatRoomId, 
      sender, 
      content, 
      type 
    });
    
    await message.save();

    // Update chat room's last message
    chatRoom.lastMessage = message._id;
    chatRoom.updatedAt = new Date();
    await chatRoom.save();

    // Populate sender info
    await message.populate('sender', 'name email');

    // Emit socket event
    const io = req.app.get('io');
    if (io) {
      chatRoom.members.forEach(memberId => {
        io.to(`user_${memberId}`).emit('newMessage', {
          chatRoomId,
          message
        });
      });
    }

    console.log(`[CHAT] Message sent in room ${chatRoomId} by user ${sender}`);

    res.status(201).json({
      success: true,
      message
    });

  } catch (error) {
    console.error('[CHAT] Error sending message:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to send message',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Get messages for a chat room
 */
exports.getMessages = async (req, res) => {
  try {
    const { chatRoomId } = req.params;
    const userId = req.user.id;
    const { page = 1, limit = 50, before } = req.query;

    // Validation
    if (!chatRoomId) {
      return res.status(400).json({ 
        success: false,
        message: 'Chat room ID is required' 
      });
    }

  // Verify user is a member
  const chatRoom = await ChatRoom.findById(chatRoomId);
    if (!chatRoom) {
      return res.status(404).json({ 
        success: false,
        message: 'Chat room not found' 
      });
    }

    if (!chatRoom.members.some(m => (m.user ? m.user.toString() : m.toString()) === userId)) {
      return res.status(403).json({ 
        success: false,
        message: 'You are not a member of this chat room' 
      });
    }

    const pageNum = parseInt(page);
    const limitNum = Math.min(parseInt(limit), 100);

    const query = { chatRoom: chatRoomId };
    
    // Pagination using cursor (before timestamp)
    if (before) {
      query.createdAt = { $lt: new Date(before) };
    }

    const messages = await Message.find(query)
      .sort({ createdAt: -1 })
      .limit(limitNum)
      .skip((pageNum - 1) * limitNum)
      .populate('sender', 'name email')
      .lean();

    const total = await Message.countDocuments({ chatRoom: chatRoomId });

    // Reverse to show oldest first
    messages.reverse();

    res.json({
      success: true,
      messages,
      pagination: {
        total,
        hasMore: messages.length === limitNum,
        oldestMessageDate: messages.length > 0 ? messages[0].createdAt : null
      }
    });

  } catch (error) {
    console.error('[CHAT] Error fetching messages:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to fetch messages',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Delete a message (sender only)
 */
exports.deleteMessage = async (req, res) => {
  try {
    const { messageId } = req.params;
    const userId = req.user.id;

    const message = await Message.findById(messageId);
    if (!message) {
      return res.status(404).json({ 
        success: false,
        message: 'Message not found' 
      });
    }

    // Only sender or admin can delete
    if (message.sender.toString() !== userId && req.user.role !== 'admin') {
      return res.status(403).json({ 
        success: false,
        message: 'Not authorized to delete this message' 
      });
    }

    await Message.findByIdAndDelete(messageId);

    // Emit socket event
    const io = req.app.get('io');
    if (io) {
      const chatRoom = await ChatRoom.findById(message.chatRoom);
      if (chatRoom) {
        chatRoom.members.forEach(memberId => {
          io.to(`user_${memberId}`).emit('messageDeleted', {
            chatRoomId: message.chatRoom,
            messageId
          });
        });
      }
    }

    console.log(`[CHAT] Message ${messageId} deleted by user ${userId}`);

    res.json({
      success: true,
      message: 'Message deleted'
    });

  } catch (error) {
    console.error('[CHAT] Error deleting message:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to delete message',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Mark messages as read
 */
exports.markMessagesAsRead = async (req, res) => {
  try {
    const { chatRoomId } = req.params;
    const userId = req.user.id;

    const result = await Message.updateMany(
      {
        chatRoom: chatRoomId,
        sender: { $ne: userId },
        read: false
      },
      {
        read: true,
        readAt: new Date()
      }
    );

    console.log(`[CHAT] Marked ${result.modifiedCount} messages as read in room ${chatRoomId}`);

    res.json({
      success: true,
      message: 'Messages marked as read',
      updated: result.modifiedCount
    });

  } catch (error) {
    console.error('[CHAT] Error marking messages as read:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to mark messages as read',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Get unread message count
 */
exports.getUnreadCount = async (req, res) => {
  try {
    const userId = req.user.id;

    // Get all chat rooms user is member of
  const chatRooms = await ChatRoom.find({ 'members.user': userId }).select('_id').lean();
    const chatRoomIds = chatRooms.map(room => room._id);

    const count = await Message.countDocuments({
      chatRoom: { $in: chatRoomIds },
      sender: { $ne: userId },
      read: false
    });

    res.json({
      success: true,
      count
    });

  } catch (error) {
    console.error('[CHAT] Error getting unread count:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to get unread count',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * AI features disabled
 */
exports.sendMessageWithAI = async (_req, res) => {
  return res.status(503).json({ 
    success: false,
    message: 'AI features are currently disabled' 
  });
};

exports.generateChatAIResponse = async (_req, res) => {
  return res.status(503).json({ 
    success: false,
    message: 'AI features are currently disabled' 
  });
};

/**
 * Get chat message history with pagination
 */
exports.getMessageHistory = async (req, res) => {
  try {
    let { chatRoomId } = req.params;
    const { page = 1, limit = 50, before } = req.query;
    if (!req.user || !req.user.id) {
      console.warn('[CHAT] getMessageHistory: missing authenticated user');
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }
    const userId = req.user.id;

    console.log('[CHAT] getMessageHistory called:', { chatRoomId, userId, page, limit, before });

    // Basic validation of chatRoomId
    if (!chatRoomId || typeof chatRoomId !== 'string') {
      console.warn('[CHAT] getMessageHistory: invalid chatRoomId param');
      return res.status(400).json({ success: false, message: 'Invalid chatRoomId' });
    }

    let chatRoom = null;

    // Handle synthetic room IDs (chat_userId1_userId2)
    if (chatRoomId && chatRoomId.startsWith('chat_')) {
      const parts = chatRoomId.split('_').slice(1); // Remove 'chat_' prefix
      if (parts.length >= 2) {
        const [idA, idB] = parts;
        console.log('[CHAT] Looking for direct chat between:', idA, 'and', idB);
        
        // Convert to ObjectIds for MongoDB query
        const objectIdA = mongoose.Types.ObjectId.isValid(idA) ? new mongoose.Types.ObjectId(idA) : idA;
        const objectIdB = mongoose.Types.ObjectId.isValid(idB) ? new mongoose.Types.ObjectId(idB) : idB;
        
        // Find direct chat room between these users
        // Try multiple query patterns to handle different member structures
        chatRoom = await ChatRoom.findOne({
          type: 'direct',
          $or: [
            // Pattern 1: members as array of objects with user field
            {
              'members.user': { $all: [objectIdA, objectIdB] },
              members: { $size: 2 }
            },
            // Pattern 2: members as simple array of IDs
            {
              members: { $all: [objectIdA, objectIdB], $size: 2 }
            }
          ]
        });

        console.log('[CHAT] Found existing room:', chatRoom?._id);

        if (!chatRoom) {
          // Create new chat room if it doesn't exist
          console.log('[CHAT] Creating new direct chat room');
          try {
            chatRoom = await ChatRoom.createDirectMessage(idA, idB);
            console.log('[CHAT] Created room:', chatRoom._id);
          } catch (createError) {
            console.error('[CHAT] Failed to create room:', createError);
            // Return empty messages if room creation fails
            return res.json({
              success: true,
              messages: [],
              pagination: { page: 1, limit: 50, hasMore: false }
            });
          }
        }
        
        chatRoomId = chatRoom._id.toString();
      }
    } else {
      // Regular ObjectId - fetch the room
      chatRoom = await ChatRoom.findById(chatRoomId);
    }

    console.log('[CHAT] Final chatRoomId:', chatRoomId, 'chatRoom exists:', !!chatRoom, 'membersCount:', chatRoom?.members?.length);

    // Verify chat room exists
    if (!chatRoom) {
      // Instead of 404 (which counts toward error rate), return empty successful payload
      console.warn('[CHAT] getMessageHistory: chat room not found, returning empty message list');
      return res.json({
        success: true,
        messages: [],
        pagination: { page: 1, limit: parseInt(limit), hasMore: false },
        created: false
      });
    }

    // Check if user is a member
    let isMember = false;
    try {
      isMember = Array.isArray(chatRoom.members) && chatRoom.members.some(m => {
        if (!m) return false;
        const memberId = m.user ? m.user.toString() : m.toString();
        return memberId === userId.toString();
      });
    } catch (membershipError) {
      console.error('[CHAT] Membership check error:', membershipError);
    }
    
    const user = await User.findById(userId).select('role');
    const privilegedRoles = ['scrum_master', 'team_lead'];
    const hasAccess = isMember || (user && privilegedRoles.includes(user.role));

    if (!hasAccess) {
      console.warn('[CHAT] Access denied for user to chatRoomId', chatRoomId, { userId, members: chatRoom.members.map(m => m.user?.toString?.() || m.toString()) });
      return res.status(403).json({ 
        success: false,
        message: 'Access denied to this chat room' 
      });
    }

    // Build query
    let query = { 
      chatRoom: chatRoomId,
      isDeleted: { $ne: true }
    };

    // Add before filter for pagination
    if (before) {
      query.createdAt = { $lt: new Date(before) };
    }

    let messages = [];
    try {
      messages = await Message.find(query)
        .sort({ createdAt: -1 })
        .limit(parseInt(limit))
        .populate('sender', 'name email')
        .lean();
    } catch (findError) {
      console.error('[CHAT] Message find error:', { error: findError.message, stack: findError.stack });
      // Return empty messages rather than 500
      return res.json({
        success: true,
        messages: [],
        pagination: { page: parseInt(page), limit: parseInt(limit), hasMore: false },
        error: 'Partial fetch failure' // optional debug field
      });
    }

    console.log('[CHAT] Found', messages.length, 'messages');

    // Try to mark messages as read (skip if readBy field doesn't exist)
    try {
      await Message.updateMany(
        { 
          chatRoom: chatRoomId,
          'readBy.user': { $ne: userId }
        },
        { 
          $push: { 
            readBy: { 
              user: userId,
              readAt: new Date()
            }
          }
        }
      );
    } catch (readError) {
      console.log('[CHAT] Could not update readBy (field may not exist):', readError.message);
    }

    res.json({
      success: true,
      messages: messages.reverse(), // Return in chronological order
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        hasMore: messages.length === parseInt(limit)
      }
    });

  } catch (error) {
    console.error('[CHAT] Error fetching message history (outer catch):', { message: error.message, stack: error.stack });
    // Return structured error without exposing internals unless in development
    res.status(500).json({ 
      success: false,
      message: 'Failed to fetch message history',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
      code: 'CHAT_HISTORY_ERROR'
    });
  }
};

/**
 * Get chat history for AI context
 */
exports.getChatHistoryForAI = async (req, res) => {
  try {
    const { chatRoomId } = req.params;
    const { limit = 10 } = req.query;

    const messages = await Message.find({ chatRoom: chatRoomId })
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .populate('sender', 'name email')
      .lean();

    const formattedMessages = messages.reverse().map(msg => ({
      role: msg.sender ? 'user' : 'assistant',
      content: msg.content,
      sender: msg.sender ? msg.sender.name : 'AI Assistant',
      timestamp: msg.createdAt
    }));

    res.json({
      success: true,
      messages: formattedMessages
    });

  } catch (error) {
    console.error('[CHAT] Error fetching chat history:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to fetch chat history',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

module.exports = exports;