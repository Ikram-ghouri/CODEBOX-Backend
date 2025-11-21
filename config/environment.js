const dotenv = require('dotenv');
const path = require('path');

// Load environment variables
dotenv.config();

const config = {
  // Server configuration
  port: parseInt(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  apiVersion: process.env.API_VERSION || 'v1',
  
  // Database configuration
  mongoUri: process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://localhost:27017/codebox',
  
  // JWT configuration - require secrets in production
  jwtSecret: process.env.JWT_SECRET || (process.env.NODE_ENV === 'production' ? 
    (() => { throw new Error('JWT_SECRET is required in production') })() : 
    'dev-secret-key-not-for-production'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '24h',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || (process.env.NODE_ENV === 'production' ? 
    (() => { throw new Error('JWT_REFRESH_SECRET is required in production') })() : 
    'dev-refresh-secret-not-for-production'),
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  
  // CORS configuration
  corsOrigin: process.env.FRONTEND_URL 
    ? process.env.FRONTEND_URL.split(',').map(url => url.trim())
    : ['http://localhost:3000'],
  corsCredentials: true,
  
  // Rate limiting configuration
  rateLimit: {
    general: {
      windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 900000, // 15 minutes
      max: parseInt(process.env.RATE_LIMIT_MAX) || 100
    },
    auth: {
      windowMs: parseInt(process.env.AUTH_RATE_LIMIT_WINDOW_MS) || 900000,
      max: parseInt(process.env.AUTH_RATE_LIMIT_MAX) || 5
    },
    api: {
      windowMs: parseInt(process.env.API_RATE_LIMIT_WINDOW_MS) || 60000,
      max: parseInt(process.env.API_RATE_LIMIT_MAX) || 60
    },
    fileUpload: {
      windowMs: parseInt(process.env.FILE_RATE_LIMIT_WINDOW_MS) || 60000,
      max: parseInt(process.env.FILE_RATE_LIMIT_MAX) || 10
    },
    chat: {
      windowMs: parseInt(process.env.CHAT_RATE_LIMIT_WINDOW_MS) || 60000,
      max: parseInt(process.env.CHAT_RATE_LIMIT_MAX) || 30
    }
  },
  
  // File upload configuration
  upload: {
    maxFileSize: parseInt(process.env.MAX_FILE_SIZE) || 10485760, // 10MB
    maxFiles: parseInt(process.env.MAX_FILES) || 5,
    allowedFileTypes: process.env.ALLOWED_FILE_TYPES?.split(',') || [
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/gif',
      'image/webp',
      'application/pdf',
      'text/plain',
      'text/csv',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    ],
    uploadDir: process.env.UPLOAD_DIR || path.join(__dirname, '../uploads'),
    tempDir: process.env.TEMP_DIR || path.join(__dirname, '../temp')
  },
  
  // Email configuration
  email: {
    host: process.env.EMAIL_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.EMAIL_PORT) || 587,
    secure: process.env.EMAIL_SECURE === 'true',
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS
    },
    from: process.env.EMAIL_FROM || 'noreply@codebox.com',
    fromName: process.env.EMAIL_FROM_NAME || 'CodeBox Team'
  },
  
  // OpenAI configuration
  openai: {
    apiKey: process.env.OPENAI_API_KEY,
    model: process.env.OPENAI_MODEL || 'gpt-3.5-turbo',
    maxTokens: parseInt(process.env.OPENAI_MAX_TOKENS) || 150,
    temperature: parseFloat(process.env.OPENAI_TEMPERATURE) || 0.7,
    timeout: parseInt(process.env.OPENAI_TIMEOUT) || 30000
  },

  // LLM configuration (supports OpenAI and Anthropic/Claude)
  llm: {
    provider: process.env.LLM_PROVIDER || 'openai', // 'openai' or 'anthropic'
    enableClaudeSonnetForAllClients: process.env.ENABLE_CLAUDE_SONNET === 'true',
    claudeModel: process.env.CLAUDE_MODEL || 'claude-sonnet-3.5',
    allowedModels: process.env.ALLOWED_MODELS?.split(',').map(m => m.trim()) || [
      'gpt-3.5-turbo',
      'gpt-4',
      'claude-sonnet-3.5'
    ]
  },
  
  // Logging configuration
  logging: {
    level: process.env.LOG_LEVEL || 'info',
    file: process.env.LOG_FILE || path.join(__dirname, '../logs/app.log'),
    errorFile: process.env.ERROR_LOG_FILE || path.join(__dirname, '../logs/error.log'),
    maxSize: process.env.LOG_MAX_SIZE || '20m',
    maxFiles: parseInt(process.env.LOG_MAX_FILES) || 14
  },
  
  // Security configuration
  security: {
    bcryptRounds: parseInt(process.env.BCRYPT_ROUNDS) || 12,
    sessionSecret: process.env.SESSION_SECRET || 'your-session-secret-change-in-production',
    maxLoginAttempts: parseInt(process.env.MAX_LOGIN_ATTEMPTS) || 5,
    lockoutDuration: parseInt(process.env.LOCKOUT_DURATION) || 900000, // 15 minutes
    passwordMinLength: parseInt(process.env.PASSWORD_MIN_LENGTH) || 8
  },
  
  // Feature flags
  features: {
    enableAnalytics: process.env.ENABLE_ANALYTICS !== 'false',
    enableNotifications: process.env.ENABLE_NOTIFICATIONS !== 'false',
    enableFileUpload: process.env.ENABLE_FILE_UPLOAD !== 'false',
    enableRealTime: process.env.ENABLE_REAL_TIME !== 'false',
    enableEmailVerification: process.env.ENABLE_EMAIL_VERIFICATION === 'true',
    enableCaching: process.env.ENABLE_CACHING === 'true'
  },
  
  // Redis configuration
  redis: {
    enabled: process.env.REDIS_ENABLED === 'true',
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT) || 6379,
    password: process.env.REDIS_PASSWORD || undefined,
    db: parseInt(process.env.REDIS_DB) || 0,
    ttl: parseInt(process.env.REDIS_TTL) || 3600,
    prefix: process.env.REDIS_PREFIX || 'codebox:'
  },
  
  // Socket.IO configuration
  socketio: {
    pingTimeout: parseInt(process.env.SOCKET_PING_TIMEOUT) || 60000,
    pingInterval: parseInt(process.env.SOCKET_PING_INTERVAL) || 25000,
    transports: ['websocket', 'polling'],
    cors: {
      origin: process.env.FRONTEND_URL?.split(',') || ['http://localhost:3000'],
      credentials: true
    }
  },
  
  // GitLab configuration
  gitlab: {
    baseUrl: process.env.GITLAB_BASE_URL || 'https://gitlab.com/api/v4',
    timeout: parseInt(process.env.GITLAB_TIMEOUT) || 10000,
    maxRetries: parseInt(process.env.GITLAB_MAX_RETRIES) || 3
  },
  
  // Pagination configuration
  pagination: {
    defaultLimit: parseInt(process.env.DEFAULT_PAGE_LIMIT) || 20,
    maxLimit: parseInt(process.env.MAX_PAGE_LIMIT) || 100
  }
};

