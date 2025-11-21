const convict = require('convict');

/**
 * Environment-specific configuration management
 * Uses convict for configuration validation and management
 */

// Define configuration schema
const config = convict({
  env: {
    doc: 'The application environment.',
    format: ['production', 'development', 'test', 'staging'],
    default: 'development',
    env: 'NODE_ENV'
  },

  port: {
    doc: 'The port to bind.',
    format: 'port',
    default: 3000,
    env: 'PORT',
    arg: 'port'
  },

  // Database configuration
  database: {
    host: {
      doc: 'Database host name/IP',
      format: String,
      default: '127.0.0.1',
      env: 'DB_HOST'
    },
    port: {
      doc: 'Database port',
      format: 'port',
      default: 27017,
      env: 'DB_PORT'
    },
    name: {
      doc: 'Database name',
      format: String,
      default: 'fyp',
      env: 'DB_NAME'
    },
    username: {
      doc: 'Database username',
      format: String,
      default: '',
      env: 'DB_USERNAME'
    },
    password: {
      doc: 'Database password',
      format: String,
      default: '',
      env: 'DB_PASSWORD',
      sensitive: true
    },
    uri: {
      doc: 'Full database URI',
      format: String,
      default: 'mongodb://127.0.0.1:27017/fyp',
      env: 'MONGO_URI'
    }
  },

  // Redis configuration
  redis: {
    host: {
      doc: 'Redis host',
      format: String,
      default: '127.0.0.1',
      env: 'REDIS_HOST'
    },
    port: {
      doc: 'Redis port',
      format: 'port',
      default: 6379,
      env: 'REDIS_PORT'
    },
    password: {
      doc: 'Redis password',
      format: String,
      default: '',
      env: 'REDIS_PASSWORD',
      sensitive: true
    },
    url: {
      doc: 'Full Redis URL',
      format: String,
      default: 'redis://127.0.0.1:6379',
      env: 'REDIS_URL'
    },
    enabled: {
      doc: 'Enable Redis',
      format: Boolean,
      default: true,
      env: 'REDIS_ENABLED'
    }
  },

  // JWT configuration
  jwt: {
    secret: {
      doc: 'JWT secret key',
      format: String,
      default: 'your-secret-key',
      env: 'JWT_SECRET',
      sensitive: true
    },
    expiresIn: {
      doc: 'JWT expiration time',
      format: String,
      default: '24h',
      env: 'JWT_EXPIRES_IN'
    },
    refreshExpiresIn: {
      doc: 'JWT refresh token expiration time',
      format: String,
      default: '7d',
      env: 'JWT_REFRESH_EXPIRES_IN'
    }
  },

  // Security configuration
  security: {
    httpsRedirect: {
      doc: 'Force HTTPS redirect in production',
      format: Boolean,
      default: true,
      env: 'HTTPS_REDIRECT'
    },
    hstsMaxAge: {
      doc: 'HSTS max age in seconds',
      format: Number,
      default: 31536000,
      env: 'HSTS_MAX_AGE'
    },
    hstsIncludeSubDomains: {
      doc: 'Include subdomains in HSTS',
      format: Boolean,
      default: true,
      env: 'HSTS_INCLUDE_SUBDOMAINS'
    },
    hstsPreload: {
      doc: 'Enable HSTS preload',
      format: Boolean,
      default: false,
      env: 'HSTS_PRELOAD'
    },
    corsOrigins: {
      doc: 'Allowed CORS origins',
      format: Array,
      default: ['http://localhost:3000', 'http://localhost:3001'],
      env: 'CORS_ORIGINS'
    }
  },

  // API configuration
  api: {
    version: {
      doc: 'Default API version',
      format: String,
      default: 'v1',
      env: 'API_VERSION'
    },
    prefix: {
      doc: 'API prefix',
      format: String,
      default: '/api',
      env: 'API_PREFIX'
    },
    rateLimit: {
      windowMs: {
        doc: 'Rate limit window in milliseconds',
        format: Number,
        default: 900000, // 15 minutes
        env: 'RATE_LIMIT_WINDOW_MS'
      },
      max: {
        doc: 'Maximum requests per window',
        format: Number,
        default: 100,
        env: 'RATE_LIMIT_MAX'
      }
    }
  },

  // External services
  services: {
    gitlab: {
      baseUrl: {
        doc: 'GitLab API base URL',
        format: String,
        default: 'https://gitlab.com/api/v4',
        env: 'GITLAB_BASE_URL'
      },
      token: {
        doc: 'GitLab access token',
        format: String,
        default: '',
        env: 'GITLAB_TOKEN',
        sensitive: true
      },
      timeout: {
        doc: 'GitLab API timeout in milliseconds',
        format: Number,
        default: 10000,
        env: 'GITLAB_TIMEOUT'
      }
    }
  },

  // Logging configuration
  logging: {
    level: {
      doc: 'Log level',
      format: ['error', 'warn', 'info', 'debug'],
      default: 'info',
      env: 'LOG_LEVEL'
    },
    file: {
      enabled: {
        doc: 'Enable file logging',
        format: Boolean,
        default: true,
        env: 'LOG_FILE_ENABLED'
      },
      path: {
        doc: 'Log file path',
        format: String,
        default: './logs',
        env: 'LOG_FILE_PATH'
      },
      maxSize: {
        doc: 'Maximum log file size',
        format: String,
        default: '20m',
        env: 'LOG_FILE_MAX_SIZE'
      },
      maxFiles: {
        doc: 'Maximum number of log files',
        format: Number,
        default: 5,
        env: 'LOG_FILE_MAX_FILES'
      }
    }
  },

  // Monitoring configuration
  monitoring: {
    enabled: {
      doc: 'Enable monitoring',
      format: Boolean,
      default: true,
      env: 'MONITORING_ENABLED'
    },
    metrics: {
      interval: {
        doc: 'Metrics collection interval in milliseconds',
        format: Number,
        default: 30000,
        env: 'METRICS_INTERVAL'
      }
    }
  }
});

// Load environment-specific configuration
const env = config.get('env');

try {
  // Load environment-specific overrides
  config.loadFile(`./config/environments/${env}.json`);
} catch (error) {
  console.warn(`No environment-specific config found for ${env}, using defaults`);
}

// Validate configuration
config.validate({ allowed: 'strict' });

/**
 * Get configuration value
 */
const get = (key) => {
  return config.get(key);
};

/**
 * Set configuration value
 */
const set = (key, value) => {
  config.set(key, value);
};

/**
 * Get all configuration
 */
const getAll = () => {
  return config.getProperties();
};

/**
 * Get configuration schema
 */
const getSchema = () => {
  return config.getSchema();
};

/**
 * Validate configuration
 */
const validate = () => {
  config.validate({ allowed: 'strict' });
};

/**
 * Export configuration utilities
 */
module.exports = {
  get,
  set,
  getAll,
  getSchema,
  validate,
  config
};
