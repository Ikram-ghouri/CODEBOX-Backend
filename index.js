require('dotenv').config();
const express = require('express');
const dotenv = require('dotenv');
const cors = require('cors');
const connectDB = require('./config/db');
const envConfig = require('./config/environment');
const { connectRedis, checkRedisHealth } = require('./config/redis');
const http = require('http');
const { Server } = require('socket.io');
const { createAdapter } = require('@socket.io/redis-adapter');
const { createClient: createRedisClientV4 } = require('redis');
const jwt = require('jsonwebtoken');
const Message = require('./models/message'); // Import message model
const { logEnvValidation } = require('./utils/envValidator');

// Import production-ready middleware
const { securityMiddleware, apiSecurityHeaders, sanitizeRequest, sensitiveEndpointLimiter, securityAuditLog, ipSecurityCheck } = require('./middleware/security');
const { requestId, requestTimeout, requestLogger, responseCompression, corsMiddleware } = require('./middleware/requestTracking');
const { healthCheck, detailedHealthCheck, readinessCheck } = require('./middleware/health');
const { generalLimiter, authLimiter, apiLimiter } = require('./middleware/rateLimiter');
const { globalErrorHandler, notFound, initializeErrorHandlers } = require('./middleware/errorHandler');
// Logger middleware removed - using console logging for now
const { requestMetrics, healthCheck: monitoringHealth, detailedHealthCheck: monitoringDetailed, readinessCheck: monitoringReady, getMetrics } = require('./middleware/monitoring');
const { apiVersioning, getApiVersions } = require('./middleware/apiVersioning');
const { paginationMiddleware, validatePaginationParams } = require('./utils/pagination');
const { retryMiddleware } = require('./middleware/retryMechanism');
const { withCircuitBreaker, getCircuitBreakerStatus } = require('./middleware/circuitBreaker');
const { getCsrfToken } = require('./middleware/csrfProtection');
const gitlabRoutes = require('./routes/gitlabRoutes');
const { performanceMonitor } = require('./services/PerformanceMonitoringService');
const { cacheService } = require('./services/CacheService');
const { dbOptimizationService } = require('./services/DatabaseOptimizationService');
const { advancedSearchService } = require('./services/AdvancedSearchService');
// Chat controllers (for direct route binding where necessary)
const chatControllers = require('./controllers/chatControllers');
const chatRate = require('./middleware/rateLimiter');
const chatAuthModule = require('./middleware/authMiddleware');
const chatAuth = typeof chatAuthModule === 'function' ? chatAuthModule : chatAuthModule.authMiddleware;

// Global safety nets for diagnostics
process.on('unhandledRejection', (reason, promise) => {
  try {
    console.error('[GLOBAL] Unhandled Promise Rejection:', {
      reason: reason && reason.message ? reason.message : String(reason),
      stack: reason && reason.stack
    });
  } catch (e) {
    console.error('[GLOBAL] Failed to log unhandledRejection', e);
  }
});
process.on('uncaughtException', (err) => {
  try {
    console.error('[GLOBAL] Uncaught Exception:', { message: err.message, stack: err.stack });
  } catch (e) {
    console.error('[GLOBAL] Failed to log uncaughtException', e);
  }
});

// Load environment variables
dotenv.config();

// Validate environment variables
logEnvValidation();

// In test environment, avoid side-effects like DB connections and server start
const IS_TEST = process.env.NODE_ENV === 'test';

// Connect to databases (skip during tests)
if (!IS_TEST) {
  connectDB();
  
  // Only connect to Redis if enabled
  if (process.env.REDIS_ENABLED === 'true') {
    connectRedis();
  } else {
    console.log('📝 Redis is disabled - using in-memory cache fallback');
  }

  (async () => {
    try {
      await cacheService.initialize();
    } catch (error) {
      console.error('Failed to initialize cache service:', error.message || error);
    }

    try {
      await dbOptimizationService.initialize();
    } catch (error) {
      console.error('Failed to initialize database optimization service:', error.message || error);
    }

    try {
      await advancedSearchService.initialize();
    } catch (error) {
      console.error('Failed to initialize advanced search service:', error.message || error);
    }

    try {
      performanceMonitor.initialize();
    } catch (error) {
      console.error('Failed to initialize performance monitoring service:', error.message || error);
    }
  })();
}

