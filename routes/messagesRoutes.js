const express = require('express');
const chatControllers = require('../controllers/chatControllers');
const authMiddleware = require('../middleware/authMiddleware');
const { chatLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

// Log all incoming requests to this router
router.use((req, res, next) => {
  console.log('[CHAT ROUTER] Incoming request:', {
    method: req.method,
    path: req.path,
    originalUrl: req.originalUrl,
    chatRoomId: req.params.chatRoomId,
    userId: req.user?.id || req.user?._id
  });
  next();
});

router.use(authMiddleware.authMiddleware);
router.use(chatLimiter);

// Chat room management
router.post('/rooms', chatControllers.createChatRoom);
router.get('/rooms', chatControllers.getChatRooms);

// Message handling
router.post('/messages', chatControllers.sendMessage);
router.get('/messages/:chatRoomId', chatControllers.getMessages);
router.get('/history/:chatRoomId', chatControllers.getMessageHistory);

// AI endpoints removed (AI features disabled)

// Error handler for this router
router.use((err, req, res, next) => {
  console.error('[CHAT ROUTER ERROR]:', {
    error: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method
  });
  res.status(500).json({ error: 'Chat route error: ' + err.message });
});

module.exports = router;
