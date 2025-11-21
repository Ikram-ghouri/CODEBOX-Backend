const socketIo = require('socket.io');
const jwt = require('jsonwebtoken');
const Message = require('../models/message');
const ChatRoom = require('../models/chatRoom');
const Call = require('../models/call');
const User = require('../models/user');
const Task = require('../models/task');

/**
 * Initialize Socket.IO with authentication and event handlers
 * @param {Object} server - HTTP server instance
 * @returns {Object} - Configured Socket.IO instance
 */
const initializeSocket = (server) => {
    const io = socketIo(server, {
        cors: {
            origin: process.env.CLIENT_URL || 'http://localhost:3000',
            methods: ['GET', 'POST'],
            credentials: true
        }
    });

    // Authentication middleware
    io.use(async (socket, next) => {
        try {
            const token = socket.handshake.auth.token;
            if (!token) {
                return next(new Error('Authentication error'));
            }

            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            socket.user = decoded;
            next();
        } catch (error) {
            next(new Error('Authentication error'));
        }
    });

    // Connection handler
    io.on('connection', (socket) => {
        console.log(`User connected: ${socket.user.id}`);
        
        // Update user's online status
        handleUserStatus(socket, true);

        // Join user's rooms
        handleRoomJoining(socket);

        // Chat message handlers
        setupChatHandlers(socket);

        // Video call handlers
        setupCallHandlers(socket);

        // Task update handlers
        setupTaskHandlers(socket);

        // Disconnection handler
        socket.on('disconnect', () => {
            handleUserStatus(socket, false);
            console.log(`User disconnected: ${socket.user.id}`);
        });
    });

    return io;
};

/**
 * Handle user online status
 * @param {Object} socket - Socket instance
 * @param {boolean} isOnline - Online status
 */
const handleUserStatus = async (socket, isOnline) => {
    try {
        await User.findByIdAndUpdate(socket.user.id, {
            isOnline,
            lastSeen: isOnline ? undefined : new Date()
        });

        // Broadcast status to relevant users
        socket.broadcast.emit('userStatus', {
            userId: socket.user.id,
            isOnline,
            lastSeen: isOnline ? undefined : new Date()
        });
    } catch (error) {
        console.error('Error updating user status:', error);
    }
};

/**
 * Handle room joining for user
 * @param {Object} socket - Socket instance
 */
const handleRoomJoining = async (socket) => {
    try {
        // Get user's chat rooms
        const chatRooms = await ChatRoom.find({
            participants: socket.user.id
        });

        // Join each chat room
        chatRooms.forEach(room => {
            socket.join(`chat:${room._id}`);
        });

        // Join user's personal room for direct messages
        socket.join(`user:${socket.user.id}`);

        // Handle joining project rooms
        socket.on('joinProject', async (projectId) => {
            socket.join(`project:${projectId}`);
        });

        // Handle joining call rooms
        socket.on('joinCall', async (callId) => {
            socket.join(`call:${callId}`);
        });
    } catch (error) {
        console.error('Error joining rooms:', error);
    }
};

/**
 * Set up chat message handlers
 * @param {Object} socket - Socket instance
 */
const setupChatHandlers = (socket) => {
    // Send message
    socket.on('chatMessage', async (data) => {
        try {
            const { roomId, content, attachments } = data;

            // Resolve sender id and role (support different token shapes)
            const senderId = (socket.user && (socket.user.id || (socket.user.user && socket.user.user.id))) || socket.user;
            const senderRole = (socket.user && (socket.user.role || (socket.user.user && socket.user.user.role))) || null;

            // Basic validation
            if (!roomId || !content) {
                return socket.emit('error', { message: 'roomId and content are required' });
            }

            // Verify chat room exists
            const room = await ChatRoom.findById(roomId);
            if (!room) {
                return socket.emit('error', { message: 'Chat room not found' });
            }

            // If sender is member of room, allow. Otherwise allow only privileged roles.
            const isMember = room.participants.some(p => p.toString() === senderId.toString());
            const privilegedRoles = ['scrum_master', 'team_lead'];

            if (!isMember) {
                // If sender has an elevated role we allow sending (TeamLead / ScrumMaster)
                if (!senderRole || !privilegedRoles.includes(senderRole)) {
                    return socket.emit('error', { message: 'You are not a member of this chat room' });
                }
            }

            // Create message with proper schema
            const message = await Message.create({
                chatRoom: roomId,
                sender: senderId,
                content,
                type: 'text',
                attachments: attachments || [],
                status: 'sent'
            });

            await message.populate('sender', 'name avatar email');
            await message.populate('chatRoom', 'name type');

            // Broadcast to room (use socket.to / io from socket.server)
            const namespaceIo = socket.server || socket.broadcast.server;
            if (namespaceIo && typeof namespaceIo.to === 'function') {
                namespaceIo.to(`chat:${roomId}`).emit('chatMessage', message);
            } else {
                // Fallback: broadcast to room using socket
                socket.to(`chat:${roomId}`).emit('chatMessage', message);
            }

            // Send notifications to offline participants
            const offlineParticipants = await User.find({
                _id: { $in: room.participants.filter(p => p.toString() !== senderId.toString()) },
                isOnline: { $ne: true }
            }).select('_id name');

            // Create notifications for offline users
            const Notification = require('../models/notification');
            const sender = await User.findById(senderId).select('name');
            
            for (const participant of offlineParticipants) {
                await Notification.create({
                    title: `New message from ${sender?.name || 'Unknown User'}`,
                    message: content.length > 50 ? content.substring(0, 50) + '...' : content,
                    type: 'message',
                    priority: 'normal',
                    userId: participant._id,
                    fromUser: senderId,
                    messageId: message._id,
                    chatRoomId: roomId,
                    isRead: false
                });

                // Send push notification to user's personal room if they're connected
                const namespaceIo = socket.server || socket.broadcast.server;
                if (namespaceIo && typeof namespaceIo.to === 'function') {
                    namespaceIo.to(`user:${participant._id}`).emit('notification', {
                        title: `New message from ${sender?.name || 'Unknown User'}`,
                        message: content.length > 50 ? content.substring(0, 50) + '...' : content,
                        type: 'message',
                        chatRoomId: roomId,
                        messageId: message._id
                    });
                }
            }
        } catch (error) {
            console.error('Error sending message:', error);
            socket.emit('error', { message: 'Error sending message' });
        }
    });

    // Typing indicator
    socket.on('typing', (data) => {
        socket.to(`chat:${data.roomId}`).emit('userTyping', {
            userId: socket.user.id,
            roomId: data.roomId,
            isTyping: data.isTyping
        });
    });
};

