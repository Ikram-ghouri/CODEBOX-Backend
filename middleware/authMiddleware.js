const jwt = require('jsonwebtoken');
const User = require('../models/user');
const logger = console;

/**
 * Authentication middleware to verify JWT tokens
 * Extracts and verifies the token, then attaches user info to req.user
 */
const authMiddleware = async (req, res, next) => {
  try {
    // Get token from Authorization header
    const authHeader = req.header('Authorization');

    if (!authHeader) {
      logger.warn('Authentication failed: No authorization header', {
        ip: req.ip,
        path: req.path,
        method: req.method
      });

      return res.status(401).json({
        status: 'error',
        message: 'No token provided, authorization denied'
      });
    }

    // Extract token (supports both "Bearer token" and just "token")
    const token = authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : authHeader.trim();

    if (!token) {
      logger.warn('Authentication failed: Empty token', {
        ip: req.ip,
        path: req.path
      });

      return res.status(401).json({
        status: 'error',
        message: 'Invalid token format'
      });
    }

    // Verify JWT_SECRET is configured
    if (!process.env.JWT_SECRET) {
      logger.error('JWT_SECRET is not configured');
      return res.status(500).json({
        status: 'error',
        message: 'Server configuration error'
      });
    }

    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Check if token has required user data
    if (!decoded.user || !decoded.user.id) {
      logger.warn('Authentication failed: Invalid token payload', {
        ip: req.ip,
        path: req.path
      });

      return res.status(401).json({
        status: 'error',
        message: 'Invalid token payload'
      });
    }

    // Optional: Verify user still exists in database
    // This helps if users are deleted but tokens are still valid
    if (process.env.VERIFY_USER_EXISTS === 'true') {
      const user = await User.findById(decoded.user.id).select('-password');

      if (!user) {
        logger.warn('Authentication failed: User not found', {
          userId: decoded.user.id,
          ip: req.ip
        });

        return res.status(401).json({
          status: 'error',
          message: 'User not found'
        });
      }

      // Check if user account is active
      if (user.status === 'inactive' || user.status === 'suspended') {
        logger.warn('Authentication failed: User account inactive', {
          userId: user._id,
          status: user.status
        });

        return res.status(403).json({
          status: 'error',
          message: 'Account is inactive or suspended'
        });
      }

      // Normalize user identity: always expose id and _id as strings
      req.user = {
        id: user._id.toString(), // canonical string id
        _id: user._id.toString(),
        email: user.email,
        name: user.name,
        role: user.role,
        status: user.status
      };
    } else {
      // Attach decoded user data to request, normalizing id to string
      const u = decoded.user || {};
      const normalizedId = u.id && typeof u.id === 'object' && u.id.toString ? u.id.toString() : (u.id != null ? String(u.id) : undefined);
      req.user = { ...u, id: normalizedId, _id: normalizedId };
    }

    // Store token for potential refresh/revocation checks
    req.token = token;

    logger.debug('Authentication successful', {
      userId: req.user.id,
      role: req.user.role,
      path: req.path
    });

    next();
  } catch (err) {
    // Handle specific JWT errors
    if (err.name === 'TokenExpiredError') {
      logger.warn('Authentication failed: Token expired', {
        expiredAt: err.expiredAt,
        ip: req.ip,
        path: req.path
      });

      return res.status(401).json({
        status: 'error',
        message: 'Token has expired, please login again',
        code: 'TOKEN_EXPIRED'
      });
    }

    if (err.name === 'JsonWebTokenError') {
      logger.warn('Authentication failed: Invalid token', {
        error: err.message,
        ip: req.ip,
        path: req.path
      });

      return res.status(401).json({
        status: 'error',
        message: 'Invalid token',
        code: 'INVALID_TOKEN'
      });
    }

    if (err.name === 'NotBeforeError') {
      logger.warn('Authentication failed: Token not yet valid', {
        date: err.date,
        ip: req.ip
      });

      return res.status(401).json({
        status: 'error',
        message: 'Token not yet valid',
        code: 'TOKEN_NOT_ACTIVE'
      });
    }

    // Generic error
    logger.error('Authentication error', {
      error: err.message,
      stack: err.stack,
      ip: req.ip,
      path: req.path
    });

    return res.status(500).json({
      status: 'error',
      message: 'Authentication failed',
      code: 'AUTH_ERROR'
    });
  }
};

/**
 * Optional authentication middleware
 * Attaches user if token is valid, but doesn't require it
 * Useful for endpoints that work differently for authenticated vs anonymous users
 */
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.header('Authorization');

    if (!authHeader) {
      return next(); // No token, continue without user
    }

    const token = authHeader.startsWith('Bearer ') 
      ? authHeader.slice(7).trim() 
      : authHeader.trim();

    if (!token) {
      return next(); // Empty token, continue without user
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (decoded.user && decoded.user.id) {
      req.user = decoded.user;
      req.token = token;
      
      logger.debug('Optional auth: User authenticated', {
        userId: req.user.id
      });
    }

    next();
  } catch (err) {
    // Don't fail request, just log and continue without user
    logger.debug('Optional auth: Token invalid, continuing without user', {
      error: err.message
    });
    next();
  }
};