// Init express
const app = express();

// Trust proxy for accurate IP addresses behind load balancers
app.set('trust proxy', 1);

// Apply comprehensive security middleware
app.use(securityMiddleware);

// Request tracking
app.use(requestId);

// CORS (use configured origins; supports array or string)
app.use(cors({
  origin: envConfig.corsOrigin,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  credentials: envConfig.corsCredentials !== false
}));
// Request timeout
app.use(requestTimeout(30000)); // 30 second timeout

// Rate limiting
app.use(generalLimiter);

// Response compression
app.use(responseCompression);

// Request logging
app.use(requestLogger);

app.use(requestMetrics);

app.use(performanceMonitor.middleware());


app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Input sanitization
app.use(sanitizeRequest);

// API versioning
app.use('/api', apiVersioning);

// Pagination middleware for API routes
app.use('/api', paginationMiddleware());

// Retry mechanism for API routes
app.use('/api', retryMiddleware());

// Security audit logging
app.use(securityAuditLog);

// IP security check
app.use(ipSecurityCheck);

// Enhanced Security Middleware
const { securityHeaders } = require('./middleware/authSecurity');

// Apply enhanced security headers
app.use(securityHeaders);

// Enhanced Authentication Routes
app.use('/api/v1/auth', require('./routes/authSecurity'));

// API Routes with rate limiting
app.use('/api/auth', authLimiter, require('./routes/authRoutes'));
app.use('/api/projects', apiLimiter, require('./routes/projectRoutes'));
app.use('/api/tasks', apiLimiter, require('./routes/taskRoutes'));
app.use('/api/kanban', apiLimiter, require('./routes/kanbanRoutes'));
app.use('/api/projects/:projectId/sprints', apiLimiter, require('./routes/sprintRoutes'));
app.use('/api/product-backlog', apiLimiter, require('./routes/productBacklogRoutes'));
app.use('/api/files', require('./routes/fileRoutes'));

// Test endpoint to verify /api/chat is working
app.get('/api/chat/test', (req, res) => {
  console.log('[TEST] Chat test endpoint hit');
  res.json({ message: 'Chat API is working', timestamp: new Date().toISOString() });
});

// Debug middleware for chat routes
app.use('/api/chat', (req, res, next) => {
  console.log('[DEBUG] Chat route hit BEFORE router:', {
    method: req.method,
    url: req.url,
    originalUrl: req.originalUrl,
    path: req.path,
    params: req.params
  });
  next();
});

app.use('/api/chat', require('./routes/messagesRoutes'));

// Explicit direct binding for chat history to avoid any router resolution issues
app.get('/api/chat/history/:chatRoomId', chatAuth, (req, res, next) => {
  try {
    console.log('[BYPASS CHAT] Direct history route invoked', {
      chatRoomId: req.params.chatRoomId,
      userId: req.user?.id
    });
    return chatControllers.getMessageHistory(req, res, next);
  } catch (e) {
    console.error('[BYPASS CHAT] Error in direct history route:', e);
    next(e);
  }
});
app.use('/api/recommendations', apiLimiter, require('./routes/recommendationRoutes'));
app.use('/api/notifications', apiLimiter, require('./routes/notificationRoutes'));
app.use('/api/analytics', apiLimiter, require('./routes/analyticsRoutes'));
app.use('/api/scrum-metrics', apiLimiter, require('./routes/scrumMetricsRoutes'));
app.use('/api/realtime', apiLimiter, require('./routes/realtimeRoutes'));
app.use('/api/visualization', apiLimiter, require('./routes/visualizationRoutes'));
app.use('/api/data-ingestion', apiLimiter, require('./routes/dataIngestionRoutes'));
app.use('/api/admin/performance', apiLimiter, require('./routes/admin'));

