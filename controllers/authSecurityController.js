const User = require('../models/user');
const AuditLog = require('../models/AuditLog');
const { 
  generateAccessToken, 
  generateRefreshToken, 
  verifyToken,
  hashPassword,
  comparePassword,
  validatePasswordStrength,
  logAuditEvent 
} = require('../middleware/authSecurity');
const crypto = require('crypto');
const speakeasy = require('speakeasy');
const QRCode = require('qrcode');
const rateLimit = require('express-rate-limit');

/**
 * Enhanced Authentication Controller with Enterprise Security Features
 */

// Rate limiting for sensitive operations
const strictAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 3, // limit each IP to 3 requests per windowMs for sensitive auth operations
  message: {
    error: 'Too many sensitive authentication attempts from this IP, please try again later.',
    retryAfter: '15 minutes'
  }
});

/**
 * Register new user with security validation
 */
const register = async (req, res) => {
  try {
    const { email, password, fullName, role = 'developer' } = req.body;

    // Validate required fields
    if (!email || !password || !fullName) {
      await logAuditEvent(req, 'AUTH_FAILED', 'registration', {
        email,
        reason: 'Missing required fields'
      });
      return res.status(400).json({
        error: 'Email, password, and full name are required',
        code: 'MISSING_FIELDS'
      });
    }

    // Validate password strength
    const passwordValidation = validatePasswordStrength(password);
    if (!passwordValidation.isValid) {
      await logAuditEvent(req, 'AUTH_FAILED', 'registration', {
        email,
        reason: 'Weak password',
        errors: passwordValidation.errors
      });
      return res.status(400).json({
        error: 'Password does not meet security requirements',
        code: 'WEAK_PASSWORD',
        details: passwordValidation.errors
      });
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      await logAuditEvent(req, 'AUTH_FAILED', 'registration', {
        email,
        reason: 'Email already registered'
      });
      return res.status(409).json({
        error: 'User with this email already exists',
        code: 'USER_EXISTS'
      });
    }

    // Hash password
    const passwordHash = await hashPassword(password);

    // Create user
    const user = new User({
      email: email.toLowerCase(),
      passwordHash,
      fullName: fullName.trim(),
      role,
      isActive: true,
      isEmailVerified: false
    });

    // Generate email verification token
    const verificationToken = user.generateEmailVerificationToken();
    
    await user.save();

    // Log successful registration
    await logAuditEvent(req, 'USER_CREATED', 'user', {
      userId: user._id,
      email: user.email,
      role: user.role
    });

    // Generate tokens
    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);

    // Store refresh token
    await user.addRefreshToken(
      refreshToken, 
      req.ip || req.connection.remoteAddress,
      req.get('User-Agent')
    );

    // Add login history
    await user.addLoginHistory(
      req.ip || req.connection.remoteAddress,
      req.get('User-Agent'),
      true
    );

    res.status(201).json({
      message: 'User registered successfully',
      user: {
        id: user._id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        isEmailVerified: user.isEmailVerified
      },
      tokens: {
        accessToken,
        refreshToken,
        expiresIn: '15m'
      },
      verificationRequired: !user.isEmailVerified,
      verificationToken: process.env.NODE_ENV === 'development' ? verificationToken : undefined
    });

  } catch (error) {
    console.error('Registration error:', error);
    await logAuditEvent(req, 'AUTH_FAILED', 'registration', {
      email: req.body.email,
      error: error.message
    });
    
    res.status(500).json({
      error: 'Internal server error during registration',
      code: 'REGISTRATION_ERROR'
    });
  }
};

/**
 * Login with enhanced security checks
 */
