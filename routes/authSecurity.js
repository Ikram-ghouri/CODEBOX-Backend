const express = require('express');
const router = express.Router();
const { 
  register, 
  login, 
  refreshToken, 
  logout, 
  logoutAll,
  requestPasswordReset,
  resetPassword,
  strictAuthLimiter 
} = require('../controllers/authSecurityController');
const { 
  authenticate, 
  authorize, 
  requireRole,
  authLimiter,
  generalLimiter 
} = require('../middleware/authSecurity');
const User = require('../models/user');

/**
 * Enhanced Authentication Routes with Enterprise Security
 * 
 * Features:
 * - Rate limiting on all auth endpoints
 * - JWT-based authentication with refresh tokens
 * - Role-based authorization
 * - Comprehensive audit logging
 * - Password strength validation
 * - Account lockout protection
 * - Two-factor authentication support
 */

// Apply general rate limiting to all auth routes
router.use(generalLimiter);

// Public authentication routes (with stricter rate limiting)
router.post('/register', authLimiter, register);
router.post('/login', authLimiter, login);
router.post('/refresh-token', authLimiter, refreshToken);

// Password reset routes (with strict rate limiting)
router.post('/forgot-password', strictAuthLimiter, requestPasswordReset);
router.post('/reset-password', strictAuthLimiter, resetPassword);

// Protected routes (require authentication)
router.use(authenticate); // All routes below require authentication

router.post('/logout', logout);
router.post('/logout-all', logoutAll);

// Get current user profile
router.get('/profile', async (req, res) => {
  try {
    const user = await User.findById(req.user.userId)
      .populate('organization', 'name')
      .populate('teams', 'name description');

    if (!user) {
      return res.status(404).json({
        error: 'User not found',
        code: 'USER_NOT_FOUND'
      });
    }

    res.json({
      user: {
        id: user._id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        isEmailVerified: user.isEmailVerified,
        twoFactorEnabled: user.twoFactorEnabled,
        avatar: user.avatar,
        timezone: user.timezone,
        preferences: user.preferences,
        organization: user.organization,
        teams: user.teams,
        lastLogin: user.lastLogin,
        createdAt: user.createdAt
      }
    });

  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({
      error: 'Internal server error',
      code: 'PROFILE_ERROR'
    });
  }
});

// Update user profile
router.put('/profile', async (req, res) => {
  try {
    const { fullName, avatar, timezone, preferences } = req.body;
    const { logAuditEvent } = require('../middleware/authSecurity');

    const user = await User.findById(req.user.userId);
    if (!user) {
      return res.status(404).json({
        error: 'User not found',
        code: 'USER_NOT_FOUND'
      });
    }

    // Update allowed fields
    if (fullName) user.fullName = fullName.trim();
    if (avatar) user.avatar = avatar;
    if (timezone) user.timezone = timezone;
    if (preferences) {
      user.preferences = { ...user.preferences, ...preferences };
    }

    user.updatedBy = req.user.userId;
    await user.save();

    // Log profile update
    await logAuditEvent(req, 'PROFILE_UPDATED', 'user', {
      userId: user._id,
      changes: { fullName, avatar, timezone, preferences }
    });

    res.json({
      message: 'Profile updated successfully',
      user: {
        id: user._id,
        email: user.email,
        fullName: user.fullName,
        avatar: user.avatar,
        timezone: user.timezone,
        preferences: user.preferences
      }
    });

  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({
      error: 'Internal server error',
      code: 'PROFILE_UPDATE_ERROR'
    });
  }
});

