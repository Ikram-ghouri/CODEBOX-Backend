const express = require('express');
const landingChatbotController = require('../controllers/landingChatbotController');

const router = express.Router();

// Landing chatbot routes
router.post('/message', landingChatbotController.handleMessage);
router.post('/reset', landingChatbotController.resetConversation);
router.get('/status', landingChatbotController.getStatus);

module.exports = router;