const login = async (req, res) => {
  try {
    const { email, password, twoFactorCode } = req.body;
    const ipAddress = req.ip || req.connection.remoteAddress;
    const userAgent = req.get('User-Agent');

    // Validate required fields
    if (!email || !password) {
      await logAuditEvent(req, 'AUTH_FAILED', 'login', {
        email,
        ipAddress,
        reason: 'Missing credentials'
      });
      return res.status(400).json({
        error: 'Email and password are required',
        code: 'MISSING_CREDENTIALS'
      });
    }

    // Find user with password hash
    const user = await User.findOne({ 
      email: email.toLowerCase(),
      isActive: true 
    }).select('+passwordHash');

    if (!user) {
      await logAuditEvent(req, 'AUTH_FAILED', 'login', {
        email,
        ipAddress,
        reason: 'User not found'
      });
      return res.status(401).json({
        error: 'Invalid credentials',
        code: 'INVALID_CREDENTIALS'
      });
    }

    // Check if account is locked
    if (user.isLocked) {
      await logAuditEvent(req, 'AUTH_FAILED', 'login', {
        userId: user._id,
        email,
        ipAddress,
        reason: 'Account locked'
      });
      return res.status(423).json({
        error: 'Account is locked due to too many failed login attempts',
        code: 'ACCOUNT_LOCKED',
        lockUntil: user.lockUntil
      });
    }

    // Verify password
    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      await user.addLoginHistory(ipAddress, userAgent, false);
      await logAuditEvent(req, 'AUTH_FAILED', 'login', {
        userId: user._id,
        email,
        ipAddress,
        reason: 'Invalid password'
      });
      return res.status(401).json({
        error: 'Invalid credentials',
        code: 'INVALID_CREDENTIALS'
      });
    }

    // Check 2FA if enabled
    if (user.twoFactorEnabled) {
      if (!twoFactorCode) {
        return res.status(206).json({
          message: 'Two-factor authentication required',
          code: 'TWO_FACTOR_REQUIRED',
          userId: user._id // Temporary identifier for 2FA completion
        });
      }

      const verified = speakeasy.totp.verify({
        secret: user.twoFactorSecret,
        encoding: 'base32',
        token: twoFactorCode,
        window: 2 // Allow 2 time steps tolerance
      });

      if (!verified) {
        await user.addLoginHistory(ipAddress, userAgent, false);
        await logAuditEvent(req, 'AUTH_FAILED', 'login', {
          userId: user._id,
          email,
          ipAddress,
          reason: 'Invalid 2FA code'
        });
        return res.status(401).json({
          error: 'Invalid two-factor authentication code',
          code: 'INVALID_2FA'
        });
      }
    }

    // Generate tokens
    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);

    // Store refresh token
    await user.addRefreshToken(refreshToken, ipAddress, userAgent);

    // Add successful login to history
    await user.addLoginHistory(ipAddress, userAgent, true);

    // Log successful login
    await logAuditEvent(req, 'AUTH_SUCCESS', 'login', {
      userId: user._id,
      email: user.email,
      ipAddress
    });

    res.json({
      message: 'Login successful',
      user: {
        id: user._id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        isEmailVerified: user.isEmailVerified,
        twoFactorEnabled: user.twoFactorEnabled,
        lastLogin: user.lastLogin,
        preferences: user.preferences
      },
      tokens: {
        accessToken,
        refreshToken,
        expiresIn: '15m'
      }
    });

  } catch (error) {
    console.error('Login error:', error);
    await logAuditEvent(req, 'AUTH_FAILED', 'login', {
      email: req.body.email,
      ipAddress: req.ip,
      error: error.message
    });
    
    res.status(500).json({
      error: 'Internal server error during login',
      code: 'LOGIN_ERROR'
    });
  }
};

/**
 * Refresh access token using refresh token
 */
const refreshToken = async (req, res) => {
  try {
    const { refreshToken } = req.body;
    const ipAddress = req.ip || req.connection.remoteAddress;

    if (!refreshToken) {
      return res.status(400).json({
        error: 'Refresh token is required',
        code: 'MISSING_REFRESH_TOKEN'
      });
    }

    // Verify refresh token
    const decoded = verifyToken(refreshToken, process.env.JWT_REFRESH_SECRET);
    
    if (decoded.tokenType !== 'refresh') {
      throw new Error('Invalid token type');
    }

    // Find user and check if refresh token exists
    const user = await User.findById(decoded.userId);
    if (!user || !user.isActive) {
      await logAuditEvent(req, 'AUTH_FAILED', 'token-refresh', {
        userId: decoded.userId,
        ipAddress,
        reason: 'User not found or inactive'
      });
      return res.status(401).json({
        error: 'Invalid refresh token',
        code: 'INVALID_REFRESH_TOKEN'
      });
    }

    // Check if refresh token exists in user's tokens
    const tokenExists = user.refreshTokens.some(rt => rt.token === refreshToken && rt.expiresAt > new Date());
    if (!tokenExists) {
      await logAuditEvent(req, 'AUTH_FAILED', 'token-refresh', {
        userId: user._id,
        ipAddress,
        reason: 'Refresh token not found or expired'
      });
      return res.status(401).json({
        error: 'Invalid refresh token',
        code: 'INVALID_REFRESH_TOKEN'
      });
    }

    // Generate new access token
    const newAccessToken = generateAccessToken(user);

    // Log token refresh
    await logAuditEvent(req, 'TOKEN_REFRESH', 'authentication', {
      userId: user._id,
      ipAddress
    });

    res.json({
      message: 'Token refreshed successfully',
      accessToken: newAccessToken,
      expiresIn: '15m'
    });

  } catch (error) {
    console.error('Token refresh error:', error);
    await logAuditEvent(req, 'AUTH_FAILED', 'token-refresh', {
      ipAddress: req.ip,
      error: error.message
    });
    
    res.status(401).json({
      error: 'Invalid refresh token',
      code: 'INVALID_REFRESH_TOKEN'
    });
  }
};

