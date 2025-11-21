const { body, param, query, validationResult } = require('express-validator');

// Generic validation result handler
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      status: 'error',
      message: 'Validation failed',
      errors: errors.array().map(err => ({
        field: err.path || err.param,
        message: err.msg,
        value: err.value
      }))
    });
  }
  next();
};

// Sanitize HTML to prevent XSS
const sanitizeHtml = (value) => {
  if (typeof value !== 'string') return value;
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;');
};

// Custom validators
const customValidators = {
  isStrongPassword: (value) => {
    const regex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/;
    return regex.test(value);
  },
  
  isValidUsername: (value) => {
    const regex = /^[a-zA-Z0-9_-]{3,20}$/;
    return regex.test(value);
  },
  
  isValidUrl: (value) => {
    try {
      const url = new URL(value);
      return ['http:', 'https:'].includes(url.protocol);
    } catch {
      return false;
    }
  },

  isFutureDate: (value) => {
    return new Date(value) > new Date();
  },

  isValidDateRange: (startDate, endDate) => {
    return new Date(startDate) < new Date(endDate);
  }
};

// User validation rules
const validateUser = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Name is required')
    .isLength({ min: 2, max: 50 })
    .withMessage('Name must be between 2 and 50 characters')
    .matches(/^[a-zA-Z\s'-]+$/)
    .withMessage('Name can only contain letters, spaces, hyphens, and apostrophes')
    .customSanitizer(sanitizeHtml),
  
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Please provide a valid email')
    .normalizeEmail()
    .isLength({ max: 100 })
    .withMessage('Email cannot exceed 100 characters')
    .customSanitizer(value => value.toLowerCase()),
  
  body('password')
    .notEmpty()
    .withMessage('Password is required')
    .isLength({ min: 8, max: 128 })
    .withMessage('Password must be between 8 and 128 characters')
    .custom(customValidators.isStrongPassword)
    .withMessage('Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character'),
  
  body('role')
    .optional()
    .isIn(['user', 'admin', 'scrum_master', 'developer', 'tester', 'team_member', 'team_lead'])
    .withMessage('Invalid role'),
  
  body('phone')
    .optional()
    .trim()
    .matches(/^[+]?[(]?[0-9]{1,4}[)]?[-\s.]?[(]?[0-9]{1,4}[)]?[-\s.]?[0-9]{1,9}$/)
    .withMessage('Please provide a valid phone number'),
  
  handleValidationErrors
];

// User login validation
const validateLogin = [
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Please provide a valid email')
    .normalizeEmail(),
  
  body('password')
    .notEmpty()
    .withMessage('Password is required'),
  
  handleValidationErrors
];

// User profile update validation
const validateProfileUpdate = [
  body('name')
    .optional()
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Name must be between 2 and 50 characters')
    .matches(/^[a-zA-Z\s'-]+$/)
    .withMessage('Name can only contain letters, spaces, hyphens, and apostrophes')
    .customSanitizer(sanitizeHtml),
  
  body('email')
    .optional()
    .trim()
    .isEmail()
    .withMessage('Please provide a valid email')
    .normalizeEmail()
    .customSanitizer(value => value.toLowerCase()),
  
  body('phone')
    .optional()
    .trim()
    .matches(/^[+]?[(]?[0-9]{1,4}[)]?[-\s.]?[(]?[0-9]{1,4}[)]?[-\s.]?[0-9]{1,9}$/)
    .withMessage('Please provide a valid phone number'),
  
  body('bio')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Bio cannot exceed 500 characters')
    .customSanitizer(sanitizeHtml),
  
  handleValidationErrors
];

// Password change validation
const validatePasswordChange = [
  body('currentPassword')
    .notEmpty()
    .withMessage('Current password is required'),
  
  body('newPassword')
    .notEmpty()
    .withMessage('New password is required')
    .isLength({ min: 8, max: 128 })
    .withMessage('Password must be between 8 and 128 characters')
    .custom(customValidators.isStrongPassword)
    .withMessage('Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character')
    .custom((value, { req }) => value !== req.body.currentPassword)
    .withMessage('New password must be different from current password'),
  
  body('confirmPassword')
    .notEmpty()
    .withMessage('Password confirmation is required')
    .custom((value, { req }) => value === req.body.newPassword)
    .withMessage('Passwords do not match'),
  
  handleValidationErrors
];

// Project validation rules
const validateProject = [
  body('title')
    .trim()
    .notEmpty()
    .withMessage('Title is required')
    .isLength({ min: 3, max: 100 })
    .withMessage('Title must be between 3 and 100 characters')
    .customSanitizer(sanitizeHtml),
  
  body('description')
    .trim()
    .notEmpty()
    .withMessage('Description is required')
    .isLength({ min: 10, max: 1000 })
    .withMessage('Description must be between 10 and 1000 characters')
    .customSanitizer(sanitizeHtml),
  
  body('team')
    .optional()
    .isArray()
    .withMessage('Team must be an array'),
  
  body('team.*')
    .optional()
    .isMongoId()
    .withMessage('Invalid team member ID'),
  
  body('startDate')
    .optional()
    .isISO8601()
    .withMessage('Start date must be a valid date'),
  
  body('endDate')
    .optional()
    .isISO8601()
    .withMessage('End date must be a valid date')
    .custom((value, { req }) => {
      if (req.body.startDate && value) {
        return customValidators.isValidDateRange(req.body.startDate, value);
      }
      return true;
    })
    .withMessage('End date must be after start date'),
  
  body('status')
    .optional()
    .isIn(['planning', 'active', 'on-hold', 'completed', 'cancelled'])
    .withMessage('Invalid project status'),
  
  handleValidationErrors
];

// Task validation rules
const validateTask = [
  body('title')
    .trim()
    .notEmpty()
    .withMessage('Title is required')
    .isLength({ min: 3, max: 200 })
    .withMessage('Title must be between 3 and 200 characters')
    .customSanitizer(sanitizeHtml),
  
  body('description')
    .optional()
    .trim()
    .isLength({ max: 2000 })
    .withMessage('Description cannot exceed 2000 characters')
    .customSanitizer(sanitizeHtml),
  
  body('assignedTo')
    .optional()
    .isMongoId()
    .withMessage('Invalid assigned user ID'),
  
  body('status')
    .optional()
    .isIn(['todo', 'in-progress', 'in-review', 'done', 'blocked', 'cancelled'])
    .withMessage('Invalid status'),
  
  body('priority')
    .optional()
    .isIn(['critical', 'high', 'medium', 'low'])
    .withMessage('Priority must be one of: critical, high, medium, low'),
  
  body('estimatedHours')
    .optional()
    .isFloat({ min: 0, max: 1000 })
    .withMessage('Estimated hours must be between 0 and 1000')
    .toFloat(),
  
  body('actualHours')
    .optional()
    .isFloat({ min: 0, max: 1000 })
    .withMessage('Actual hours must be between 0 and 1000')
    .toFloat(),
  
  body('dueDate')
    .optional()
    .isISO8601()
    .withMessage('Due date must be a valid date'),
  
  body('storyPoints')
    .optional()
    .isInt({ min: 0, max: 100 })
    .withMessage('Story points must be between 0 and 100')
    .toInt(),
  
  body('tags')
    .optional()
    .isArray()
    .withMessage('Tags must be an array'),
  
  body('tags.*')
    .optional()
    .trim()
    .isLength({ min: 1, max: 30 })
    .withMessage('Each tag must be between 1 and 30 characters'),
  
  body('dependencies')
    .optional()
    .isArray()
    .withMessage('Dependencies must be an array'),
  
  body('dependencies.*')
    .optional()
    .isMongoId()
    .withMessage('Invalid dependency task ID'),
  
  handleValidationErrors
];

// Task status update validation
const validateTaskStatus = [
  body('status')
    .notEmpty()
    .withMessage('Status is required')
    .isIn(['todo', 'in-progress', 'in-review', 'done', 'blocked', 'cancelled'])
    .withMessage('Invalid status'),
  
  body('comment')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Comment cannot exceed 500 characters')
    .customSanitizer(sanitizeHtml),
  
  handleValidationErrors
];

// Sprint validation rules
const validateSprint = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Sprint name is required')
    .isLength({ min: 3, max: 100 })
    .withMessage('Name must be between 3 and 100 characters')
    .customSanitizer(sanitizeHtml),
  
  body('goal')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Goal cannot exceed 1000 characters')
    .customSanitizer(sanitizeHtml),
  
  body('startDate')
    .notEmpty()
    .withMessage('Start date is required')
    .isISO8601()
    .withMessage('Start date must be a valid date'),
  
  body('endDate')
    .notEmpty()
    .withMessage('End date is required')
    .isISO8601()
    .withMessage('End date must be a valid date')
    .custom((value, { req }) => {
      return customValidators.isValidDateRange(req.body.startDate, value);
    })
    .withMessage('End date must be after start date'),
  
  body('status')
    .optional()
    .isIn(['planned', 'active', 'completed', 'cancelled'])
    .withMessage('Invalid sprint status'),
  
  body('capacity')
    .optional()
    .isInt({ min: 0, max: 1000 })
    .withMessage('Capacity must be between 0 and 1000')
    .toInt(),
  
  handleValidationErrors
];

// Product backlog validation rules
const validateProductBacklog = [
  body('title')
    .trim()
    .notEmpty()
    .withMessage('Title is required')
    .isLength({ min: 3, max: 200 })
    .withMessage('Title must be between 3 and 200 characters')
    .customSanitizer(sanitizeHtml),
  
  body('description')
    .optional()
    .trim()
    .isLength({ max: 2000 })
    .withMessage('Description cannot exceed 2000 characters')
    .customSanitizer(sanitizeHtml),
  
  body('priority')
    .optional()
    .isIn(['critical', 'high', 'medium', 'low'])
    .withMessage('Priority must be one of: critical, high, medium, low'),
  
  body('status')
    .optional()
    .isIn(['pending', 'in-progress', 'completed', 'cancelled'])
    .withMessage('Invalid status'),
  
  body('estimatedEffort')
    .optional()
    .isInt({ min: 0, max: 100 })
    .withMessage('Estimated effort must be between 0 and 100')
    .toInt(),
  
  body('businessValue')
    .optional()
    .isInt({ min: 0, max: 100 })
    .withMessage('Business value must be between 0 and 100')
    .toInt(),
  
  handleValidationErrors
];

// Notification validation rules
const validateNotification = [
  body('title')
    .trim()
    .notEmpty()
    .withMessage('Title is required')
    .isLength({ min: 3, max: 100 })
    .withMessage('Title must be between 3 and 100 characters')
    .customSanitizer(sanitizeHtml),
  
  body('message')
    .trim()
    .notEmpty()
    .withMessage('Message is required')
    .isLength({ min: 5, max: 1000 })
    .withMessage('Message must be between 5 and 1000 characters')
    .customSanitizer(sanitizeHtml),
  
  body('type')
    .notEmpty()
    .withMessage('Notification type is required')
    .isIn(['info', 'success', 'warning', 'error', 'task', 'project', 'call'])
    .withMessage('Invalid notification type'),
  
  body('userId')
    .notEmpty()
    .withMessage('User ID is required')
    .isMongoId()
    .withMessage('Invalid user ID'),
  
  body('projectId')
    .optional()
    .isMongoId()
    .withMessage('Invalid project ID'),
  
  body('taskId')
    .optional()
    .isMongoId()
    .withMessage('Invalid task ID'),
  
  body('actionUrl')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Action URL cannot exceed 500 characters'),
  
  handleValidationErrors
];

// Chat message validation
const validateChatMessage = [
  body('message')
    .trim()
    .notEmpty()
    .withMessage('Message is required')
    .isLength({ min: 1, max: 5000 })
    .withMessage('Message must be between 1 and 5000 characters')
    .customSanitizer(sanitizeHtml),
  
  body('roomId')
    .notEmpty()
    .withMessage('Room ID is required')
    .isMongoId()
    .withMessage('Invalid room ID'),
  
  body('attachments')
    .optional()
    .isArray()
    .withMessage('Attachments must be an array'),
  
  body('attachments.*.url')
    .optional()
    .custom(customValidators.isValidUrl)
    .withMessage('Invalid attachment URL'),
  
  handleValidationErrors
];

// File upload validation
const validateFileUpload = [
  body('fileName')
    .optional()
    .trim()
    .isLength({ min: 1, max: 255 })
    .withMessage('File name must be between 1 and 255 characters'),
  
  body('fileType')
    .optional()
    .isIn(['image', 'document', 'video', 'audio', 'other'])
    .withMessage('Invalid file type'),
  
  body('projectId')
    .optional()
    .isMongoId()
    .withMessage('Invalid project ID'),
  
  handleValidationErrors
];

// Call validation
const validateCall = [
  body('callType')
    .notEmpty()
    .withMessage('Call type is required')
    .isIn(['audio', 'video'])
    .withMessage('Call type must be either audio or video'),
  
  body('participants')
    .notEmpty()
    .withMessage('Participants are required')
    .isArray({ min: 1 })
    .withMessage('At least one participant is required'),
  
  body('participants.*')
    .isMongoId()
    .withMessage('Invalid participant ID'),
  
  handleValidationErrors
];

// Parameter validation
const validateObjectId = (paramName) => [
  param(paramName)
    .notEmpty()
    .withMessage(`${paramName} is required`)
    .isMongoId()
    .withMessage(`Invalid ${paramName} ID`),
  handleValidationErrors
];

// Query validation for pagination
const validatePagination = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer')
    .toInt(),
  
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100')
    .toInt(),
  
  query('sortBy')
    .optional()
    .trim()
    .isLength({ min: 1, max: 50 })
    .withMessage('Sort field must be between 1 and 50 characters'),
  
  query('sortOrder')
    .optional()
    .isIn(['asc', 'desc', 'ascending', 'descending'])
    .withMessage('Sort order must be asc or desc'),
  
  handleValidationErrors
];

// Date range validation
const validateDateRange = [
  query('startDate')
    .optional()
    .isISO8601()
    .withMessage('Start date must be a valid date'),
  
  query('endDate')
    .optional()
    .isISO8601()
    .withMessage('End date must be a valid date')
    .custom((value, { req }) => {
      if (req.query.startDate && value) {
        return customValidators.isValidDateRange(req.query.startDate, value);
      }
      return true;
    })
    .withMessage('End date must be after start date'),
  
  handleValidationErrors
];

// Search query validation
const validateSearch = [
  query('q')
    .optional()
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Search query must be between 1 and 200 characters')
    .customSanitizer(sanitizeHtml),
  
  query('filter')
    .optional()
    .trim(),
  
  handleValidationErrors
];

// Analytics query validation
const validateAnalyticsQuery = [
  query('metric')
    .optional()
    .isIn(['tasks', 'sprints', 'velocity', 'burndown', 'team-performance'])
    .withMessage('Invalid metric type'),
  
  query('startDate')
    .optional()
    .isISO8601()
    .withMessage('Start date must be a valid date'),
  
  query('endDate')
    .optional()
    .isISO8601()
    .withMessage('End date must be a valid date'),
  
  handleValidationErrors
];

module.exports = {
  // User validations
  validateUser,
  validateLogin,
  validateProfileUpdate,
  validatePasswordChange,
  
  // Project validations
  validateProject,
  
  // Task validations
  validateTask,
  validateTaskStatus,
  
  // Sprint validations
  validateSprint,
  
  // Product backlog validations
  validateProductBacklog,
  
  // Notification validations
  validateNotification,
  
  // Chat validations
  validateChatMessage,
  
  // File validations
  validateFileUpload,
  
  // Call validations
  validateCall,
  
  // Generic validations
  validateObjectId,
  validatePagination,
  validateDateRange,
  validateSearch,
  validateAnalyticsQuery,
  
  // Utilities
  handleValidationErrors,
  customValidators,
  sanitizeHtml
};