// Change password
router.put('/change-password', async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const { validatePasswordStrength, logAuditEvent } = require('../middleware/authSecurity');

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        error: 'Current password and new password are required',
        code: 'MISSING_PASSWORDS'
      });
    }

    // Validate new password strength
    const passwordValidation = validatePasswordStrength(newPassword);
    if (!passwordValidation.isValid) {
      return res.status(400).json({
        error: 'New password does not meet security requirements',
        code: 'WEAK_PASSWORD',
        details: passwordValidation.errors
      });
    }

    // Get user with password hash
    const user = await User.findById(req.user.userId).select('+passwordHash');
    if (!user) {
      return res.status(404).json({
        error: 'User not found',
        code: 'USER_NOT_FOUND'
      });
    }

    // Verify current password
    const isCurrentPasswordValid = await user.comparePassword(currentPassword);
    if (!isCurrentPasswordValid) {
      await logAuditEvent(req, 'PASSWORD_CHANGE_FAILED', 'authentication', {
        userId: user._id,
        reason: 'Invalid current password'
      });
      return res.status(401).json({
        error: 'Current password is incorrect',
        code: 'INVALID_CURRENT_PASSWORD'
      });
    }

    // Update password
    user.passwordHash = newPassword; // Will be hashed by pre-save middleware
    user.updatedBy = req.user.userId;
    await user.save();

    // Invalidate all refresh tokens for security
    await user.removeAllRefreshTokens();

    // Log password change
    await logAuditEvent(req, 'PASSWORD_CHANGED', 'authentication', {
      userId: user._id
    });

    res.json({
      message: 'Password changed successfully. Please login again with your new password.'
    });

  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({
      error: 'Internal server error',
      code: 'PASSWORD_CHANGE_ERROR'
    });
  }
});

// Get security summary
router.get('/security', async (req, res) => {
  try {
    const user = await User.findById(req.user.userId);

    if (!user) {
      return res.status(404).json({
        error: 'User not found',
        code: 'USER_NOT_FOUND'
      });
    }

    const securitySummary = user.getSecuritySummary();
    
    res.json({
      security: {
        ...securitySummary,
        recentLoginHistory: user.loginHistory.slice(0, 10), // Last 10 logins
        activeRefreshTokensCount: user.refreshTokens.filter(rt => rt.expiresAt > new Date()).length
      }
    });

  } catch (error) {
    console.error('Get security summary error:', error);
    res.status(500).json({
      error: 'Internal server error',
      code: 'SECURITY_SUMMARY_ERROR'
    });
  }
});

// Enable/disable two-factor authentication
router.post('/2fa/setup', async (req, res) => {
  try {
    const { logAuditEvent } = require('../middleware/authSecurity');
    const speakeasy = require('speakeasy');
    const QRCode = require('qrcode');

    const user = await User.findById(req.user.userId);
    if (!user) {
      return res.status(404).json({
        error: 'User not found',
        code: 'USER_NOT_FOUND'
      });
    }

    if (user.twoFactorEnabled) {
      return res.status(409).json({
        error: 'Two-factor authentication is already enabled',
        code: 'TWO_FACTOR_ALREADY_ENABLED'
      });
    }

    // Generate secret
    const secret = speakeasy.generateSecret({
      name: `Scrum System (${user.email})`,
      issuer: 'Scrum Task Manager'
    });

    // Generate QR code
    const qrCodeUrl = await QRCode.toDataURL(secret.otpauth_url);

    // Temporarily store secret (not saved until verification)
    user.twoFactorSecret = secret.base32;

    res.json({
      message: 'Two-factor authentication setup initiated',
      qrCode: qrCodeUrl,
      manualEntryKey: secret.base32,
      backupCodes: [] // TODO: Generate backup codes
    });

  } catch (error) {
    console.error('2FA setup error:', error);
    res.status(500).json({
      error: 'Internal server error',
      code: 'TWO_FACTOR_SETUP_ERROR'
    });
  }
});

