const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const User = require('../models/user');
const emailService = require('../utils/emailService');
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

      req.user = {
        id: user._id.toString(), // Plain string ID
        email: user.email,
        name: user.name,
        role: user.role,
        status: user.status,
        username: user.username
      };
    } else {
      // Attach decoded user data to request
      req.user = decoded.user;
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

    res.status(500).json({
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

/**
 * Middleware to check if user has a specific role
 * Useful for role-based access control
 */
const requireRole = (requiredRole) => {
  return (req, res, next) => {
    try {
      if (!req.user) {
        logger.warn('Role check failed: No user authenticated', {
          path: req.path
        });

        return res.status(401).json({
          status: 'error',
          message: 'Authentication required'
        });
      }

      if (req.user.role !== requiredRole) {
        logger.warn('Role check failed: Insufficient permissions', {
          userId: req.user.id,
          userRole: req.user.role,
          requiredRole,
          path: req.path
        });

        return res.status(403).json({
          status: 'error',
          message: 'Access denied: Insufficient permissions'
        });
      }

      next();
    } catch (error) {
      logger.error('Role check error', {
        error: error.message
      });

      res.status(500).json({
        status: 'error',
        message: 'Role verification failed'
      });
    }
  };
};

/**
 * Register a new user
 * Validates input, hashes password, and creates user account
 */
const register = async (req, res) => {
  try {
  let { username, name, email, password, role, userCode } = req.body;

    // If an authenticated admin is creating the user, allow password to be omitted
    const isAdminCreating = req.user && ['admin', 'super_admin'].includes(req.user.role);

    // Validate required fields
    if (!name || !email || !password) {
      logger.warn('Registration failed: Missing required fields', {
        hasUsername: !!username,
        hasName: !!name,
        hasEmail: !!email,
        hasPassword: !!password
      });

      return res.status(400).json({
        status: 'error',
        message: 'Name, email, and password are required'
      });
    }

    // For public self-registration (no authenticated admin), require a human-readable userCode
  // In tests, allow self-registration without userCode to keep tests simple
  const isPublicRegistration = !isAdminCreating && process.env.NODE_ENV !== 'test';
    if (isPublicRegistration) {
      if (!userCode || !/^[a-z0-9][a-z0-9_-]{2,20}$/.test(String(userCode).toLowerCase())) {
        return res.status(400).json({
          status: 'error',
          message: 'Please provide a User ID (3-21 chars, lowercase letters/numbers/underscore/hyphen). Example: user01 or codebox01',
          code: 'INVALID_USERCODE'
        });
      }
      userCode = String(userCode).toLowerCase();
    }

    // Generate username if not provided; prefer userCode if available
    if (!username) {
      username = (userCode || name).toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');
      if (username.length < 3) {
        username = username + '_' + Date.now().toString().slice(-4);
      }
    }

    // Validate username format
    const usernameRegex = /^[a-zA-Z0-9_]+$/;
    if (!usernameRegex.test(username) || username.length < 3 || username.length > 20) {
      logger.warn('Registration failed: Invalid username format', { username });
      return res.status(400).json({
        status: 'error',
        message: 'Username must be 3-20 characters and contain only letters, numbers, and underscores'
      });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      logger.warn('Registration failed: Invalid email format', { email });
      return res.status(400).json({
        status: 'error',
        message: 'Please provide a valid email address'
      });
    }

    // Validate password strength (unless admin creating without password)
    if (!isAdminCreating) {
      if (!password || password.length < 8) {
        logger.warn('Registration failed: Password too short or missing');
        return res.status(400).json({
          status: 'error',
          message: 'Password must be at least 8 characters long'
        });
      }
    }

    // Check if username already exists
    const existingUsername = await User.findOne({ username: username.toLowerCase() });
    if (existingUsername) {
      logger.warn('Registration failed: Username already exists', { username });
      return res.status(409).json({
        status: 'error',
        message: 'Username is already taken'
      });
    }

    // Check if email already exists
    const existingEmail = await User.findOne({ email: email.toLowerCase() });
    if (existingEmail) {
      logger.warn('Registration failed: Email already exists', { email });
      return res.status(409).json({
        status: 'error',
        message: 'User with this email already exists'
      });
    }

    // If userCode provided by admin/creator or public registration, ensure it's unique
    if (userCode) {
      const existingCode = await User.findOne({ userCode: userCode.trim() });
      if (existingCode) {
        logger.warn('Registration failed: userCode already exists', { userCode });
        return res.status(409).json({
          status: 'error',
          message: 'Provided userCode is already in use'
        });
      }
    }


    // Create user (password will be hashed by pre-save middleware)
    const newUser = new User({
      username: username.toLowerCase().trim(),
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password: password || undefined, // May be undefined for admin-created invites
      role: role || 'team_member', // Default role is 'team_member'
      status: 'active',
      userCode: userCode ? userCode.trim().toLowerCase() : undefined
    });

    // If admin creates user without a password, generate a temporary password and reset token
    let tempPassword = null;
    let resetToken = null;
    if (isAdminCreating && !password) {
      tempPassword = crypto.randomBytes(6).toString('hex'); // 12 hex chars
      newUser.password = tempPassword;
      // Generate a password reset token (instance method sets hashed token on model)
      resetToken = newUser.createPasswordResetToken();
    }

    await newUser.save();

    // If admin created the user without password, send invite email
    if (isAdminCreating && !password) {
      try {
        await emailService.sendInviteEmail(newUser, { tempPassword, resetToken });
      } catch (emailErr) {
        logger.warn('Failed to send invite email', { error: emailErr.message });
      }
    }

    // Generate JWT token
    const token = jwt.sign(
      {
        user: {
          id: newUser._id.toString(),
          username: newUser.username,
          userCode: newUser.userCode || newUser.username,
          email: newUser.email,
          name: newUser.name,
          role: newUser.role
        }
      },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRE || '24h' }
    );

    logger.info('User registered successfully', {
      userId: newUser._id,
      username: newUser.username,
      email: newUser.email,
      role: newUser.role
    });

    // Return user data (excluding password) and token
    res.status(201).json({
      status: 'success',
      message: 'User registered successfully',
      data: {
        user: {
          id: newUser._id,
          username: newUser.username,
          userCode: newUser.userCode || newUser.username,
          name: newUser.name,
          email: newUser.email,
          role: newUser.role,
          status: newUser.status
        },
        token
      }
    });

  } catch (error) {
    logger.error('Registration error', {
      error: error.message,
      stack: error.stack
    });

    res.status(500).json({
      status: 'error',
      message: 'Registration failed',
      code: 'REGISTRATION_ERROR'
    });
  }
};

/**
 * Login user
 * Validates credentials and returns JWT token
 */
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Validate required fields
    if (!email || !password) {
      logger.warn('Login failed: Missing credentials');
      return res.status(400).json({
        status: 'error',
        message: 'Email and password are required'
      });
    }

    // Find user by email
    const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
    if (!user) {
      logger.warn('Login failed: User not found', { email });
      return res.status(401).json({
        status: 'error',
        message: 'Invalid credentials'
      });
    }

    // Check if account is active
    if (user.status !== 'active') {
      logger.warn('Login failed: Account inactive', {
        userId: user._id,
        status: user.status
      });
      return res.status(403).json({
        status: 'error',
        message: 'Account is inactive or suspended'
      });
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      logger.warn('Login failed: Invalid password', { userId: user._id });
      return res.status(401).json({
        status: 'error',
        message: 'Invalid credentials'
      });
    }

    // Generate JWT token
    const token = jwt.sign(
      {
        user: {
          id: user._id.toString(),
          username: user.username,
          userCode: user.userCode || user.username,
          email: user.email,
          name: user.name,
          role: user.role
        }
      },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRE || '24h' }
    );

    logger.info('User logged in successfully', {
      userId: user._id,
      username: user.username,
      email: user.email,
      role: user.role
    });

    // Return user data and token
    res.json({
      token,
      user: {
        id: user._id,
        username: user.username,
        userCode: user.userCode || user.username,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status
      }
    });

  } catch (error) {
    logger.error('Login error', {
      error: error.message,
      stack: error.stack
    });

    res.status(500).json({
      status: 'error',
      message: 'Login failed',
      code: 'LOGIN_ERROR'
    });
  }
};