// SCRUM-specific routes
app.use('/api/product-increments', apiLimiter, require('./routes/productIncrementRoutes'));
app.use('/api/product-goals', apiLimiter, require('./routes/productGoalRoutes'));
app.use('/api/projects/:projectId/epics', apiLimiter, require('./routes/epicRoutes'));
app.use('/api', apiLimiter, require('./routes/backlogRefinementRoutes'));
app.use('/api', apiLimiter, require('./routes/sprintDurationRoutes'));
app.use('/api', apiLimiter, require('./routes/releaseSprintRoutes'));
app.use('/api', apiLimiter, require('./routes/sprintCommitmentRoutes'));
app.use('/api/daily-scrum', apiLimiter, require('./routes/dailyScrumRoutes'));
app.use('/api/sprint-review', apiLimiter, require('./routes/sprintReviewRoutes'));
app.use('/api/sprint-retrospective', apiLimiter, require('./routes/sprintRetrospectiveRoutes'));
app.use('/api', apiLimiter, require('./routes/metricsRoutes'));
app.use('/api/v1/stakeholders', apiLimiter, require('./routes/stakeholderRoutes'));
app.use('/api/risk', apiLimiter, require('./routes/riskRoutes'));
app.use('/api/dependency', apiLimiter, require('./routes/dependencyRoutes'));
app.use('/api/dod', apiLimiter, require('./routes/definitionOfDoneRoutes'));
app.use('/api', apiLimiter, require('./routes/backlogRefinementRoutes'));

// SCRUM Master Facilitation routes
app.use('/api/scrum-master-facilitation', apiLimiter, require('./routes/scrumMasterFacilitationRoutes'));

// Product Owner Accountability routes
app.use('/api/product-owner-accountability', apiLimiter, require('./routes/productOwnerAccountabilityRoutes'));

// Development Team Self-Organization routes
app.use('/api/development-team-self-organization', apiLimiter, require('./routes/developmentTeamSelfOrganizationRoutes'));

// Legacy routes - will remove in future versions

// GitLab routes (registered after app initialization)
app.use('/api/gitlab', gitlabRoutes);

// Invite routes (admin invite codes and redeem)
app.use('/api/invite', require('./routes/inviteRoutes'));

// Landing chatbot routes
app.use('/api/chatbot', require('./routes/landingChatbotRoutes'));

// Video call routes
app.use('/api/calls', apiLimiter, require('./routes/videoCallRoutes'));

// Root Route
app.get('/', (req, res) => {
  res.json({
    message: 'Welcome to the CodeBox Scrum Tool API',
    version: '1.0.0',
    status: 'running',
    timestamp: new Date().toISOString(),
    chatbot: {
      message: '💬 Need help? Chat with our interactive guide!',
      endpoint: '/api/chatbot/message',
      status: '/api/chatbot/status'
    }
  });
});

// Health check endpoints
app.get('/health', monitoringHealth);
app.get('/health/detailed', monitoringDetailed);
app.get('/ready', monitoringReady);

// Redis health endpoint
app.get('/api/redis/health', async (req, res) => {
  try {
    const status = await checkRedisHealth();
    const httpCode = status.status === 'connected' ? 200 : (status.status === 'disconnected' ? 503 : 500);
    res.status(httpCode).json(status);
  } catch (e) {
    res.status(500).json({ status: 'error', error: e?.message || String(e) });
  }
});

// Metrics endpoint
app.get('/metrics', getMetrics);

// API versions endpoint
app.get('/api/versions', getApiVersions);

// Circuit breaker status endpoint
app.get('/api/circuit-breaker/status', getCircuitBreakerStatus);

