const { logger } = require('./logger');

/**
 * API Versioning middleware
 * Supports multiple API versions and handles version negotiation
 */

/**
 * Supported API versions
 */
const SUPPORTED_VERSIONS = ['v1', 'v2'];
const DEFAULT_VERSION = 'v1';
const VERSION_HEADER = 'x-api-version';
const ACCEPT_VERSION_HEADER = 'accept-version';

/**
 * Extract version from request
 */
const extractVersion = (req) => {
  // Check version header
  const headerVersion = req.headers[VERSION_HEADER] || req.headers[ACCEPT_VERSION_HEADER];

  if (headerVersion) {
    const version = headerVersion.toLowerCase().replace(/^v/, '');
    return `v${version}`;
  }

  // Check URL path for version prefix
  const urlMatch = req.path.match(/^\/api\/(v\d+)\//);
  if (urlMatch) {
    return urlMatch[1];
  }

  // Check query parameter
  if (req.query.version) {
    const version = req.query.version.toLowerCase().replace(/^v/, '');
    return `v${version}`;
  }

  return DEFAULT_VERSION;
};

/**
 * Validate API version
 */
const isValidVersion = (version) => {
  return SUPPORTED_VERSIONS.includes(version);
};

/**
 * API versioning middleware
 */
const apiVersioning = (req, res, next) => {
  const requestedVersion = extractVersion(req);

  // Validate version
  if (!isValidVersion(requestedVersion)) {
    logger.warn('Invalid API version requested', {
      requestedVersion,
      supportedVersions: SUPPORTED_VERSIONS,
      path: req.path,
      method: req.method
    });

    return res.status(400).json({
      status: 'error',
      message: `Invalid API version: ${requestedVersion}`,
      supportedVersions: SUPPORTED_VERSIONS,
      errorCode: 'INVALID_API_VERSION'
    });
  }

  // Attach version to request
  req.apiVersion = requestedVersion;

  // Add version header to response
  res.setHeader(VERSION_HEADER, requestedVersion);

  logger.debug('API version set', {
    version: requestedVersion,
    path: req.path,
    method: req.method
  });

  next();
};

/**
 * Version-specific route handler
 */
const versionedRoute = (handlers) => {
  return (req, res, next) => {
    const version = req.apiVersion || DEFAULT_VERSION;
    const handler = handlers[version];

    if (!handler) {
      logger.warn('No handler for API version', {
        version,
        availableVersions: Object.keys(handlers),
        path: req.path
      });

      return res.status(501).json({
        status: 'error',
        message: `API version ${version} not implemented for this endpoint`,
        availableVersions: Object.keys(handlers),
        errorCode: 'VERSION_NOT_IMPLEMENTED'
      });
    }

    // Call the version-specific handler
    handler(req, res, next);
  };
};

/**
 * Deprecation warning for old versions
 */
const deprecationWarning = (deprecatedVersions = []) => {
  return (req, res, next) => {
    const version = req.apiVersion;

    if (deprecatedVersions.includes(version)) {
      const warning = `API version ${version} is deprecated and will be removed in a future release. Please upgrade to ${DEFAULT_VERSION}.`;

      logger.warn('Deprecated API version used', {
        version,
        deprecatedVersions,
        recommendedVersion: DEFAULT_VERSION,
        path: req.path
      });

      // Add deprecation header
      res.setHeader('x-api-deprecated', warning);
      res.setHeader('x-api-deprecated-version', version);
    }

    next();
  };
};

/**
 * Version compatibility layer
 */
const versionCompatibility = (compatibilityMap = {}) => {
  return (req, res, next) => {
    const version = req.apiVersion;

    // Check if this version needs compatibility handling
    if (compatibilityMap[version]) {
      req.versionCompatibility = compatibilityMap[version];

      logger.debug('Applied version compatibility', {
        version,
        compatibility: compatibilityMap[version],
        path: req.path
      });
    }

    next();
  };
};

/**
 * API version information endpoint
 */
const getApiVersions = (req, res) => {
  res.json({
    status: 'success',
    versions: {
      supported: SUPPORTED_VERSIONS,
      default: DEFAULT_VERSION,
      current: req.apiVersion || DEFAULT_VERSION
    },
    headers: {
      versionHeader: VERSION_HEADER,
      acceptVersionHeader: ACCEPT_VERSION_HEADER
    },
    examples: {
      header: `${VERSION_HEADER}: v1`,
      url: '/api/v1/endpoint',
      query: '/api/endpoint?version=v1'
    },
    timestamp: new Date().toISOString()
  });
};

/**
 * Middleware to enforce minimum version
 */
const requireMinimumVersion = (minVersion) => {
  return (req, res, next) => {
    const currentVersion = req.apiVersion;
    const currentNum = parseInt(currentVersion.replace('v', ''));
    const minNum = parseInt(minVersion.replace('v', ''));

    if (currentNum < minNum) {
      logger.warn('API version too old', {
        currentVersion,
        minimumVersion: minVersion,
        path: req.path
      });

      return res.status(426).json({
        status: 'error',
        message: `API version ${currentVersion} is not supported. Minimum required version is ${minVersion}.`,
        currentVersion,
        minimumVersion: minVersion,
        upgradeUrl: '/api/versions',
        errorCode: 'VERSION_TOO_OLD'
      });
    }

    next();
  };
};

module.exports = {
  apiVersioning,
  versionedRoute,
  deprecationWarning,
  versionCompatibility,
  getApiVersions,
  requireMinimumVersion,
  SUPPORTED_VERSIONS,
  DEFAULT_VERSION,
  VERSION_HEADER,
  ACCEPT_VERSION_HEADER,
  extractVersion,
  isValidVersion
};