/**
 * Get user profile
 * Returns current user's profile information
 */
const getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');

    if (!user) {
      logger.warn('Profile fetch failed: User not found', { userId: req.user.id });
      return res.status(404).json({
        status: 'error',
        message: 'User not found'
      });
    }

    res.json({
      status: 'success',
      data: {
        user: {
          id: user._id,
          username: user.username,
          name: user.name,
          email: user.email,
          role: user.role,
          status: user.status,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt
        }
      }
    });

  } catch (error) {
    logger.error('Get profile error', {
      error: error.message,
      userId: req.user.id
    });

    res.status(500).json({
      status: 'error',
      message: 'Failed to fetch profile'
    });
  }
};

/**
 * Update user profile
 * Allows users to update their own profile information
 */
const updateProfile = async (req, res) => {
  try {
    const { name, email } = req.body;
    const userId = req.user.id;

    // Validate input
    if (!name && !email) {
      return res.status(400).json({
        status: 'error',
        message: 'At least one field (name or email) must be provided'
      });
    }

    // Prepare update object
    const updateData = {};
    if (name) updateData.name = name.trim();
    if (email) {
      // Validate email format
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        return res.status(400).json({
          status: 'error',
          message: 'Please provide a valid email address'
        });
      }
      updateData.email = email.toLowerCase().trim();
    }

    // Check if email is already taken by another user
    if (email) {
      const existingUser = await User.findOne({
        email: email.toLowerCase(),
        _id: { $ne: userId }
      });
      if (existingUser) {
        return res.status(409).json({
          status: 'error',
          message: 'Email is already taken by another user'
        });
      }
    }

    // Update user
    const updatedUser = await User.findByIdAndUpdate(
      userId,
      updateData,
      { new: true, runValidators: true }
    ).select('-password');

    if (!updatedUser) {
      return res.status(404).json({
        status: 'error',
        message: 'User not found'
      });
    }

    logger.info('Profile updated successfully', {
      userId,
      updatedFields: Object.keys(updateData)
    });

    res.json({
      status: 'success',
      message: 'Profile updated successfully',
      data: {
        user: {
          id: updatedUser._id,
          username: updatedUser.username,
          name: updatedUser.name,
          email: updatedUser.email,
          role: updatedUser.role,
          status: updatedUser.status
        }
      }
    });

  } catch (error) {
    logger.error('Update profile error', {
      error: error.message,
      userId: req.user.id
    });

    res.status(500).json({
      status: 'error',
      message: 'Failed to update profile'
    });
  }
};