// CSRF token endpoint
app.get('/api/csrf-token', getCsrfToken);

// Retry stats endpoint
app.get('/api/retry/stats', require('./middleware/retryMechanism').getRetryStats);

// 404 handler
app.use(notFound);

// Error handling middleware
app.use(globalErrorHandler);

// Create HTTP server
const server = http.createServer(app);

// Initialize SystemInitializer with server for real-time services
const SystemInitializer = require('./services/SystemInitializer');
const cron = require('node-cron');
const BurndownService = require('./services/analytics/BurndownService');

// Initialize error handlers
if (!IS_TEST) {
  initializeErrorHandlers(server);
}

// Setup plain WebSocket for specialized use (scoped to /ws to avoid colliding with socket.io)
// const WebSocket = require('ws');
// // Bind plain ws server to a dedicated path so Socket.IO's /socket.io path is not intercepted
// const wss = new WebSocket.Server({ server, path: '/ws' });

// wss.on('connection', (ws, req) => {
//   console.log('🔌 Plain WebSocket client connected on /ws');
//   // Optionally inspect req for auth or headers if needed
//   try {
//     ws.send('Hello from plain WebSocket server!');
//   } catch (err) {
//     console.error('Error sending greeting on plain ws:', err);
//   }
// });

// Setup Socket.IO (allows multiple local frontend origins via FRONTEND_URL)
const io = new Server(server, {
  cors: {
    origin: envConfig.corsOrigin,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    credentials: envConfig.corsCredentials !== false
  }
});


// Make io available to controllers
app.set('io', io);

// Optional: scale Socket.IO using Redis adapter when enabled
(async () => {
  try {
    const redisEnabled = String(process.env.REDIS_ENABLED || 'true').toLowerCase();
    if (redisEnabled !== 'false' && redisEnabled !== '0' && redisEnabled !== 'no') {
      const url = process.env.REDIS_URL || `redis://${process.env.REDIS_HOST || 'localhost'}:${process.env.REDIS_PORT || 6379}`;
      const pubClient = createRedisClientV4({ url });
      const subClient = pubClient.duplicate();
      await Promise.all([pubClient.connect(), subClient.connect()]);
      io.adapter(createAdapter(pubClient, subClient));
      console.log('🔌 Socket.IO Redis adapter enabled');
    } else {
      console.log('ℹ️ Socket.IO Redis adapter disabled via REDIS_ENABLED=false');
    }
  } catch (e) {
    console.warn('⚠️ Failed to enable Socket.IO Redis adapter, proceeding without it:', e?.message || e);
  }
})();

// Track online users (lightweight in-memory for demo; use Redis for multi-instance)
const PresenceService = require('./services/realtime/PresenceService');
const onlineUsers = new Set(); // fallback only