/**
 * Set up video call handlers
 * @param {Object} socket - Socket instance
 */
const setupCallHandlers = (socket) => {
    // Call signaling
    socket.on('webrtc-offer', (data) => {
        socket.to(`call:${data.callId}`).emit('webrtc-offer', {
            offer: data.offer,
            callerId: socket.user.id
        });
    });

    socket.on('webrtc-answer', (data) => {
        socket.to(`call:${data.callId}`).emit('webrtc-answer', {
            answer: data.answer,
            calleeId: socket.user.id
        });
    });

    socket.on('webrtc-ice-candidate', (data) => {
        socket.to(`call:${data.callId}`).emit('webrtc-ice-candidate', {
            candidate: data.candidate,
            userId: socket.user.id
        });
    });

    // Screen sharing
    socket.on('screenShareOffer', (data) => {
        socket.to(`call:${data.callId}`).emit('screenShareOffer', {
            offer: data.offer,
            userId: socket.user.id
        });
    });

    // Call status updates
    socket.on('callEnded', async (data) => {
        const callRoom = `call:${data.callId}`;
        socket.to(callRoom).emit('callEnded', {
            callId: data.callId,
            userId: socket.user.id
        });
        
        // Update call record
        await Call.findByIdAndUpdate(data.callId, {
            endedAt: new Date(),
            status: 'ended'
        });
    });

    // Handle incoming call notifications
    socket.on('initiateCall', async (data) => {
        try {
            const { participants, callType = 'video', chatRoomId } = data;
            const callerId = socket.user.id;

            // Create call record
            const call = await Call.create({
                participants: [callerId, ...participants],
                initiator: callerId,
                type: callType,
                status: 'ringing',
                chatRoom: chatRoomId
            });

            // Get caller info
            const caller = await User.findById(callerId).select('name avatar');
            
            // Send notifications to participants
            const Notification = require('../models/notification');
            
            for (const participantId of participants) {
                // Create notification
                await Notification.create({
                    title: `Incoming ${callType} call`,
                    message: `${caller?.name || 'Unknown User'} is calling you`,
                    type: 'call',
                    priority: 'high',
                    userId: participantId,
                    fromUser: callerId,
                    callId: call._id,
                    chatRoomId: chatRoomId,
                    isRead: false
                });

                // Send real-time call notification
                socket.to(`user:${participantId}`).emit('incomingCall', {
                    callId: call._id,
                    caller: {
                        id: callerId,
                        name: caller?.name,
                        avatar: caller?.avatar
                    },
                    callType,
                    chatRoomId
                });
            }

            socket.emit('callInitiated', { callId: call._id });
        } catch (error) {
            console.error('Error initiating call:', error);
            socket.emit('error', { message: 'Failed to initiate call' });
        }
    });

    // Handle call response
    socket.on('respondToCall', async (data) => {
        try {
            const { callId, response } = data; // response: 'accept' or 'reject'
            const userId = socket.user.id;

            const call = await Call.findById(callId);
            if (!call) {
                return socket.emit('error', { message: 'Call not found' });
            }

            if (response === 'accept') {
                socket.to(`call:${callId}`).emit('callAccepted', {
                    callId,
                    userId,
                    participant: socket.user
                });
            } else {
                socket.to(`call:${callId}`).emit('callRejected', {
                    callId,
                    userId
                });
                
                // Update call status if all participants rejected
                await Call.findByIdAndUpdate(callId, {
                    status: 'rejected',
                    endedAt: new Date()
                });
            }
        } catch (error) {
            console.error('Error responding to call:', error);
        }
    });
};

/**
 * Set up task update handlers
 * @param {Object} socket - Socket instance
 */
const setupTaskHandlers = (socket) => {
    socket.on('taskUpdate', async (data) => {
        try {
            const { taskId, updates } = data;
            
            // Update task
            const task = await Task.findByIdAndUpdate(
                taskId,
                updates,
                { new: true }
            ).populate('assignedTo', 'name avatar');

            // Broadcast update to project room
            io.to(`project:${task.project}`).emit('taskUpdated', task);

            // Send notification to task assignee if changed
            if (updates.assignedTo && updates.assignedTo !== task.assignedTo._id.toString()) {
                // Handle assignee notification
                // ... notification logic ...
            }
        } catch (error) {
            console.error('Error updating task:', error);
            socket.emit('error', { message: 'Error updating task' });
        }
    });
};

module.exports = initializeSocket;