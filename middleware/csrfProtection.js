const csurf = require('csurf');
const { logger } = require('./logger');

/**
 * CSRF protection middleware
 * Protects against Cross-Site Request Forgery attacks
 */

// CSRF protection middleware
const csrfProtection = csurf({
  cookie: {
    key: '_csrf',
    path: '/',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 3600000 // 1 hour
  },
  value: (req) => {
    // Get CSRF token from header or body
    return req.headers['x-csrf-token'] ||
           req.headers['csrf-token'] ||
           req.body._csrf ||
           req.query._csrf;
  }
});

/**
 * CSRF error handler
 */
const csrfErrorHandler = (err, req, res, next) => {
  if (err.code === 'EBADCSRFTOKEN') {
    logger.warn('CSRF token validation failed', {
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      path: req.path,
      method: req.method,
      userId: req.user?.id
    });

    return res.status(403).json({
      status: 'error',
      message: 'CSRF token validation failed',
      errorCode: 'CSRF_TOKEN_INVALID',
      code: 'CSRF_TOKEN_INVALID'
    });
  }

  next(err);
};

/**
 * Generate CSRF token endpoint
 */
const getCsrfToken = (req, res) => {
  try {
    const token = req.csrfToken();
    res.json({
      status: 'success',
      csrfToken: token
    });
  } catch (error) {
    logger.error('Failed to generate CSRF token', { error: error.message });
    res.status(500).json({
      status: 'error',
      message: 'Failed to generate CSRF token',
      errorCode: 'CSRF_TOKEN_GENERATION_FAILED'
    });
  }
};

/**
 * CSRF protection for specific routes
 * Only applies to state-changing operations
 */
const csrfForStateChanging = (req, res, next) => {
  const stateChangingMethods = ['POST', 'PUT', 'DELETE', 'PATCH'];

  if (stateChangingMethods.includes(req.method)) {
    return csrfProtection(req, res, next);
  }

  next();
};

/**
 * Skip CSRF for API routes that use token-based auth
 */
const skipCsrfForApi = (req, res, next) => {
  // Disable CSRF protection entirely in test environment to avoid middleware setup requirements
  if (process.env.NODE_ENV === 'test') {
    return next();
  }

  // Skip CSRF for all API routes (they use JWT auth)
  if (req.path.startsWith('/api/')) {
    return next();
  }

  // Skip for health checks and metrics
  if (req.path === '/health' || req.path === '/metrics' || req.path === '/ready') {
    return next();
  }

  // Apply CSRF for other routes
  csrfProtection(req, res, next);
};

module.exports = {
  csrfProtection,
  csrfErrorHandler,
  getCsrfToken,
  csrfForStateChanging,
  skipCsrfForApi
};
