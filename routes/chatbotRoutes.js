const express = require('express');
// Chatbot routes removed (AI features disabled)
const router = express.Router();

router.get('/health', (_req, res) => {
  return res.status(503).json({ status: 'ai_disabled' });
});

router.post('/message', (_req, res) => {
  return res.status(503).json({ error: 'AI disabled' });
});

module.exports = router;