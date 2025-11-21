const logger = console;

// Custom error class with additional properties
class AppError extends Error {
  constructor(message, statusCode, errorCode = null, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.status = `${statusCode}`.startsWith('4') ? 'fail' : 'error';
    this.isOperational = true;
    this.errorCode = errorCode;
    this.details = details;
    this.timestamp = new Date().toISOString();

    Error.captureStackTrace(this, this.constructor);
  }
}

// Specialized error classes
class ValidationError extends AppError {
  constructor(message, details = null) {
    super(message, 400, 'VALIDATION_ERROR', details);
  }
}

class AuthenticationError extends AppError {
  constructor(message = 'Authentication failed') {
    super(message, 401, 'AUTHENTICATION_ERROR');
  }
}

class AuthorizationError extends AppError {
  constructor(message = 'Access denied') {
    super(message, 403, 'AUTHORIZATION_ERROR');
  }
}

class NotFoundError extends AppError {
  constructor(resource = 'Resource') {
    super(`${resource} not found`, 404, 'NOT_FOUND');
  }
}

class ConflictError extends AppError {
  constructor(message, details = null) {
    super(message, 409, 'CONFLICT_ERROR', details);
  }
}

class RateLimitError extends AppError {
  constructor(retryAfter = null) {
    super('Too many requests, please try again later', 429, 'RATE_LIMIT_ERROR');
    this.retryAfter = retryAfter;
  }
}

class DatabaseError extends AppError {
  constructor(message = 'Database operation failed') {
    super(message, 500, 'DATABASE_ERROR');
  }
}

class ExternalServiceError extends AppError {
  constructor(service, message = 'External service error') {
    super(message, 502, 'EXTERNAL_SERVICE_ERROR');
    this.service = service;
  }
}

// Handle MongoDB CastError (invalid ObjectId)
const handleCastErrorDB = (err) => {
  const message = `Invalid ${err.path}: ${err.value}`;
  return new ValidationError(message, { field: err.path, value: err.value });
};

// Handle MongoDB duplicate field errors
const handleDuplicateFieldsDB = (err) => {
  // Extract field name and value from error
  const field = Object.keys(err.keyValue)[0];
  const value = err.keyValue[field];
  const message = `Duplicate value for field '${field}': ${value}. Please use another value.`;
  
  return new ConflictError(message, { 
    field, 
    value,
    type: 'duplicate_key'
  });
};

// Handle MongoDB validation errors
const handleValidationErrorDB = (err) => {
  const errors = Object.values(err.errors).map(el => ({
    field: el.path,
    message: el.message,
    value: el.value,
    kind: el.kind
  }));
  
  const message = `Invalid input data. ${errors.map(e => e.message).join('. ')}`;
  return new ValidationError(message, errors);
};

// Handle JWT errors
const handleJWTError = () =>
  new AuthenticationError('Invalid token. Please log in again.');

const handleJWTExpiredError = () =>
  new AuthenticationError('Your token has expired. Please log in again.');

// Handle Mongoose version errors
const handleVersionError = () =>
  new ConflictError('Document was modified by another process. Please retry.');

// Handle file upload errors (multer)
const handleMulterError = (err) => {
  if (err.code === 'LIMIT_FILE_SIZE') {
    return new ValidationError('File size exceeds the maximum limit', {
      maxSize: err.limit,
      code: err.code
    });
  }
  
  if (err.code === 'LIMIT_FILE_COUNT') {
    return new ValidationError('Too many files uploaded', {
      maxCount: err.limit,
      code: err.code
    });
  }
  
  if (err.code === 'LIMIT_UNEXPECTED_FILE') {
    return new ValidationError('Unexpected file field', {
      fieldName: err.field,
      code: err.code
    });
  }
  
  return new ValidationError(err.message);
};

// Send error response in development environment
const sendErrorDev = (err, req, res) => {
  logger.error('Error in development', {
    error: err.message,
    stack: err.stack,
    statusCode: err.statusCode,
    path: req.path,
    method: req.method
  });

  res.status(err.statusCode).json({
    status: err.status,
    error: {
      message: err.message,
      errorCode: err.errorCode,
      details: err.details,
      stack: err.stack,
      timestamp: err.timestamp
    },
    requestInfo: {
      path: req.path,
      method: req.method,
      timestamp: new Date().toISOString()
    }
  });
};

// Send error response in production environment
const sendErrorProd = (err, req, res) => {
  // Operational, trusted error: send message to client
  if (err.isOperational) {
    logger.warn('Operational error', {
      message: err.message,
      errorCode: err.errorCode,
      statusCode: err.statusCode,
      userId: req.user?.id,
      path: req.path,
      method: req.method,
      ip: req.ip
    });

    const response = {
      status: err.status,
      message: err.message,
      errorCode: err.errorCode,
      timestamp: err.timestamp
    };

    // Add details only for validation errors
    if (err.details && err.statusCode === 400) {
      response.details = err.details;
    }

    // Add retryAfter for rate limit errors
    if (err.retryAfter) {
      response.retryAfter = err.retryAfter;
      res.setHeader('Retry-After', err.retryAfter);
    }

    return res.status(err.statusCode).json(response);
  }

  // Programming or unknown error: don't leak error details
  logger.error('Unknown error in production', {
    error: err.message,
    stack: err.stack,
    userId: req.user?.id,
    path: req.path,
    method: req.method,
    ip: req.ip,
    userAgent: req.get('User-Agent')
  });

  res.status(500).json({
    status: 'error',
    message: 'Something went wrong on the server',
    errorCode: 'INTERNAL_SERVER_ERROR',
    timestamp: new Date().toISOString()
  });
};