// Validation function
const validateConfig = () => {
  const errors = [];
  const warnings = [];

  // Check required fields
  if (!config.jwtSecret) {
    errors.push('JWT_SECRET is required');
  }

  // Production checks
  if (config.nodeEnv === 'production') {
    if (config.jwtSecret.includes('change-in-production')) {
      errors.push('JWT_SECRET must be changed in production');
    }
    if (config.jwtRefreshSecret.includes('change-in-production')) {
      errors.push('JWT_REFRESH_SECRET must be changed in production');
    }
    if (config.security.sessionSecret.includes('change-in-production')) {
      errors.push('SESSION_SECRET must be changed in production');
    }
    if (config.jwtSecret === config.jwtRefreshSecret) {
      errors.push('JWT_REFRESH_SECRET must be different from JWT_SECRET');
    }
    if (!config.mongoUri || config.mongoUri.includes('localhost')) {
      warnings.push('Using localhost MongoDB in production');
    }
  }

  // Validation checks
  if (config.port < 1 || config.port > 65535) {
    errors.push('PORT must be between 1 and 65535');
  }

  if (config.security.bcryptRounds < 10) {
    errors.push('BCRYPT_ROUNDS should be at least 10');
  }

  if (config.upload.maxFileSize > 52428800) {
    warnings.push('MAX_FILE_SIZE is larger than 50MB - may cause performance issues');
  }

  // LLM checks
  if (config.llm && config.llm.enableClaudeSonnetForAllClients) {
    if (!config.llm.allowedModels.includes(config.llm.claudeModel)) {
      config.llm.allowedModels.push(config.llm.claudeModel);
      warnings.push(`Added ${config.llm.claudeModel} to allowedModels because ENABLE_CLAUDE_SONNET is true`);
    }
  
    if (config.llm.provider === 'openai') {
      warnings.push('ENABLE_CLAUDE_SONNET is true but LLM_PROVIDER is set to openai. Set LLM_PROVIDER=anthropic to use Claude.');
    }
  }

  // Display results
  if (errors.length > 0) {
    console.error('❌ Configuration Errors:');
    errors.forEach(err => console.error(`   - ${err}`));
    
    if (config.nodeEnv === 'production') {
      throw new Error('Invalid configuration for production');
    }
  }

  if (warnings.length > 0) {
    console.warn('⚠️  Configuration Warnings:');
    warnings.forEach(warn => console.warn(`   - ${warn}`));
  }

  if (errors.length === 0) {
    console.log('✅ Configuration validated successfully');
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings
  };
};

// Auto-validate on load (skip in test)
if (process.env.NODE_ENV !== 'test') {
  validateConfig();
}

module.exports = config;
module.exports.validateConfig = validateConfig;