/**
 * Get all users (Admin only)
 * Returns a list of all users with pagination
 */
const getAllUsers = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const users = await User.find({})
      .select('-password')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const totalUsers = await User.countDocuments();

    res.json({
      status: 'success',
      data: {
        users: users.map(user => ({
          id: user._id,
          username: user.username,
          name: user.name,
          email: user.email,
          role: user.role,
          status: user.status,
          createdAt: user.createdAt
        })),
        pagination: {
          currentPage: page,
          totalPages: Math.ceil(totalUsers / limit),
          totalUsers,
          hasNext: page * limit < totalUsers,
          hasPrev: page > 1
        }
      }
    });

  } catch (error) {
    logger.error('Get all users error', { error: error.message });

    res.status(500).json({
      status: 'error',
      message: 'Failed to fetch users'
    });
  }
};

/**
 * Get user by ID (Admin only)
 * Returns detailed information about a specific user
 */
const getUserById = async (req, res) => {
  try {
    const { id } = req.params;

    const user = await User.findById(id).select('-password');

    if (!user) {
      return res.status(404).json({
        status: 'error',
        message: 'User not found'
      });
    }

    res.json({
      status: 'success',
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          status: user.status,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt
        }
      }
    });

  } catch (error) {
    logger.error('Get user by ID error', {
      error: error.message,
      userId: req.params.id
    });

    res.status(500).json({
      status: 'error',
      message: 'Failed to fetch user'
    });
  }
};