// Handle Socket.IO connections
io.on('connection', (socket) => {
  console.log('✅ New client connected:', socket.id);

  // User authentication
  socket.on('authenticate', (token) => {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.userId = decoded.user.id;
      socket.join(`user_${decoded.user.id}`);
      console.log(`🔐 User ${decoded.user.id} authenticated`);
      onlineUsers.add(socket.userId);
      PresenceService.addOnline(socket.userId, socket.id).catch(() => {});
      socket.broadcast.emit('user_online', { userId: socket.userId });
    } catch (error) {
      socket.emit('auth_error', { message: 'Invalid token' });
    }
  });

  // Join chat room
  socket.on('joinRoom', (chatRoomId) => {
    socket.join(chatRoomId);
    console.log(`📥 User ${socket.id} joined room ${chatRoomId}`);
  });

  // Join project room for real-time updates
  socket.on('joinProject', (projectId) => {
    socket.join(`project_${projectId}`);
    console.log(`📁 User ${socket.id} joined project ${projectId}`);
  });

  // Join call room
  socket.on('joinCall', ({ callId, userId }) => {
    socket.join(`call_${callId}`);
    socket.callId = callId;
    socket.userId = userId || socket.userId;
    console.log(`📞 User ${socket.userId} joined call ${callId}`);
    // Notify others in the call that a participant has joined
    try {
      socket.to(`call_${callId}`).emit('participantJoined', {
        callId,
        userId: socket.userId
      });
    } catch (e) {
      console.warn('Failed to emit participantJoined', e);
    }
  });

  // Leave call room
  socket.on('leaveCall', ({ callId }) => {
    socket.leave(`call_${callId}`);
    console.log(`📞 User ${socket.userId} left call ${callId}`);
    // Notify others in the call that a participant left
    try {
      socket.to(`call_${callId}`).emit('participantLeft', {
        callId,
        userId: socket.userId
      });
    } catch (e) {
      console.warn('Failed to emit participantLeft', e);
    }
  });

  // ====== SCREEN SHARING WEBRTC SIGNALING ======
  
  // Screen share offer (from sharer to viewers)
  socket.on('screenShareOffer', ({ callId, offer, targetUserId }) => {
    console.log(`🖥️ Screen share offer for call ${callId} to user ${targetUserId}`);
    
    if (targetUserId) {
      io.to(`user_${targetUserId}`).emit('screenShareOffer', {
        callId,
        offer,
        from: socket.userId
      });
    } else {
      socket.to(`call_${callId}`).emit('screenShareOffer', {
        callId,
        offer,
        from: socket.userId
      });
    }
  });

  // Screen share answer (from viewer to sharer)
  socket.on('screenShareAnswer', ({ callId, answer, targetUserId }) => {
    console.log(`🖥️ Screen share answer for call ${callId} to user ${targetUserId}`);
    
    io.to(`user_${targetUserId}`).emit('screenShareAnswer', {
      callId,
      answer,
      from: socket.userId
    });
  });

  // Screen share ICE candidates
  socket.on('screenShareIceCandidate', ({ callId, candidate, targetUserId }) => {
    console.log(`🖥️ Screen share ICE candidate for call ${callId}`);
    
    if (targetUserId) {
      io.to(`user_${targetUserId}`).emit('screenShareIceCandidate', {
        callId,
        candidate,
        from: socket.userId
      });
    } else {
      socket.to(`call_${callId}`).emit('screenShareIceCandidate', {
        callId,
        candidate,
        from: socket.userId
      });
    }
  });

  // ====== REGULAR VIDEO/AUDIO WEBRTC SIGNALING ======

  // WebRTC offer for video/audio
  socket.on('webrtc-offer', (data) => {
    const { callId, offer, targetUserId } = data;
    console.log(`📹 WebRTC offer for call ${callId} to user ${targetUserId}`);
    socket.to(`user_${targetUserId}`).emit('webrtc-offer', {
      callId,
      offer,
      fromUserId: socket.userId
    });
  });

  socket.on('webrtc-answer', (data) => {
    const { callId, answer, targetUserId } = data;
    console.log(`📹 WebRTC answer for call ${callId} to user ${targetUserId}`);
    socket.to(`user_${targetUserId}`).emit('webrtc-answer', {
      callId,
      answer,
      fromUserId: socket.userId
    });
  });

  socket.on('webrtc-ice-candidate', (data) => {
    const { callId, candidate, targetUserId } = data;
    console.log(`📹 WebRTC ICE candidate for call ${callId}`);
    socket.to(`user_${targetUserId}`).emit('webrtc-ice-candidate', {
      callId,
      candidate,
      fromUserId: socket.userId
    });
  });

  // Alternative naming (rtcOffer, rtcAnswer for compatibility)
  socket.on('rtcOffer', ({ callId, offer, targetUserId }) => {
    if (targetUserId) {
      io.to(`user_${targetUserId}`).emit('rtcOffer', {
        callId,
        offer,
        from: socket.userId
      });
    } else {
      socket.to(`call_${callId}`).emit('rtcOffer', {
        callId,
        offer,
        from: socket.userId
      });
    }
  });

  socket.on('rtcAnswer', ({ callId, answer, targetUserId }) => {
    io.to(`user_${targetUserId}`).emit('rtcAnswer', {
      callId,
      answer,
      from: socket.userId
    });
  });

  socket.on('rtcIceCandidate', ({ callId, candidate, targetUserId }) => {
    if (targetUserId) {
      io.to(`user_${targetUserId}`).emit('rtcIceCandidate', {
        callId,
        candidate,
        from: socket.userId
      });
    } else {
      socket.to(`call_${callId}`).emit('rtcIceCandidate', {
        callId,
        candidate,
        from: socket.userId
      });
    }
  });

  // Toggle media (video/audio on/off)
  socket.on('toggleMedia', ({ callId, mediaType, enabled }) => {
    console.log(`🎛️ Toggle ${mediaType} for call ${callId}: ${enabled}`);
    
    socket.to(`call_${callId}`).emit('participantMediaToggled', {
      callId,
      userId: socket.userId,
      mediaType,
      enabled
    });
  });

  // Participant ready to receive media
  socket.on('readyToReceive', ({ callId }) => {
    socket.to(`call_${callId}`).emit('participantReady', {
      callId,
      userId: socket.userId
    });
  });

  // ====== CALL EVENTS ======

  socket.on('incomingCall', (data) => {
    console.log(`📞 Incoming call notification sent to user ${data.participantId}`);
  });

  socket.on('callAccepted', (data) => {
    console.log(`✅ Call ${data.callId} accepted by user ${data.acceptedBy}`);
  });

  socket.on('callRejected', (data) => {
    console.log(`❌ Call ${data.callId} rejected by user ${data.rejectedBy}`);
  });

  socket.on('callEnded', (data) => {
    console.log(`🔚 Call ${data.callId} ended by user ${data.endedBy}`);
  });

  socket.on('participantLeft', (data) => {
    console.log(`👋 Participant ${data.participantId} left call ${data.callId}`);
  });

  // ====== CHAT HANDLERS ======

  // Chat message handler
  socket.on('chatMessage', async (data, ack) => {
    console.log('💬 Message received:', data);

    try {
      // Validate required fields
      if (!data.chatRoom || !data.content) {
        socket.emit('error', { message: 'Chat room and content are required' });
        return;
      }

      // Normalize chatRoom: if it's not an ObjectId, try to resolve a direct ChatRoom between two users
      let chatRoomId = data.chatRoom;
      const looksLikeObjectId = typeof chatRoomId === 'string' && /^[a-f\d]{24}$/i.test(chatRoomId);
      if (!looksLikeObjectId && typeof chatRoomId === 'string') {
        // Expect synthetic form: chat_<userIdA>_<userIdB>
        if (chatRoomId.startsWith('chat_')) {
          const parts = chatRoomId.split('_').slice(1); // drop prefix
          if (parts.length >= 2) {
            const [idA, idB] = parts;
            // Determine sender and recipient
            const senderId = (data.sender || socket.userId || '').toString();
            const otherId = senderId === idA ? idB : (senderId === idB ? idA : idA);
            try {
              const ChatRoom = require('./models/chatRoom');
              const room = await ChatRoom.createDirectMessage(idA, idB);
              chatRoomId = room._id.toString();
            } catch (e) {
              console.error('❌ Failed to resolve direct ChatRoom:', e);
              socket.emit('error', { message: 'Failed to resolve chat room' });
              return;
            }
          }
        }
      }

      // Create and save message
      const newMessage = new Message({
        chatRoom: chatRoomId,
        sender: data.sender || socket.userId,
        content: data.content,
        type: data.type || 'text',
        isAIGenerated: data.isAIGenerated || false,
        aiMetadata: data.aiMetadata || {}
      });

      await newMessage.save();

      // Populate sender info for response
      await newMessage.populate('sender', 'name email');

      // Build payload once
      const payload = {
        _id: newMessage._id,
        chatRoom: data.chatRoom,
        sender: newMessage.sender,
        content: newMessage.content,
        type: newMessage.type,
        isAIGenerated: newMessage.isAIGenerated,
        aiMetadata: newMessage.aiMetadata,
        createdAt: newMessage.createdAt
      };

      // Emit to synthetic chat room so both peers who joined it get the message
      io.to(data.chatRoom).emit('chatMessage', payload, { status: 'delivered' });

      // Acknowledge to sender that message has been saved
      if (typeof ack === 'function') {
        try { ack({ ok: true, messageId: newMessage._id }); } catch (_) {}
      }

      console.log(`💬 Message saved and emitted: ${newMessage._id}`);
    } catch (error) {
      console.error("❌ Error saving message:", error);
      socket.emit('error', { message: 'Failed to send message' });
    }
  });

  // Delivery/Read receipts
  socket.on('message:delivered', async ({ messageId, chatRoom }) => {
    try {
      if (!socket.userId || !messageId) return;
      await Message.updateOne(
        { _id: messageId, 'deliveredTo.user': { $ne: socket.userId } },
        { $push: { deliveredTo: { user: socket.userId, deliveredAt: new Date() } }, $set: { status: 'delivered' } }
      );
      io.to(chatRoom).emit('message:status', { messageId, userId: socket.userId, status: 'delivered' });
    } catch (e) {
      console.warn('Failed to set delivered status', e?.message || e);
    }
  });

  socket.on('message:read', async ({ messageId, chatRoom }) => {
    try {
      if (!socket.userId || !messageId) return;
      await Message.updateOne(
        { _id: messageId, 'readBy.user': { $ne: socket.userId } },
        { $push: { readBy: { user: socket.userId, readAt: new Date() } }, $set: { status: 'read' } }
      );
      io.to(chatRoom).emit('message:status', { messageId, userId: socket.userId, status: 'read' });
    } catch (e) {
      console.warn('Failed to set read status', e?.message || e);
    }
  });

  // ====== TASK UPDATE HANDLERS ======

  // Task update handler
  socket.on('taskUpdate', async (data) => {
    try {
      const { taskId, projectId, updates } = data;

      // Emit to project room
      io.to(`project_${projectId}`).emit('taskUpdated', {
        taskId,
        updates,
        timestamp: new Date()
      });
    } catch (error) {
      console.error("❌ Error handling task update:", error);
    }
  });

  // ====== PRESENCE & TYPING INDICATORS ======

  // Typing indicator
  socket.on('typing', (data) => {
    socket.to(data.room).emit('userTyping', {
      userId: socket.userId,
      isTyping: data.isTyping
    });
    // Persist typing with TTL for cross-instance awareness
    try { PresenceService.setTyping(data.room, socket.userId, !!data.isTyping).catch(() => {}); } catch (_) {}
  });

  // User presence
  socket.on('userOnline', () => {
    if (socket.userId) {
      socket.broadcast.emit('userStatus', {
        userId: socket.userId,
        status: 'online'
      });
      onlineUsers.add(socket.userId);
      PresenceService.addOnline(socket.userId, socket.id).catch(() => {});
    }
  });

  // ====== DISCONNECT HANDLER ======

  // Disconnect handler
  socket.on('disconnect', () => {
    if (socket.userId) {
      socket.broadcast.emit('userStatus', {
        userId: socket.userId,
        status: 'offline'
      });
      onlineUsers.delete(socket.userId);
      PresenceService.removeOnlineBySocket(socket.id).catch(() => {});
      
      // Notify call participants if user was in a call
      if (socket.callId) {
        socket.to(`call_${socket.callId}`).emit('participantDisconnected', {
          callId: socket.callId,
          userId: socket.userId
        });
      }
    }
    console.log('❌ Client disconnected:', socket.id);
  });

  // Error handling
  socket.on('error', (error) => {
    console.error('⚠️ Socket error:', error);
  });
});

