/**
 * Socket.IO handler for screen sharing WebRTC signaling
 * This handles the peer-to-peer connection setup for screen sharing
 */

const Call = require('../models/call');

module.exports = (io) => {
  io.on('connection', (socket) => {
    console.log(`Socket connected: ${socket.id}`);

    // Join a call room
    socket.on('joinCall', async ({ callId, userId }) => {
      try {
        // Validate input
        if (!callId || !userId) {
          socket.emit('error', { message: 'Missing callId or userId' });
          return;
        }

        // Verify call exists in database
        const call = await Call.findById(callId);
        if (!call) {
          socket.emit('error', { message: 'Call not found' });
          return;
        }

        // Check if user is a participant
        const isParticipant = call.participants.some(
          p => p.user.toString() === userId.toString()
        );
        
        if (!isParticipant) {
          socket.emit('error', { message: 'User not authorized for this call' });
          return;
        }

        // Join room and store metadata
        socket.join(`call_${callId}`);
        socket.callId = callId;
        socket.userId = userId;
        
        // Join user-specific room for direct messaging
        socket.join(`user_${userId}`);

        console.log(`User ${userId} joined call ${callId}`);

        // Notify other participants
        socket.to(`call_${callId}`).emit('participantJoined', {
          callId,
          userId,
          socketId: socket.id
        });

        // Send list of existing participants to the new user
        const socketsInRoom = await io.in(`call_${callId}`).fetchSockets();
        const existingParticipants = socketsInRoom
          .filter(s => s.id !== socket.id && s.userId)
          .map(s => ({
            userId: s.userId,
            socketId: s.id
          }));

        socket.emit('existingParticipants', {
          callId,
          participants: existingParticipants
        });

      } catch (error) {
        console.error('Error joining call:', error);
        socket.emit('error', { message: 'Failed to join call' });
      }
    });

    // Leave a call room
    socket.on('leaveCall', ({ callId }) => {
      try {
        if (!callId) {
          socket.emit('error', { message: 'Missing callId' });
          return;
        }

        socket.leave(`call_${callId}`);
        
        // Notify others
        socket.to(`call_${callId}`).emit('participantLeft', {
          callId,
          userId: socket.userId,
          socketId: socket.id
        });

        console.log(`User ${socket.userId} left call ${callId}`);
        
        // Clear metadata
        socket.callId = null;
      } catch (error) {
        console.error('Error leaving call:', error);
        socket.emit('error', { message: 'Failed to leave call' });
      }
    });

    /**
     * Screen Share WebRTC Signaling Events
     */

    // Send screen share offer (from sharer to viewers)
    socket.on('screenShareOffer', ({ callId, offer, targetUserId }) => {
      try {
        // Validate input
        if (!callId || !offer) {
          socket.emit('error', { message: 'Missing callId or offer' });
          return;
        }

        // Verify user is in the call
        if (socket.callId !== callId) {
          socket.emit('error', { message: 'Not in this call' });
          return;
        }

        console.log(`Screen share offer for call ${callId} to user ${targetUserId || 'all'}`);
        
        // Send offer to specific user or broadcast to all in call
        if (targetUserId) {
          io.to(`user_${targetUserId}`).emit('screenShareOffer', {
            callId,
            offer,
            from: socket.userId,
            fromSocketId: socket.id
          });
        } else {
          socket.to(`call_${callId}`).emit('screenShareOffer', {
            callId,
            offer,
            from: socket.userId,
            fromSocketId: socket.id
          });
        }
      } catch (error) {
        console.error('Error sending screen share offer:', error);
        socket.emit('error', { message: 'Failed to send screen share offer' });
      }
    });

    // Send screen share answer (from viewer to sharer)
    socket.on('screenShareAnswer', ({ callId, answer, targetUserId }) => {
      try {
        // Validate input
        if (!callId || !answer || !targetUserId) {
          socket.emit('error', { message: 'Missing required parameters' });
          return;
        }

        // Verify user is in the call
        if (socket.callId !== callId) {
          socket.emit('error', { message: 'Not in this call' });
          return;
        }

        console.log(`Screen share answer for call ${callId} to user ${targetUserId}`);
      
        io.to(`user_${targetUserId}`).emit('screenShareAnswer', {
          callId,
          answer,
          from: socket.userId,
          fromSocketId: socket.id
        });
      } catch (error) {
        console.error('Error sending screen share answer:', error);
        socket.emit('error', { message: 'Failed to send screen share answer' });
      }
    });

    // Send ICE candidates for screen sharing
    socket.on('screenShareIceCandidate', ({ callId, candidate, targetUserId }) => {
      try {
        // Validate input
        if (!callId || !candidate) {
          socket.emit('error', { message: 'Missing callId or candidate' });
          return;
        }

        // Verify user is in the call
        if (socket.callId !== callId) {
          socket.emit('error', { message: 'Not in this call' });
          return;
        }

        console.log(`Screen share ICE candidate for call ${callId}`);
        
        if (targetUserId) {
          io.to(`user_${targetUserId}`).emit('screenShareIceCandidate', {
            callId,
            candidate,
            from: socket.userId,
            fromSocketId: socket.id
          });
        } else {
          socket.to(`call_${callId}`).emit('screenShareIceCandidate', {
            callId,
            candidate,
            from: socket.userId,
            fromSocketId: socket.id
          });
        }
      } catch (error) {
        console.error('Error sending screen share ICE candidate:', error);
        socket.emit('error', { message: 'Failed to send ICE candidate' });
      }
    });

    // Notify when screen share starts
    socket.on('screenShareStarted', ({ callId }) => {
      try {
        if (!callId || socket.callId !== callId) {
          socket.emit('error', { message: 'Invalid call' });
          return;
        }

        socket.to(`call_${callId}`).emit('participantStartedScreenShare', {
          callId,
          userId: socket.userId,
          socketId: socket.id
        });
      } catch (error) {
        console.error('Error notifying screen share start:', error);
      }
    });

    // Notify when screen share stops
    socket.on('screenShareStopped', ({ callId }) => {
      try {
        if (!callId || socket.callId !== callId) {
          socket.emit('error', { message: 'Invalid call' });
          return;
        }

        socket.to(`call_${callId}`).emit('participantStoppedScreenShare', {
          callId,
          userId: socket.userId,
          socketId: socket.id
        });
      } catch (error) {
        console.error('Error notifying screen share stop:', error);
      }
    });

    /**
     * Regular Video/Audio WebRTC Signaling Events
     */

    // Send video/audio offer
    socket.on('rtcOffer', ({ callId, offer, targetUserId }) => {
      try {
        // Validate input
        if (!callId || !offer) {
          socket.emit('error', { message: 'Missing callId or offer' });
          return;
        }

        // Verify user is in the call
        if (socket.callId !== callId) {
          socket.emit('error', { message: 'Not in this call' });
          return;
        }

        console.log(`RTC offer for call ${callId} to user ${targetUserId || 'all'}`);
        
        if (targetUserId) {
          io.to(`user_${targetUserId}`).emit('rtcOffer', {
            callId,
            offer,
            from: socket.userId,
            fromSocketId: socket.id
          });
        } else {
          socket.to(`call_${callId}`).emit('rtcOffer', {
            callId,
            offer,
            from: socket.userId,
            fromSocketId: socket.id
          });
        }
      } catch (error) {
        console.error('Error sending RTC offer:', error);
        socket.emit('error', { message: 'Failed to send RTC offer' });
      }
    });

    // Send video/audio answer
    socket.on('rtcAnswer', ({ callId, answer, targetUserId }) => {
      try {
        // Validate input
        if (!callId || !answer || !targetUserId) {
          socket.emit('error', { message: 'Missing required parameters' });
          return;
        }

        // Verify user is in the call
        if (socket.callId !== callId) {
          socket.emit('error', { message: 'Not in this call' });
          return;
        }

        console.log(`RTC answer for call ${callId} to user ${targetUserId}`);
        
        io.to(`user_${targetUserId}`).emit('rtcAnswer', {
          callId,
          answer,
          from: socket.userId,
          fromSocketId: socket.id
        });
      } catch (error) {
        console.error('Error sending RTC answer:', error);
        socket.emit('error', { message: 'Failed to send RTC answer' });
      }
    });

    // Send ICE candidates for video/audio
    socket.on('rtcIceCandidate', ({ callId, candidate, targetUserId }) => {
      try {
        // Validate input
        if (!callId || !candidate) {
          socket.emit('error', { message: 'Missing callId or candidate' });
          return;
        }

        // Verify user is in the call
        if (socket.callId !== callId) {
          socket.emit('error', { message: 'Not in this call' });
          return;
        }

        console.log(`RTC ICE candidate for call ${callId}`);
        
        if (targetUserId) {
          io.to(`user_${targetUserId}`).emit('rtcIceCandidate', {
            callId,
            candidate,
            from: socket.userId,
            fromSocketId: socket.id
          });
        } else {
          socket.to(`call_${callId}`).emit('rtcIceCandidate', {
            callId,
            candidate,
            from: socket.userId,
            fromSocketId: socket.id
          });
        }
      } catch (error) {
        console.error('Error sending RTC ICE candidate:', error);
        socket.emit('error', { message: 'Failed to send ICE candidate' });
      }
    });

    // Toggle video/audio tracks
    socket.on('toggleMedia', ({ callId, mediaType, enabled }) => {
      try {
        // Validate input
        if (!callId || !mediaType || typeof enabled !== 'boolean') {
          socket.emit('error', { message: 'Invalid parameters' });
          return;
        }

        // Verify user is in the call
        if (socket.callId !== callId) {
          socket.emit('error', { message: 'Not in this call' });
          return;
        }

        // Validate mediaType
        if (!['video', 'audio'].includes(mediaType)) {
          socket.emit('error', { message: 'Invalid media type' });
          return;
        }

        console.log(`Toggle ${mediaType} for call ${callId}: ${enabled}`);
        
        socket.to(`call_${callId}`).emit('participantMediaToggled', {
          callId,
          userId: socket.userId,
          socketId: socket.id,
          mediaType,
          enabled
        });
      } catch (error) {
        console.error('Error toggling media:', error);
        socket.emit('error', { message: 'Failed to toggle media' });
      }
    });

    // Notify when user is ready to receive media
    socket.on('readyToReceive', ({ callId }) => {
      try {
        // Validate input
        if (!callId) {
          socket.emit('error', { message: 'Missing callId' });
          return;
        }

        // Verify user is in the call
        if (socket.callId !== callId) {
          socket.emit('error', { message: 'Not in this call' });
          return;
        }

        socket.to(`call_${callId}`).emit('participantReady', {
          callId,
          userId: socket.userId,
          socketId: socket.id
        });
      } catch (error) {
        console.error('Error sending ready signal:', error);
        socket.emit('error', { message: 'Failed to send ready signal' });
      }
    });

    // Handle disconnection
    socket.on('disconnect', () => {
      console.log(`Socket disconnected: ${socket.id}`);
      
      if (socket.callId && socket.userId) {
        socket.to(`call_${socket.callId}`).emit('participantDisconnected', {
          callId: socket.callId,
          userId: socket.userId,
          socketId: socket.id
        });
      }
    });

    // Error handling
    socket.on('error', (error) => {
      console.error('Socket error:', error);
    });
  });

  return io;
};