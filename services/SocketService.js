const io = require('socket.io');
const crypto = require('crypto');

// Use crypto.randomUUID where available to avoid ESM uuid import issues in test environments
const uuidv4 = () => {
  if (crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}`;
};

class SocketService {
  constructor(server) {
    this.io = io(server, {
      cors: {
        origin: process.env.FRONTEND_URL || "http://localhost:3000",
        methods: ["GET", "POST"],
        credentials: true
      },
      path: '/socket.io'
    });

    this.rooms = new Map();
    this.userSockets = new Map();
    this.initialize();
  }

  initialize() {
    this.io.on('connection', (socket) => {
      console.log('New client connected:', socket.id);

      // Authentication
      socket.on('authenticate', async (token) => {
        try {
          const user = await this.verifyToken(token);
          this.userSockets.set(user.id, socket);
          socket.user = user;
          socket.emit('authenticated', { status: 'success' });
        } catch (error) {
          socket.emit('auth_error', { message: 'Authentication failed' });
        }
      });

      // Video Call Events
      socket.on('initiateCall', (data) => this.handleInitiateCall(socket, data));
      socket.on('acceptCall', (data) => this.handleAcceptCall(socket, data));
      socket.on('rejectCall', (data) => this.handleRejectCall(socket, data));
      socket.on('endCall', (data) => this.handleEndCall(socket, data));
      
      // WebRTC Signaling
      socket.on('webrtc-offer', (data) => this.handleWebRTCOffer(socket, data));
      socket.on('webrtc-answer', (data) => this.handleWebRTCAnswer(socket, data));
      socket.on('webrtc-ice-candidate', (data) => this.handleICECandidate(socket, data));
      
      // Screen Sharing
      socket.on('screenShareStart', (data) => this.handleScreenShare(socket, data));
      socket.on('screenShareStop', (data) => this.handleScreenShareStop(socket, data));
      
      // Chat Events
      socket.on('joinRoom', (roomId) => this.handleJoinRoom(socket, roomId));
      socket.on('leaveRoom', (roomId) => this.handleLeaveRoom(socket, roomId));
      socket.on('sendMessage', (data) => this.handleMessage(socket, data));
      socket.on('typing', (data) => this.handleTyping(socket, data));
      
      // Disconnect handling
      socket.on('disconnect', () => this.handleDisconnect(socket));
    });
  }

  async verifyToken(token) {
    // Implement token verification
    return jwt.verify(token, process.env.JWT_SECRET);
  }

  handleInitiateCall(socket, { targetUserId, callType }) {
    const callId = uuidv4();
    const targetSocket = this.userSockets.get(targetUserId);
    
    if (targetSocket) {
      targetSocket.emit('incomingCall', {
        callId,
        callerId: socket.user.id,
        callerName: socket.user.name,
        callType
      });
      
      socket.emit('callInitiated', { callId });
    } else {
      socket.emit('callFailed', { message: 'User is offline' });
    }
  }

  handleAcceptCall(socket, { callId, targetUserId }) {
    const callerSocket = this.userSockets.get(targetUserId);
    if (callerSocket) {
      const roomId = `call-${callId}`;
      socket.join(roomId);
      callerSocket.join(roomId);
      
      this.io.to(roomId).emit('callConnected', {
        roomId,
        participants: [targetUserId, socket.user.id]
      });
    }
  }

  handleWebRTCOffer(socket, data) {
    const targetSocket = this.userSockets.get(data.targetUserId);
    if (targetSocket) {
      targetSocket.emit('webrtc-offer', {
        offer: data.offer,
        callerId: socket.user.id
      });
    }
  }

  handleWebRTCAnswer(socket, data) {
    const targetSocket = this.userSockets.get(data.targetUserId);
    if (targetSocket) {
      targetSocket.emit('webrtc-answer', {
        answer: data.answer,
        calleeId: socket.user.id
      });
    }
  }

  handleICECandidate(socket, data) {
    const targetSocket = this.userSockets.get(data.targetUserId);
    if (targetSocket) {
      targetSocket.emit('webrtc-ice-candidate', {
        candidate: data.candidate,
        userId: socket.user.id
      });
    }
  }

  handleScreenShare(socket, { roomId, stream }) {
    socket.to(roomId).emit('screenShareStarted', {
      userId: socket.user.id,
      stream
    });
  }

  handleMessage(socket, { roomId, message, type = 'text' }) {
    const messageData = {
      id: uuidv4(),
      sender: socket.user.id,
      senderName: socket.user.name,
      content: message,
      type,
      timestamp: new Date()
    };
    
    this.io.to(roomId).emit('newMessage', messageData);
  }

  handleDisconnect(socket) {
    if (socket.user) {
      this.userSockets.delete(socket.user.id);
      // Notify others about disconnection
      socket.broadcast.emit('userOffline', { userId: socket.user.id });
    }
  }
}

module.exports = SocketService;