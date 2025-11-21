const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const User = require('../models/user');
const AuditLog = require('../models/AuditLog');

/**
 * Enterprise-grade Authentication & Authorization Middleware
 * Implements JWT tokens, role-based access control, rate limiting, and audit logging
 */

// JWT Secret Configuration
const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(64).toString('hex');
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || crypto.randomBytes(64).toString('hex');
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '15m';
const JWT_REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || '7d';

// Security Headers Middleware
const securityHeaders = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'", "wss:", "ws:"],
    },
  },
  crossOriginEmbedderPolicy: false,
});

// Rate Limiting Configuration
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // limit each IP to 5 requests per windowMs for auth endpoints
  message: {
    error: 'Too many authentication attempts from this IP, please try again later.',
    retryAfter: '15 minutes'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000, // limit each IP to 1000 requests per windowMs
  message: {
    error: 'Too many requests from this IP, please try again later.',
    retryAfter: '15 minutes'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 200, // limit each IP to 200 API requests per windowMs
  message: {
    error: 'API rate limit exceeded, please try again later.',
    retryAfter: '15 minutes'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Role-based permissions mapping
const PERMISSIONS = {
  'super-admin': ['*'], // Full system access
  'admin': [
    'users:read', 'users:write', 'users:delete',
    'projects:read', 'projects:write', 'projects:delete',
    'sprints:read', 'sprints:write', 'sprints:delete',
    'tasks:read', 'tasks:write', 'tasks:delete',
    'reports:read', 'reports:write',
    'settings:read', 'settings:write',
    'audit:read'
  ],
  'product-owner': [
    'projects:read', 'projects:write',
    'sprints:read', 'sprints:write',
    'tasks:read', 'tasks:write',
    'backlog:read', 'backlog:write',
    'reports:read'
  ],
  'scrum-master': [
    'projects:read',
    'sprints:read', 'sprints:write',
    'tasks:read', 'tasks:write', 'tasks:assign',
    'meetings:read', 'meetings:write',
    'reports:read', 'reports:write',
    'retrospectives:read', 'retrospectives:write'
  ],
  'developer': [
    'projects:read',
    'sprints:read',
    'tasks:read', 'tasks:update-own',
    'comments:read', 'comments:write',
    'timelog:read', 'timelog:write-own'
  ],
  'stakeholder': [
    'projects:read',
    'sprints:read',
    'tasks:read',
    'reports:read'
  ]
};

// User roles hierarchy
const ROLE_HIERARCHY = {
  'super-admin': 100,
  'admin': 80,
  'product-owner': 60,
  'scrum-master': 50,
  'developer': 30,
  'stakeholder': 10
};

/**
 * Generate JWT Access Token
 */
const generateAccessToken = (user) => {
  return jwt.sign(
    { 
      userId: user._id,
      email: user.email,
      role: user.role,
      permissions: PERMISSIONS[user.role] || []
    },
    JWT_SECRET,
    { 
      expiresIn: JWT_EXPIRES_IN,
      issuer: 'scrum-system',
      audience: 'scrum-users'
    }
  );
};

/**
 * Generate JWT Refresh Token
 */
const generateRefreshToken = (user) => {
  return jwt.sign(
    { 
      userId: user._id,
      tokenType: 'refresh'
    },
    JWT_REFRESH_SECRET,
    { 
      expiresIn: JWT_REFRESH_EXPIRES_IN,
      issuer: 'scrum-system',
      audience: 'scrum-users'
    }
  );
};

/**
 * Verify JWT Token
 */
const verifyToken = (token, secret = JWT_SECRET) => {
  return jwt.verify(token, secret, {
    issuer: 'scrum-system',
    audience: 'scrum-users'
  });
};

/**
 * Hash Password with bcrypt
 */
const hashPassword = async (password) => {
  const saltRounds = 12;
  return await bcrypt.hash(password, saltRounds);
};

/**
 * Compare Password with hash
 */
const comparePassword = async (password, hash) => {
  return await bcrypt.compare(password, hash);
};

/**
 * Audit Log Function
 */
const logAuditEvent = async (req, action, resource, details = {}) => {
  try {
    const auditEntry = new AuditLog({
      userId: req.user?.userId,
      userEmail: req.user?.email,
      action,
      resource,
      details,
      ipAddress: req.ip || req.connection.remoteAddress,
      userAgent: req.get('User-Agent'),
      timestamp: new Date()
    });
    await auditEntry.save();
  } catch (error) {
    console.error('Audit logging failed:', error);
  }
};

/**
 * Authentication Middleware
 */
const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      await logAuditEvent(req, 'AUTH_FAILED', 'authentication', { 
        reason: 'Missing or invalid authorization header' 
      });
      return res.status(401).json({
        error: 'Access denied. No token provided.',
        code: 'NO_TOKEN'
      });
    }

    const token = authHeader.substring(7); // Remove 'Bearer ' prefix
    
    try {
      const decoded = verifyToken(token);
      
      // Verify user still exists and is active
      const user = await User.findById(decoded.userId).select('-passwordHash');
      if (!user || !user.isActive) {
        await logAuditEvent(req, 'AUTH_FAILED', 'authentication', { 
          userId: decoded.userId,
          reason: 'User not found or inactive' 
        });
        return res.status(401).json({
          error: 'Access denied. Invalid token.',
          code: 'INVALID_TOKEN'
        });
      }

      // Attach user info to request
      req.user = {
        userId: user._id,
        email: user.email,
        role: user.role,
        permissions: PERMISSIONS[user.role] || [],
        fullName: user.fullName,
        lastLogin: user.lastLogin
      };

      // Update last activity
      user.lastActivity = new Date();
      await user.save();

      next();
    } catch (jwtError) {
      await logAuditEvent(req, 'AUTH_FAILED', 'authentication', { 
        reason: 'Invalid JWT token',
        error: jwtError.message 
      });
      return res.status(401).json({
        error: 'Access denied. Invalid token.',
        code: 'INVALID_TOKEN',
        details: process.env.NODE_ENV === 'development' ? jwtError.message : undefined
      });
    }
  } catch (error) {
    console.error('Authentication middleware error:', error);
    return res.status(500).json({
      error: 'Internal server error during authentication.',
      code: 'AUTH_ERROR'
    });
  }
};