// Global error handling middleware
const globalErrorHandler = (err, req, res, next) => {
  err.statusCode = err.statusCode || 500;
  err.status = err.status || 'error';

  // EXPLICIT console.log for debugging
  console.error('[GLOBAL ERROR HANDLER]', {
    message: err.message,
    stack: err.stack,
    statusCode: err.statusCode,
    path: req.path,
    originalUrl: req.originalUrl,
    method: req.method
  });

  // Log all errors
  const logLevel = err.statusCode >= 500 ? 'error' : 'warn';
  logger[logLevel]('Request error', {
    message: err.message,
    statusCode: err.statusCode,
    errorCode: err.errorCode,
    path: req.path,
    method: req.method,
    userId: req.user?.id,
    ip: req.ip
  });

  if (process.env.NODE_ENV === 'development') {
    sendErrorDev(err, req, res);
  } else {
    let error = { ...err };
    error.message = err.message;
    error.stack = err.stack;

    // Transform known errors into operational errors
    if (err.name === 'CastError') error = handleCastErrorDB(err);
    if (err.code === 11000) error = handleDuplicateFieldsDB(err);
    if (err.name === 'ValidationError') error = handleValidationErrorDB(err);
    if (err.name === 'JsonWebTokenError') error = handleJWTError();
    if (err.name === 'TokenExpiredError') error = handleJWTExpiredError();
    if (err.name === 'VersionError') error = handleVersionError();
    if (err.name === 'MulterError') error = handleMulterError(err);

    sendErrorProd(error, req, res);
  }
};

// Async error wrapper to catch errors in async route handlers
const asyncHandler = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

// 404 handler for undefined routes
const notFound = (req, res, next) => {
  const error = new NotFoundError(`Route ${req.originalUrl}`);
  
  logger.warn('404 Not Found', {
    path: req.originalUrl,
    method: req.method,
    ip: req.ip,
    userAgent: req.get('User-Agent')
  });

  next(error);
};

// Handle unhandled promise rejections
const handleUnhandledRejection = () => {
  process.on('unhandledRejection', (reason, promise) => {
    logger.error('Unhandled Promise Rejection', {
      reason: reason,
      stack: reason instanceof Error ? reason.stack : undefined,
      promise: promise
    });

    // Exit gracefully
    if (process.env.NODE_ENV === 'production') {
      logger.info('Shutting down due to unhandled rejection...');
      process.exit(1);
    }
  });
};

// Handle uncaught exceptions
const handleUncaughtException = () => {
  process.on('uncaughtException', (err) => {
    logger.error('Uncaught Exception - Shutting down...', {
      error: err.message,
      stack: err.stack
    });

    // Exit immediately on uncaught exception
    process.exit(1);
  });
};

// Handle SIGTERM signal (graceful shutdown)
const handleSIGTERM = (server) => {
  process.on('SIGTERM', () => {
    logger.info('SIGTERM received, shutting down gracefully...');
    
    server.close(() => {
      logger.info('Process terminated');
      process.exit(0);
    });

    // Force shutdown after 30 seconds
    setTimeout(() => {
      logger.error('Forced shutdown after timeout');
      process.exit(1);
    }, 30000);
  });
};

// Handle SIGINT signal (Ctrl+C)
const handleSIGINT = (server) => {
  process.on('SIGINT', () => {
    logger.info('SIGINT received, shutting down gracefully...');
    
    server.close(() => {
      logger.info('Process terminated');
      process.exit(0);
    });

    // Force shutdown after 10 seconds
    setTimeout(() => {
      logger.error('Forced shutdown after timeout');
      process.exit(1);
    }, 10000);
  });
};

// Initialize all process error handlers
const initializeErrorHandlers = (server = null) => {
  handleUncaughtException();
  handleUnhandledRejection();
  
  if (server) {
    handleSIGTERM(server);
    handleSIGINT(server);
  }
  
  logger.info('Error handlers initialized');
};

// Validation helper to create validation errors easily
const createValidationError = (fields) => {
  const errors = Object.entries(fields).map(([field, message]) => ({
    field,
    message
  }));
  
  return new ValidationError('Validation failed', errors);
};

// Helper to check if error is operational
const isOperationalError = (error) => {
  return error instanceof AppError && error.isOperational;
};

// Error response formatter for consistent API responses
const formatErrorResponse = (error) => {
  return {
    status: error.status || 'error',
    message: error.message,
    errorCode: error.errorCode || 'UNKNOWN_ERROR',
    timestamp: error.timestamp || new Date().toISOString(),
    ...(error.details && { details: error.details }),
    ...(error.retryAfter && { retryAfter: error.retryAfter })
  };
};

module.exports = {
  // Error classes
  AppError,
  ValidationError,
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  ConflictError,
  RateLimitError,
  DatabaseError,
  ExternalServiceError,
  
  // Middleware
  globalErrorHandler,
  asyncHandler,
  notFound,
  
  // Initialization
  initializeErrorHandlers,
  
  // Utilities
  createValidationError,
  isOperationalError,
  formatErrorResponse
};