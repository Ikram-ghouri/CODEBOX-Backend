// Minimal signaling server for one-to-one WebRTC using Socket.IO
// Independent from the main app to avoid unrelated startup failures
require('dotenv').config();
const express = require('express');
const http = require('http');
const cors = require('cors');
const { Server } = require('socket.io');

const app = express();
app.use(cors({
  origin: process.env.FRONTEND_URL?.split(',') || ['http://localhost:3000'],
  credentials: true,
}));
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: process.env.FRONTEND_URL?.split(',') || ['http://localhost:3000'],
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

// Simple health
app.get('/health', (_req, res) => res.json({ ok: true, service: 'webrtc-signal', ts: Date.now() }));

io.on('connection', (socket) => {
  console.log('🔌 client connected', socket.id);

  socket.on('joinCall', ({ callId, userId }) => {
    socket.join(`call_${callId}`);
    socket.data.userId = userId;
    socket.data.callId = callId;
    socket.to(`call_${callId}`).emit('participantJoined', { userId, callId });
  });

  // Minimal three events for signaling
  socket.on('rtcOffer', ({ callId, offer, targetUserId }) => {
    if (targetUserId) {
      io.to(`user_${targetUserId}`).emit('rtcOffer', { offer, from: socket.data.userId, callId });
    } else {
      socket.to(`call_${callId}`).emit('rtcOffer', { offer, from: socket.data.userId, callId });
    }
  });

  socket.on('rtcAnswer', ({ callId, answer, targetUserId }) => {
    if (targetUserId) {
      io.to(`user_${targetUserId}`).emit('rtcAnswer', { answer, from: socket.data.userId, callId });
    } else {
      socket.to(`call_${callId}`).emit('rtcAnswer', { answer, from: socket.data.userId, callId });
    }
  });

  socket.on('rtcIceCandidate', ({ callId, candidate, targetUserId }) => {
    if (targetUserId) {
      io.to(`user_${targetUserId}`).emit('rtcIceCandidate', { candidate, from: socket.data.userId, callId });
    } else {
      socket.to(`call_${callId}`).emit('rtcIceCandidate', { candidate, from: socket.data.userId, callId });
    }
  });

  socket.on('disconnect', () => {
    if (socket.data?.callId && socket.data?.userId) {
      socket.to(`call_${socket.data.callId}`).emit('participantDisconnected', {
        callId: socket.data.callId,
        userId: socket.data.userId,
      });
    }
  });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`🚀 Minimal WebRTC signaling server listening on ${PORT}`);
});