// Start server (skip during tests)
const PORT = process.env.PORT || 5000;
if (!IS_TEST) {
  server.listen(PORT, async () => {
    console.log(`🚀 Server running on port ${PORT}`);
    // Initialize all system components with retry
    const skipInitRaw = process.env.SKIP_SYSTEM_INIT ?? process.env.MINIMAL_INIT ?? 'false';
    const skipInit = ['true','1','yes'].includes(String(skipInitRaw).toLowerCase());
    if (skipInit) {
      console.warn('⏭️  SKIP_SYSTEM_INIT=true: Skipping SystemInitializer for fast local startup');
    } else {
      const attempts = parseInt(process.env.SYSTEM_INIT_RETRY_ATTEMPTS || '3');
      const delayMs = parseInt(process.env.SYSTEM_INIT_RETRY_DELAY_MS || '3000');
      let success = false;
      for (let i = 1; i <= attempts && !success; i++) {
        try {
          console.log(`🔧 SystemInitializer attempt ${i}/${attempts}`);
          success = await SystemInitializer.initialize(server);
          if (!success) {
            console.warn(`⚠️ SystemInitializer attempt ${i} failed`);
            if (i < attempts) await new Promise(r=>setTimeout(r, delayMs));
          }
        } catch (e) {
          console.error(`💥 SystemInitializer exception on attempt ${i}:`, e.message || e);
          if (i < attempts) await new Promise(r=>setTimeout(r, delayMs));
        }
      }
      if (success) {
        console.log('✅ System components initialized');
      } else {
        console.error('❌ System components failed after retries');
      }
    }

    // Schedule daily burndown recomputation for active sprints (00:10 local time)
    try {
      const cronEnabled = String(process.env.CRON_ENABLED || 'true').toLowerCase();
      if (!(cronEnabled === 'false' || cronEnabled === '0' || cronEnabled === 'no')) {
        cron.schedule('10 0 * * *', async () => {
          try {
            const Sprint = require('./models/sprint');
            const activeSprints = await Sprint.find({ status: 'active', isArchived: false });
            for (const s of activeSprints) {
              await BurndownService.computeSprintBurndown(s._id);
            }
            console.log(`✅ Daily burndown updated for ${activeSprints.length} sprint(s)`);
          } catch (e) {
            console.warn('⚠️ Daily burndown job failed:', e?.message || e);
          }
        });
        console.log('⏰ Cron: daily burndown job scheduled at 00:10');
      }
    } catch (e) {
      console.warn('⚠️ Failed to schedule burndown cron job:', e?.message || e);
    }
  });
}

// Export for testing
module.exports = { app, server, io };

// Simple online users endpoint (IDs only). For multi-instance, replace with Redis set.
app.get('/api/users/online', async (req, res) => {
  try {
    const users = await PresenceService.getOnlineUsers();
    // Merge with local fallback if Redis unavailable
    const merged = new Set([...(users || []), ...onlineUsers]);
    res.json({ users: Array.from(merged) });
  } catch (e) {
    res.status(500).json({ error: 'Failed to retrieve online users' });
  }
});

// Lightweight alias for file upload at /api/upload
const multer = require('multer');
const path = require('path');
const { uploadFile } = require('./controllers/fileControllers');
const authModule = require('./middleware/authMiddleware');
const auth = typeof authModule === 'function' ? authModule : authModule.authMiddleware;
const storage = multer.diskStorage({
  destination: function (req, file, cb) { cb(null, 'uploads/'); },
  filename: function (req, file, cb) { const unique = Date.now() + '-' + Math.round(Math.random() * 1e9); cb(null, unique + path.extname(file.originalname)); }
});
const upload = multer({ storage });
app.post('/api/upload', auth, upload.single('file'), uploadFile);