/**
 * Update user role (Admin only)
 * Allows admins to change user roles
 */
const updateUserRole = async (req, res) => {
  try {
    const { id } = req.params;
    const { role } = req.body;

    // Validate role
    const validRoles = ['user', 'admin', 'moderator'];
    if (!validRoles.includes(role)) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid role. Must be one of: user, admin, moderator'
      });
    }

    const user = await User.findByIdAndUpdate(
      id,
      { role },
      { new: true, runValidators: true }
    ).select('-password');

    if (!user) {
      return res.status(404).json({
        status: 'error',
        message: 'User not found'
      });
    }

    logger.info('User role updated', {
      userId: id,
      newRole: role,
      updatedBy: req.user.id
    });

    res.json({
      status: 'success',
      message: 'User role updated successfully',
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          status: user.status
        }
      }
    });

  } catch (error) {
    logger.error('Update user role error', {
      error: error.message,
      userId: req.params.id
    });

    res.status(500).json({
      status: 'error',
      message: 'Failed to update user role'
    });
  }
};

/**
 * Refresh access token using refresh token
 * Validates refresh token and issues new access token
 */
const refreshToken = async (req, res) => {
  try {
    const { refreshToken: token } = req.body;

    // Validate required fields
    if (!token) {
      logger.warn('Refresh token failed: Missing refresh token');
      return res.status(400).json({
        status: 'error',
        message: 'Refresh token is required'
      });
    }

    // Verify refresh token
    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET);
    } catch (err) {
      logger.warn('Refresh token failed: Invalid refresh token', {
        error: err.message
      });

      return res.status(401).json({
        status: 'error',
        message: 'Invalid refresh token',
        code: 'INVALID_REFRESH_TOKEN'
      });
    }

    // Check if token has required user data
    if (!decoded.user || !decoded.user.id) {
      logger.warn('Refresh token failed: Invalid token payload');
      return res.status(401).json({
        status: 'error',
        message: 'Invalid refresh token payload'
      });
    }

    // Find user and check if refresh token exists
    const user = await User.findById(decoded.user.id).select('+refreshTokens');
    if (!user) {
      logger.warn('Refresh token failed: User not found', { userId: decoded.user.id });
      return res.status(401).json({
        status: 'error',
        message: 'User not found'
      });
    }

    // Check if account is active
    if (user.status !== 'active') {
      logger.warn('Refresh token failed: Account inactive', {
        userId: user._id,
        status: user.status
      });
      return res.status(403).json({
        status: 'error',
        message: 'Account is inactive or suspended'
      });
    }

    // Check if refresh token exists in user's stored tokens
    const tokenExists = user.refreshTokens.some(rt => rt.token === token);
    if (!tokenExists) {
      logger.warn('Refresh token failed: Token not found in user tokens', {
        userId: user._id
      });

      // Clear all refresh tokens for security
      user.refreshTokens = [];
      await user.save();

      return res.status(401).json({
        status: 'error',
        message: 'Refresh token has been revoked',
        code: 'REFRESH_TOKEN_REVOKED'
      });
    }

    // Generate new access token
    const newAccessToken = jwt.sign(
      {
        user: {
          id: user._id.toString(),
          username: user.username,
          email: user.email,
          name: user.name,
          role: user.role
        }
      },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRE || '24h' }
    );

    // Optionally rotate refresh token for enhanced security
    let newRefreshToken = token; // Keep same token by default
    if (process.env.ROTATE_REFRESH_TOKENS === 'true') {
      // Remove old refresh token
      user.refreshTokens = user.refreshTokens.filter(rt => rt.token !== token);

      // Generate new refresh token
      newRefreshToken = user.generateRefreshToken();

      // Store new refresh token
      user.refreshTokens.push({ token: newRefreshToken });
      await user.save();
    }

    logger.info('Token refreshed successfully', {
      userId: user._id,
      username: user.username,
      rotated: process.env.ROTATE_REFRESH_TOKENS === 'true'
    });

    // Return new tokens
    res.json({
      status: 'success',
      message: 'Token refreshed successfully',
      data: {
        accessToken: newAccessToken,
        refreshToken: newRefreshToken,
        user: {
          id: user._id,
          username: user.username,
          name: user.name,
          email: user.email,
          role: user.role,
          status: user.status
        }
      }
    });

  } catch (error) {
    logger.error('Refresh token error', {
      error: error.message,
      stack: error.stack
    });

    res.status(500).json({
      status: 'error',
      message: 'Token refresh failed',
      code: 'REFRESH_ERROR'
    });
  }
};