// Verify and enable 2FA
router.post('/2fa/verify', async (req, res) => {
  try {
    const { token } = req.body;
    const { logAuditEvent } = require('../middleware/authSecurity');
    const speakeasy = require('speakeasy');

    if (!token) {
      return res.status(400).json({
        error: 'Verification token is required',
        code: 'MISSING_TOKEN'
      });
    }

    const user = await User.findById(req.user.userId);
    if (!user || !user.twoFactorSecret) {
      return res.status(400).json({
        error: 'Two-factor setup not initiated',
        code: 'TWO_FACTOR_NOT_SETUP'
      });
    }

    // Verify token
    const verified = speakeasy.totp.verify({
      secret: user.twoFactorSecret,
      encoding: 'base32',
      token: token,
      window: 2
    });

    if (!verified) {
      await logAuditEvent(req, 'TWO_FACTOR_VERIFICATION_FAILED', 'authentication', {
        userId: user._id,
        reason: 'Invalid verification token'
      });
      return res.status(401).json({
        error: 'Invalid verification token',
        code: 'INVALID_TOKEN'
      });
    }

    // Enable 2FA
    user.twoFactorEnabled = true;
    await user.save();

    // Log 2FA enabled
    await logAuditEvent(req, 'TWO_FACTOR_ENABLED', 'authentication', {
      userId: user._id
    });

    res.json({
      message: 'Two-factor authentication enabled successfully'
    });

  } catch (error) {
    console.error('2FA verification error:', error);
    res.status(500).json({
      error: 'Internal server error',
      code: 'TWO_FACTOR_VERIFY_ERROR'
    });
  }
});

// Disable 2FA
router.post('/2fa/disable', async (req, res) => {
  try {
  const { password, token } = req.body;
    const { logAuditEvent } = require('../middleware/authSecurity');
    const speakeasy = require('speakeasy');

    if (!password || !token) {
      return res.status(400).json({
        error: 'Password and current 2FA token are required',
        code: 'MISSING_CREDENTIALS'
      });
    }

    // Get user with password hash
    const user = await User.findById(req.user.userId).select('+passwordHash');
    if (!user || !user.twoFactorEnabled) {
      return res.status(400).json({
        error: 'Two-factor authentication is not enabled',
        code: 'TWO_FACTOR_NOT_ENABLED'
      });
    }

    // Verify password
    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      await logAuditEvent(req, 'TWO_FACTOR_DISABLE_FAILED', 'authentication', {
        userId: user._id,
        reason: 'Invalid password'
      });
      return res.status(401).json({
        error: 'Invalid password',
        code: 'INVALID_PASSWORD'
      });
    }

    // Verify 2FA token
    const verified = speakeasy.totp.verify({
      secret: user.twoFactorSecret,
      encoding: 'base32',
      token: token,
      window: 2
    });

    if (!verified) {
      await logAuditEvent(req, 'TWO_FACTOR_DISABLE_FAILED', 'authentication', {
        userId: user._id,
        reason: 'Invalid 2FA token'
      });
      return res.status(401).json({
        error: 'Invalid two-factor authentication token',
        code: 'INVALID_TOKEN'
      });
    }

    // Disable 2FA
    user.twoFactorEnabled = false;
    user.twoFactorSecret = undefined;
    await user.save();

    // Log 2FA disabled
    await logAuditEvent(req, 'TWO_FACTOR_DISABLED', 'authentication', {
      userId: user._id
    });

    res.json({
      message: 'Two-factor authentication disabled successfully'
    });

  } catch (error) {
    console.error('2FA disable error:', error);
    res.status(500).json({
      error: 'Internal server error',
      code: 'TWO_FACTOR_DISABLE_ERROR'
    });
  }
});

// Admin routes (require admin role)
router.get('/admin/users', requireRole(['admin', 'super-admin']), async (req, res) => {
  try {
    const { page = 1, limit = 20, search, role, isActive } = req.query;

    // Build filter
    const filter = {};
    if (search) {
      filter.$or = [
        { fullName: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } }
      ];
    }
    if (role) filter.role = role;
    if (isActive !== undefined) filter.isActive = isActive === 'true';

    const users = await User.find(filter)
      .select('-passwordHash -refreshTokens -twoFactorSecret')
      .populate('organization', 'name')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const totalUsers = await User.countDocuments(filter);

    res.json({
      users,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: totalUsers,
        pages: Math.ceil(totalUsers / limit)
      }
    });

  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({
      error: 'Internal server error',
      code: 'GET_USERS_ERROR'
    });
  }
});

module.exports = router;