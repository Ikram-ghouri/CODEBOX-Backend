const { logger } = require('./logger');

/**
 * HTTPS redirect middleware
 * Forces HTTPS in production environments
 */

/**
 * Check if request is already using HTTPS
 */
const isSecure = (req) => {
  // Check if the request is already HTTPS
  if (req.secure) return true;

  // Check forwarded protocol headers (for proxies/load balancers)
  const forwardedProto = req.headers['x-forwarded-proto'] ||
                        req.headers['x-forwarded-protocol'] ||
                        req.headers['x-url-scheme'];

  if (forwardedProto === 'https') return true;

  // Check forwarded SSL header
  if (req.headers['x-forwarded-ssl'] === 'on') return true;

  return false;
};

/**
 * HTTPS redirect middleware
 */
const httpsRedirect = (req, res, next) => {
  // Feature-flag: only enforce HTTPS redirect when explicitly enabled
  const enabled = process.env.HTTPS_REDIRECT === 'true';
  if (!enabled) {
    return next();
  }

  // Skip redirect in non-production and always skip in tests
  if (process.env.NODE_ENV !== 'production' || process.env.NODE_ENV === 'test') {
    return next();
  }

  // Skip redirect if HTTPS_REDIRECT is disabled
  if (process.env.HTTPS_REDIRECT === 'false') {
    return next();
  }

  // Skip redirect for health checks and internal routes
  const skipPaths = ['/health', '/ready', '/metrics'];
  if (skipPaths.includes(req.path)) {
    return next();
  }

  // Check if request is already secure
  if (isSecure(req)) {
    return next();
  }

  // Perform redirect
  const host = req.headers.host || req.hostname;
  const httpsUrl = `https://${host}${req.url}`;

  logger.info('Redirecting to HTTPS', {
    originalUrl: req.url,
    httpsUrl,
    userAgent: req.get('User-Agent'),
    ip: req.ip
  });

  res.redirect(301, httpsUrl);
};

/**
 * Strict Transport Security (HSTS) middleware
 */
const hsts = (req, res, next) => {
  // Never set HSTS headers during tests
  if (process.env.NODE_ENV === 'test') {
    return next();
  }

  // Set HSTS for production responses regardless of connection security in app-server context
  if (process.env.NODE_ENV === 'production') {
    const maxAge = process.env.HSTS_MAX_AGE || 31536000; // 1 year
    const includeSubDomains = process.env.HSTS_INCLUDE_SUBDOMAINS !== 'false';
    const preload = process.env.HSTS_PRELOAD === 'true';

    let hstsHeader = `max-age=${maxAge}`;

    if (includeSubDomains) {
      hstsHeader += '; includeSubDomains';
    }

    if (preload) {
      hstsHeader += '; preload';
    }

    res.setHeader('Strict-Transport-Security', hstsHeader);
  }

  next();
};

/**
 * Protocol detection middleware
 * Adds protocol information to request object
 */
const protocolDetection = (req, res, next) => {
  req.protocol = isSecure(req) ? 'https' : 'http';
  next();
};

module.exports = {
  httpsRedirect,
  hsts,
  protocolDetection,
  isSecure
};