/**
 * Middleware to verify token and check if it's not blacklisted
 * Requires a token blacklist implementation (Redis recommended)
 */
const authWithBlacklist = async (req, res, next) => {
  try {
    // First run standard auth
    await new Promise((resolve, reject) => {
      authMiddleware(req, res, (err) => {
        if (err) reject(err);
        else resolve();
      });
    });

    // Check if token is blacklisted (implement your blacklist logic)
    // Example with Redis:
    // const isBlacklisted = await redisClient.get(`blacklist:${req.token}`);
    // if (isBlacklisted) {
    //   return res.status(401).json({
    //     status: 'error',
    //     message: 'Token has been revoked'
    //   });
    // }

    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Middleware to refresh token if it's about to expire
 * Automatically issues a new token if current one expires within threshold
 */
const autoRefreshToken = (thresholdMinutes = 15) => {
  return (req, res, next) => {
    try {
      if (!req.token) {
        return next();
      }

      const decoded = jwt.decode(req.token);
      
      if (!decoded || !decoded.exp) {
        return next();
      }

      const now = Math.floor(Date.now() / 1000);
      const timeUntilExpiry = decoded.exp - now;
      const thresholdSeconds = thresholdMinutes * 60;

      // If token expires within threshold, issue new token
      if (timeUntilExpiry < thresholdSeconds && timeUntilExpiry > 0) {
        const newToken = jwt.sign(
          { user: req.user },
          process.env.JWT_SECRET,
          { expiresIn: process.env.JWT_EXPIRE || '24h' }
        );

        // Send new token in response header
        res.setHeader('X-New-Token', newToken);
        
        logger.info('Token auto-refreshed', {
          userId: req.user.id,
          timeUntilExpiry
        });
      }

      next();
    } catch (error) {
      logger.error('Auto-refresh token error', {
        error: error.message
      });
      next(); // Don't fail request on refresh error
    }
  };
};

/**
 * Middleware to check if user owns the resource
 * Useful for user-specific endpoints like /profile, /settings
 */
const requireOwnership = (userIdParam = 'id') => {
  return (req, res, next) => {
    try {
      const resourceUserId = req.params[userIdParam];
      const currentUserId = req.user.id;

      // Admin can access any resource
      if (req.user.role === 'admin') {
        return next();
      }

      if (resourceUserId !== currentUserId.toString()) {
        logger.warn('Ownership check failed', {
          currentUserId,
          resourceUserId,
          path: req.path
        });

        return res.status(403).json({
          status: 'error',
          message: 'Access denied: You can only access your own resources'
        });
      }

      next();
    } catch (error) {
      logger.error('Ownership check error', {
        error: error.message
      });
      
      res.status(500).json({
        status: 'error',
        message: 'Ownership verification failed'
      });
    }
  };
};

/**
 * Rate limiting per user (requires user to be authenticated)
 * More granular than IP-based rate limiting
 */
const userRateLimit = (maxRequests = 100, windowMs = 15 * 60 * 1000) => {
  const userRequests = new Map();

  return (req, res, next) => {
    if (!req.user || !req.user.id) {
      return next();
    }

    const userId = req.user.id;
    const now = Date.now();
    
    if (!userRequests.has(userId)) {
      userRequests.set(userId, []);
    }

    const requests = userRequests.get(userId);
    
    // Remove old requests outside the window
    const validRequests = requests.filter(time => now - time < windowMs);
    
    if (validRequests.length >= maxRequests) {
      logger.warn('User rate limit exceeded', {
        userId,
        requests: validRequests.length,
        maxRequests
      });

      return res.status(429).json({
        status: 'error',
        message: 'Too many requests, please try again later',
        retryAfter: Math.ceil(windowMs / 1000)
      });
    }

    validRequests.push(now);
    userRequests.set(userId, validRequests);

    // Cleanup old entries periodically
    if (Math.random() < 0.01) { // 1% chance
      for (const [uid, times] of userRequests.entries()) {
        const valid = times.filter(time => now - time < windowMs);
        if (valid.length === 0) {
          userRequests.delete(uid);
        } else {
          userRequests.set(uid, valid);
        }
      }
    }

    next();
  };
};

// Export the main middleware function directly for convenience, and
// also attach the other utilities as properties so both import styles work.
module.exports = authMiddleware;
// Backwards-compatible named export used across routes (e.g. authMiddleware.authMiddleware)
module.exports.authMiddleware = authMiddleware;
module.exports.optionalAuth = optionalAuth;
module.exports.authWithBlacklist = authWithBlacklist;
module.exports.autoRefreshToken = autoRefreshToken;
module.exports.requireOwnership = requireOwnership;
module.exports.userRateLimit = userRateLimit;