/**
 * Logout and invalidate tokens
 */
const logout = async (req, res) => {
  try {
    const { refreshToken } = req.body;
    const user = await User.findById(req.user.userId);

    if (refreshToken && user) {
      // Remove specific refresh token
      await user.removeRefreshToken(refreshToken);
    }

    // Log logout
    await logAuditEvent(req, 'LOGOUT', 'authentication', {
      userId: req.user.userId
    });

    res.json({
      message: 'Logout successful'
    });

  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({
      error: 'Internal server error during logout',
      code: 'LOGOUT_ERROR'
    });
  }
};

/**
 * Logout from all devices
 */
const logoutAll = async (req, res) => {
  try {
    const user = await User.findById(req.user.userId);
    
    if (user) {
      // Remove all refresh tokens
      await user.removeAllRefreshTokens();
    }

    // Log logout from all devices
    await logAuditEvent(req, 'LOGOUT', 'authentication', {
      userId: req.user.userId,
      action: 'logout-all-devices'
    });

    res.json({
      message: 'Logged out from all devices successfully'
    });

  } catch (error) {
    console.error('Logout all error:', error);
    res.status(500).json({
      error: 'Internal server error during logout',
      code: 'LOGOUT_ALL_ERROR'
    });
  }
};

/**
 * Request password reset
 */
const requestPasswordReset = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        error: 'Email is required',
        code: 'MISSING_EMAIL'
      });
    }

    const user = await User.findByEmail(email);
    
    if (!user) {
      // Don't reveal if email exists, but log the attempt
      await logAuditEvent(req, 'PASSWORD_RESET_REQUEST', 'authentication', {
        email,
        ipAddress: req.ip,
        reason: 'Email not found'
      });
      
      // Return success to prevent email enumeration
      return res.json({
        message: 'If the email exists, a password reset link has been sent'
      });
    }

    // Generate password reset token
    const resetToken = user.generatePasswordResetToken();
    await user.save();

    // Log password reset request
    await logAuditEvent(req, 'PASSWORD_RESET_REQUEST', 'authentication', {
      userId: user._id,
      email: user.email,
      ipAddress: req.ip
    });

    // Send password reset email
    try {
      const emailService = require('../services/emailService');
      await emailService.sendPasswordResetEmail(user.email, resetToken);
      
      res.json({
        message: 'Password reset link has been sent to your email'
      });
    } catch (emailError) {
      logger.error('Failed to send password reset email:', emailError);
      // Still return success to prevent email enumeration
      res.json({
        message: 'Password reset link has been sent to your email'
      });
    }

  } catch (error) {
    console.error('Password reset request error:', error);
    res.status(500).json({
      error: 'Internal server error during password reset request',
      code: 'RESET_REQUEST_ERROR'
    });
  }
};

/**
 * Reset password using token
 */
const resetPassword = async (req, res) => {
  try {
    const { token, newPassword } = req.body;

    if (!token || !newPassword) {
      return res.status(400).json({
        error: 'Token and new password are required',
        code: 'MISSING_FIELDS'
      });
    }

    // Validate password strength
    const passwordValidation = validatePasswordStrength(newPassword);
    if (!passwordValidation.isValid) {
      return res.status(400).json({
        error: 'Password does not meet security requirements',
        code: 'WEAK_PASSWORD',
        details: passwordValidation.errors
      });
    }

    // Find user with valid reset token
    const user = await User.findOne({
      passwordResetToken: token,
      passwordResetExpires: { $gt: Date.now() },
      isActive: true
    });

    if (!user) {
      await logAuditEvent(req, 'PASSWORD_RESET_FAILED', 'authentication', {
        token,
        ipAddress: req.ip,
        reason: 'Invalid or expired token'
      });
      return res.status(400).json({
        error: 'Invalid or expired password reset token',
        code: 'INVALID_RESET_TOKEN'
      });
    }

    // Reset password
    user.resetPassword(newPassword);
    await user.save();

    // Invalidate all refresh tokens for security
    await user.removeAllRefreshTokens();

    // Log successful password reset
    await logAuditEvent(req, 'PASSWORD_RESET_SUCCESS', 'authentication', {
      userId: user._id,
      ipAddress: req.ip
    });

    res.json({
      message: 'Password has been reset successfully'
    });

  } catch (error) {
    console.error('Password reset error:', error);
    res.status(500).json({
      error: 'Internal server error during password reset',
      code: 'PASSWORD_RESET_ERROR'
    });
  }
};

module.exports = {
  register,
  login,
  refreshToken,
  logout,
  logoutAll,
  requestPasswordReset,
  resetPassword,
  strictAuthLimiter
};