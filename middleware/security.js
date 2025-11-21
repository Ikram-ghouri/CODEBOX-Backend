const helmet = require('helmet');
const { httpsRedirect, hsts, protocolDetection } = require('./httpsRedirect');
const { csrfProtection, csrfErrorHandler, skipCsrfForApi } = require('./csrfProtection');
const { logger } = require('./logger');

/**
 * Security middleware configuration
 * Combines multiple security layers for comprehensive protection
 */

// Helmet configuration with security headers
const helmetConfig = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'", "https://api.github.com", "https://gitlab.com"],
      frameSrc: ["'none'"],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: [],
    },
  },
  hsts: false, // We handle HSTS separately
  noSniff: true,
  xssFilter: true,
  referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  frameguard: { action: 'deny' },
  ieNoOpen: true,
  dnsPrefetchControl: { allow: false }
});

/**
 * Security middleware stack
 */
const securityMiddleware = [
  // Protocol detection (must be first)
  protocolDetection,

  // HTTPS redirect for production
  httpsRedirect,

  // HSTS headers
  hsts,

  // Security headers
  helmetConfig,

  // CSRF protection with error handling (skip for API routes)
  skipCsrfForApi
];

/**
 * Security headers middleware for API responses
 */
const apiSecurityHeaders = (req, res, next) => {
  // Additional security headers for API responses
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');

  // API-specific headers
  res.setHeader('X-API-Version', req.apiVersion || 'v1');
  res.setHeader('X-Request-ID', req.id);

  next();
};

/**
 * Request sanitization middleware
 */
const sanitizeRequest = (req, res, next) => {
  // Log potentially suspicious requests
  const suspiciousPatterns = [
    /\.\./,  // Directory traversal
    /<script/i,  // XSS attempts
    /javascript:/i,  // JavaScript injection
    /data:/i,  // Data URL injection
    /vbscript:/i  // VBScript injection
  ];

  const checkValue = (value, path = '') => {
    if (typeof value === 'string') {
      for (const pattern of suspiciousPatterns) {
        if (pattern.test(value)) {
          logger.warn('Suspicious request content detected', {
            pattern: pattern.source,
            path,
            value: value.substring(0, 100),
            ip: req.ip,
            userAgent: req.get('User-Agent'),
            requestId: req.id
          });
          break;
        }
      }
    } else if (typeof value === 'object' && value !== null) {
      for (const [key, val] of Object.entries(value)) {
        checkValue(val, path ? `${path}.${key}` : key);
      }
    }
  };

  // Check request body, query, and params
  checkValue(req.body, 'body');
  checkValue(req.query, 'query');
  checkValue(req.params, 'params');

  next();
};

/**
 * Rate limiting for sensitive endpoints
 */
const sensitiveEndpointLimiter = (req, res, next) => {
  // Additional rate limiting for sensitive operations
  const sensitivePaths = [
    '/api/auth/login',
    '/api/auth/register',
    '/api/auth/forgot-password',
    '/api/users/change-password'
  ];

  const isSensitive = sensitivePaths.some(path =>
    req.path.startsWith(path)
  );

  if (isSensitive) {
    // These endpoints have stricter rate limits applied in rateLimiter.js
    logger.debug('Sensitive endpoint accessed', {
      path: req.path,
      ip: req.ip,
      userId: req.user?.id,
      requestId: req.id
    });
  }

  next();
};

/**
 * Security audit logging
 */
const securityAuditLog = (req, res, next) => {
  const originalSend = res.send;
  res.send = function(data) {
    // Log security-relevant responses
    if (res.statusCode >= 400) {
      logger.warn('Security audit: Error response', {
        statusCode: res.statusCode,
        path: req.path,
        method: req.method,
        ip: req.ip,
        userId: req.user?.id,
        userAgent: req.get('User-Agent'),
        requestId: req.id
      });
    }

    originalSend.call(this, data);
  };

  next();
};

/**
 * IP-based security checks
 */
const ipSecurityCheck = (req, res, next) => {
  const clientIP = req.ip || req.connection.remoteAddress;

  // Basic IP validation
  if (!clientIP || clientIP === '::1' || clientIP === '127.0.0.1') {
    // Allow localhost in development
    if (process.env.NODE_ENV !== 'production') {
      return next();
    }
  }

  // Check for private IP ranges trying to access public endpoints
  const privateIPRanges = [
    /^10\./,
    /^172\.(1[6-9]|2[0-9]|3[0-1])\./,
    /^192\.168\./,
    /^127\./,
    /^::1$/
  ];

  const isPrivateIP = privateIPRanges.some(range => range.test(clientIP));

  if (isPrivateIP && process.env.NODE_ENV === 'production') {
    logger.warn('Private IP access attempt in production', {
      ip: clientIP,
      path: req.path,
      userAgent: req.get('User-Agent'),
      requestId: req.id
    });
  }

  next();
};

module.exports = {
  securityMiddleware,
  apiSecurityHeaders,
  sanitizeRequest,
  sensitiveEndpointLimiter,
  securityAuditLog,
  ipSecurityCheck,
  helmetConfig
};