/**
 * Authorization Middleware Factory
 */
const authorize = (requiredPermission) => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        await logAuditEvent(req, 'AUTHZ_FAILED', 'authorization', { 
          requiredPermission,
          reason: 'User not authenticated' 
        });
        return res.status(401).json({
          error: 'Authentication required.',
          code: 'AUTH_REQUIRED'
        });
      }

      const userPermissions = req.user.permissions || [];
      
      // Super admin has all permissions
      if (userPermissions.includes('*')) {
        return next();
      }

      // Check specific permission
      if (!userPermissions.includes(requiredPermission)) {
        await logAuditEvent(req, 'AUTHZ_FAILED', 'authorization', { 
          userId: req.user.userId,
          userRole: req.user.role,
          requiredPermission,
          userPermissions,
          reason: 'Insufficient permissions' 
        });
        return res.status(403).json({
          error: `Access denied. Required permission: ${requiredPermission}`,
          code: 'INSUFFICIENT_PERMISSIONS',
          required: requiredPermission
        });
      }

      next();
    } catch (error) {
      console.error('Authorization middleware error:', error);
      return res.status(500).json({
        error: 'Internal server error during authorization.',
        code: 'AUTHZ_ERROR'
      });
    }
  };
};

/**
 * Role-based Authorization Middleware Factory
 */
const requireRole = (requiredRoles) => {
  const roles = Array.isArray(requiredRoles) ? requiredRoles : [requiredRoles];
  
  return async (req, res, next) => {
    try {
      if (!req.user) {
        await logAuditEvent(req, 'AUTHZ_FAILED', 'role-check', { 
          requiredRoles,
          reason: 'User not authenticated' 
        });
        return res.status(401).json({
          error: 'Authentication required.',
          code: 'AUTH_REQUIRED'
        });
      }

      if (!roles.includes(req.user.role)) {
        await logAuditEvent(req, 'AUTHZ_FAILED', 'role-check', { 
          userId: req.user.userId,
          userRole: req.user.role,
          requiredRoles,
          reason: 'Insufficient role level' 
        });
        return res.status(403).json({
          error: `Access denied. Required role(s): ${roles.join(', ')}`,
          code: 'INSUFFICIENT_ROLE',
          required: roles,
          current: req.user.role
        });
      }

      next();
    } catch (error) {
      console.error('Role authorization middleware error:', error);
      return res.status(500).json({
        error: 'Internal server error during role authorization.',
        code: 'ROLE_AUTHZ_ERROR'
      });
    }
  };
};