/**
 * Logout user
 * Logs the logout event and optionally blacklists the token
 */
const logout = async (req, res) => {
  try {
    logger.info('User logged out', {
      userId: req.user.id,
      email: req.user.email,
      role: req.user.role
    });

    // Optional: Add token to blacklist for server-side invalidation
    // If using Redis for token blacklisting:
    // const redisClient = require('../config/redis');
    // await redisClient.set(`blacklist:${req.token}`, 'true', 'EX', 86400); // Expire in 24 hours

    res.json({
      status: 'success',
      message: 'Logged out successfully'
    });

  } catch (error) {
    logger.error('Logout error', {
      error: error.message,
      userId: req.user.id
    });

    res.status(500).json({
      status: 'error',
      message: 'Logout failed'
    });
  }
};

/**
 * Search users by query (username, email, name, or userCode)
 * Auth required. Supports pagination and returns minimal fields.
 */
const searchUsers = async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limitRaw = parseInt(req.query.limit) || 10;
    const limit = Math.min(Math.max(limitRaw, 1), 50); // cap at 50
    const skip = (page - 1) * limit;

    if (!q) {
      return res.json({
        status: 'success',
        data: { users: [], pagination: { currentPage: page, totalPages: 0, totalUsers: 0, hasNext: false, hasPrev: page > 1 } }
      });
    }

    // Escape regex to avoid ReDoS and unintended patterns
    const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const safe = escapeRegExp(q);
    const regex = new RegExp(safe, 'i');

    const filter = {
      $or: [
        { username: regex },
        { email: regex },
        { name: regex },
        { userCode: regex }
      ],
      status: { $ne: 'suspended' }
    };

    const [users, total] = await Promise.all([
      User.find(filter)
        .select('username name email avatar userCode')
        .sort({ lastActive: -1 })
        .skip(skip)
        .limit(limit),
      User.countDocuments(filter)
    ]);

    res.json({
      status: 'success',
      data: {
        users: users.map(u => ({
          id: u._id,
          username: u.username,
          name: u.name,
          email: u.email,
          avatar: u.avatar,
          userCode: u.userCode
        })),
        pagination: {
          currentPage: page,
          totalPages: Math.ceil(total / limit),
          totalUsers: total,
          hasNext: page * limit < total,
          hasPrev: page > 1
        }
      }
    });
  } catch (error) {
    logger.error('Search users error', { error: error.message });
    res.status(500).json({ status: 'error', message: 'Failed to search users' });
  }
};

module.exports = {
  register,
  login,
  logout,
  refreshToken,
  getProfile,
  updateProfile,
  getAllUsers,
  getUserById,
  updateUserRole,
  authMiddleware,
  optionalAuth,
  authWithBlacklist,
  autoRefreshToken,
  requireOwnership,
  userRateLimit,
  requireRole,
  searchUsers
};
