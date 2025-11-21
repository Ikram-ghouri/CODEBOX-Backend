const express = require('express');
const router = express.Router();
const videoCallController = require('../controllers/videoCallController');
const authMiddleware = require('../middleware/authMiddleware');

// All video call routes require authentication
router.use(authMiddleware.authMiddleware);

// Initiate a new call
router.post('/initiate', videoCallController.initiateCall);

// Accept an incoming call
router.post('/:callId/accept', videoCallController.acceptCall);

// Reject an incoming call
router.post('/:callId/reject', videoCallController.rejectCall);

// End a call
router.post('/:callId/end', videoCallController.endCall);

// Start screen sharing
router.post('/:callId/screen-share/start', videoCallController.startScreenShare);

// Stop screen sharing
router.post('/:callId/screen-share/stop', videoCallController.stopScreenShare);

// Get call information
router.get('/:callId', videoCallController.getCallInfo);

// Get active calls for user
router.get('/active', videoCallController.getActiveCalls);

// Get call history for user
router.get('/history', videoCallController.getCallHistory);

module.exports = router;
