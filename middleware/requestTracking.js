const crypto = require('crypto');
const { logger } = require('./logger');

// Use crypto.randomUUID when available (Node 14.17+). Fallback to a simple random string.
const uuidv4 = () => {
  if (crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}`;
};

/**
 * Request ID middleware
 * Generates and tracks unique request IDs for debugging
 */
const requestId = (req, res, next) => {
  // Check for existing request ID from load balancer/reverse proxy
  req.id = req.headers['x-request-id'] ||
           req.headers['x-correlation-id'] ||
           uuidv4();

  res.setHeader('x-request-id', req.id);

  next();
};

/**
 * Request timeout middleware
 * Automatically times out requests after specified duration
 */
const requestTimeout = (timeoutMs = 30000) => {
  return (req, res, next) => {
    const timeout = setTimeout(() => {
      if (!res.headersSent) {
        logger.warn('Request timeout', {
          requestId: req.id,
          method: req.method,
          url: req.url,
          timeout: timeoutMs
        });

        res.status(408).json({
          status: 'error',
          message: 'Request timeout',
          requestId: req.id
        });
      }
    }, timeoutMs);

    // Clear timeout when response is finished
    res.on('finish', () => clearTimeout(timeout));
    res.on('close', () => clearTimeout(timeout));

    next();
  };
};

/**
 * Request logging middleware
 * Logs incoming requests with structured data
 */
const requestLogger = (req, res, next) => {
  const startTime = Date.now();

  // Log request
  logger.info('Request received', {
    requestId: req.id,
    method: req.method,
    url: req.url,
    userAgent: req.get('User-Agent'),
    ip: req.ip,
    userId: req.user?.id,
    body: req.method !== 'GET' && req.body ? JSON.stringify(req.body) : undefined
  });

  // Log response
  res.on('finish', () => {
    const duration = Date.now() - startTime;
    const logLevel = res.statusCode >= 400 ? 'warn' : 'info';

    logger[logLevel]('Request completed', {
      requestId: req.id,
      method: req.method,
      url: req.url,
      statusCode: res.statusCode,
      duration: `${duration}ms`,
      userId: req.user?.id
    });
  });

  next();
};

/**
 * Response compression middleware
 * Compresses responses to reduce bandwidth
 */
const compression = require('compression');

const responseCompression = compression({
  level: 6, // Compression level (1-9)
  threshold: 1024, // Only compress responses larger than 1KB
  filter: (req, res) => {
    // Don't compress responses with this request header
    if (req.headers['x-no-compression']) {
      return false;
    }

    // Use compression filter function
    return compression.filter(req, res);
  }
});

/**
 * CORS middleware with enhanced security
 */
const cors = require('cors');

const corsOptions = {
  origin: function (origin, callback) {
    // Allow requests with no origin (mobile apps, etc.)
    if (!origin) return callback(null, true);

    const allowedOrigins = process.env.CORS_ORIGINS
      ? process.env.CORS_ORIGINS.split(',')
      : ['http://localhost:3000', 'http://localhost:3001'];

    if (allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      logger.warn('CORS blocked', { origin, requestId: req?.id });
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  optionsSuccessStatus: 200, // Some legacy browsers choke on 204
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Request-ID']
};

const corsMiddleware = cors(corsOptions);

module.exports = {
  requestId,
  requestTimeout,
  requestLogger,
  responseCompression,
  corsMiddleware
};