/**
 * Resource Ownership Check Middleware
 */
const requireOwnership = (resourceIdParam = 'id', resourceModel) => {
  return async (req, res, next) => {
    try {
      const resourceId = req.params[resourceIdParam];
      const userId = req.user.userId;

      // Admins and super-admins can access any resource
      const userRole = req.user.role;
      if (['super-admin', 'admin'].includes(userRole)) {
        return next();
      }

      if (resourceModel) {
        // Check database for ownership
        const resource = await resourceModel.findById(resourceId);
        if (!resource) {
          return res.status(404).json({
            error: 'Resource not found.',
            code: 'RESOURCE_NOT_FOUND'
          });
        }

        // Check various ownership patterns
        const isOwner = resource.userId?.toString() === userId.toString() ||
                       resource.assignee?.toString() === userId.toString() ||
                       resource.createdBy?.toString() === userId.toString() ||
                       resource.owner?.toString() === userId.toString();

        if (!isOwner) {
          await logAuditEvent(req, 'AUTHZ_FAILED', 'ownership-check', { 
            userId,
            resourceId,
            resourceType: resourceModel.modelName,
            reason: 'Not resource owner' 
          });
          return res.status(403).json({
            error: 'Access denied. You can only access your own resources.',
            code: 'NOT_OWNER'
          });
        }
      } else {
        // Simple ID-based ownership check
        if (resourceId !== userId.toString()) {
          await logAuditEvent(req, 'AUTHZ_FAILED', 'ownership-check', { 
            userId,
            resourceId,
            reason: 'Resource ID does not match user ID' 
          });
          return res.status(403).json({
            error: 'Access denied. You can only access your own resources.',
            code: 'NOT_OWNER'
          });
        }
      }

      next();
    } catch (error) {
      console.error('Ownership check middleware error:', error);
      return res.status(500).json({
        error: 'Internal server error during ownership check.',
        code: 'OWNERSHIP_ERROR'
      });
    }
  };
};

/**
 * Session Management
 */
const invalidateAllUserSessions = async (userId) => {
  try {
    // In a production system, you would maintain a session blacklist
    // or use Redis to track active sessions
    await logAuditEvent(null, 'SESSION_INVALIDATED', 'user-sessions', { 
      userId,
      reason: 'All sessions invalidated' 
    });
  } catch (error) {
    console.error('Session invalidation error:', error);
  }
};

/**
 * Password Security Validation
 */
const validatePasswordStrength = (password) => {
  const minLength = 8;
  const hasUpperCase = /[A-Z]/.test(password);
  const hasLowerCase = /[a-z]/.test(password);
  const hasNumbers = /\d/.test(password);
  const hasSpecialChar = /[!@#$%^&*(),.?":{}|<>]/.test(password);
  
  const errors = [];
  
  if (password.length < minLength) {
    errors.push(`Password must be at least ${minLength} characters long`);
  }
  if (!hasUpperCase) {
    errors.push('Password must contain at least one uppercase letter');
  }
  if (!hasLowerCase) {
    errors.push('Password must contain at least one lowercase letter');
  }
  if (!hasNumbers) {
    errors.push('Password must contain at least one number');
  }
  if (!hasSpecialChar) {
    errors.push('Password must contain at least one special character');
  }
  
  return {
    isValid: errors.length === 0,
    errors,
    score: [hasUpperCase, hasLowerCase, hasNumbers, hasSpecialChar, password.length >= minLength]
      .filter(Boolean).length
  };
};

module.exports = {
  securityHeaders,
  authLimiter,
  generalLimiter,
  apiLimiter,
  authenticate,
  authorize,
  requireRole,
  requireOwnership,
  generateAccessToken,
  generateRefreshToken,
  verifyToken,
  hashPassword,
  comparePassword,
  validatePasswordStrength,
  invalidateAllUserSessions,
  logAuditEvent,
  PERMISSIONS,
  ROLE_HIERARCHY
};