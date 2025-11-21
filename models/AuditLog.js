const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema({
  // User information
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    index: true
  },
  userEmail: {
    type: String,
    index: true
  },
  
  // Action details
  action: {
    type: String,
    required: true,
    index: true,
    enum: [
      // Authentication
      'AUTH_SUCCESS', 'AUTH_FAILED', 'LOGOUT', 'TOKEN_REFRESH',
      'PASSWORD_RESET_REQUEST', 'PASSWORD_RESET_SUCCESS', 'PASSWORD_CHANGED',
      'EMAIL_VERIFICATION', 'TWO_FACTOR_ENABLED', 'TWO_FACTOR_DISABLED',
      
      // Authorization
      'AUTHZ_FAILED', 'PERMISSION_DENIED', 'ROLE_CHANGED',
      
      // User management
      'USER_CREATED', 'USER_UPDATED', 'USER_DELETED', 'USER_ACTIVATED', 'USER_DEACTIVATED',
      'PROFILE_UPDATED', 'PREFERENCES_UPDATED',
      
      // Resource management
      'PROJECT_CREATED', 'PROJECT_UPDATED', 'PROJECT_DELETED', 'PROJECT_ARCHIVED',
      'SPRINT_CREATED', 'SPRINT_UPDATED', 'SPRINT_DELETED', 'SPRINT_STARTED', 'SPRINT_COMPLETED',
      'TASK_CREATED', 'TASK_UPDATED', 'TASK_DELETED', 'TASK_ASSIGNED', 'TASK_STATUS_CHANGED',
      'COMMENT_ADDED', 'COMMENT_UPDATED', 'COMMENT_DELETED',
      'FILE_UPLOADED', 'FILE_DOWNLOADED', 'FILE_DELETED',
      
      // System events
      'SYSTEM_CONFIG_CHANGED', 'BACKUP_CREATED', 'BACKUP_RESTORED',
      'INTEGRATION_CONFIGURED', 'WEBHOOK_TRIGGERED',
      'DATA_EXPORT', 'DATA_IMPORT',
      
      // Security events
      'SECURITY_BREACH_DETECTED', 'SUSPICIOUS_ACTIVITY', 'ACCOUNT_LOCKED', 'ACCOUNT_UNLOCKED',
      'SESSION_HIJACK_DETECTED', 'MULTIPLE_LOGIN_DETECTED',
      
      // API events
      'API_KEY_CREATED', 'API_KEY_REVOKED', 'RATE_LIMIT_EXCEEDED',
      
      // GitLab integration
      'GITLAB_SYNC', 'GITLAB_WEBHOOK', 'GITLAB_CONFIG_UPDATED'
    ]
  },
  
  // Resource information
  resource: {
    type: String,
    required: true,
    index: true
  },
  resourceId: {
    type: String,
    index: true
  },
  
  // Request details
  ipAddress: {
    type: String,
    required: true,
    index: true
  },
  userAgent: String,
  
  // Event details
  details: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  
  // Metadata
  severity: {
    type: String,
    enum: ['low', 'medium', 'high', 'critical'],
    default: 'low',
    index: true
  },
  
  // Success/failure
  success: {
    type: Boolean,
    default: true,
    index: true
  },
  
  // Error information
  error: {
    message: String,
    code: String,
    stack: String
  },
  
  // Geographic information
  location: {
    country: String,
    region: String,
    city: String,
    coordinates: {
      latitude: Number,
      longitude: Number
    }
  },
  
  // Session information
  sessionId: String,
  
  // Timestamps
  timestamp: {
    type: Date,
    default: Date.now,
    index: true
  }
}, {
  timestamps: false, // We use custom timestamp
  capped: { 
    size: 100000000, // 100MB cap for audit logs
    max: 1000000 // Maximum 1M documents
  }
});

// Indexes for efficient querying
auditLogSchema.index({ timestamp: -1 });
auditLogSchema.index({ userId: 1, timestamp: -1 });
auditLogSchema.index({ action: 1, timestamp: -1 });
auditLogSchema.index({ resource: 1, timestamp: -1 });
auditLogSchema.index({ ipAddress: 1, timestamp: -1 });
auditLogSchema.index({ severity: 1, timestamp: -1 });
auditLogSchema.index({ success: 1, timestamp: -1 });

// Compound indexes for common queries
auditLogSchema.index({ userId: 1, action: 1, timestamp: -1 });
auditLogSchema.index({ resource: 1, resourceId: 1, timestamp: -1 });
auditLogSchema.index({ ipAddress: 1, success: 1, timestamp: -1 });

// Static methods for common audit queries

// Get user activity summary
auditLogSchema.statics.getUserActivity = async function(userId, startDate, endDate) {
  const pipeline = [
    {
      $match: {
        userId: mongoose.Types.ObjectId(userId),
        timestamp: {
          $gte: startDate,
          $lte: endDate
        }
      }
    },
    {
      $group: {
        _id: '$action',
        count: { $sum: 1 },
        lastOccurrence: { $max: '$timestamp' }
      }
    },
    {
      $sort: { count: -1 }
    }
  ];
  
  return await this.aggregate(pipeline);
};

// Get security events
auditLogSchema.statics.getSecurityEvents = async function(startDate, endDate, severity = 'medium') {
  return await this.find({
    timestamp: { $gte: startDate, $lte: endDate },
    severity: { $gte: severity },
    action: {
      $in: [
        'AUTH_FAILED', 'AUTHZ_FAILED', 'PERMISSION_DENIED',
        'SECURITY_BREACH_DETECTED', 'SUSPICIOUS_ACTIVITY',
        'ACCOUNT_LOCKED', 'SESSION_HIJACK_DETECTED',
        'MULTIPLE_LOGIN_DETECTED', 'RATE_LIMIT_EXCEEDED'
      ]
    }
  }).sort({ timestamp: -1 }).limit(1000);
};

// Get failed login attempts by IP
auditLogSchema.statics.getFailedLoginsByIP = async function(ipAddress, hours = 24) {
  const startTime = new Date(Date.now() - (hours * 60 * 60 * 1000));
  
  return await this.find({
    ipAddress,
    action: 'AUTH_FAILED',
    timestamp: { $gte: startTime }
  }).sort({ timestamp: -1 });
};

// Get resource access patterns
auditLogSchema.statics.getResourceAccess = async function(resourceType, resourceId) {
  const pipeline = [
    {
      $match: {
        resource: resourceType,
        resourceId: resourceId
      }
    },
    {
      $group: {
        _id: {
          userId: '$userId',
          action: '$action'
        },
        count: { $sum: 1 },
        lastAccess: { $max: '$timestamp' },
        firstAccess: { $min: '$timestamp' }
      }
    },
    {
      $lookup: {
        from: 'users',
        localField: '_id.userId',
        foreignField: '_id',
        as: 'user'
      }
    },
    {
      $sort: { lastAccess: -1 }
    }
  ];
  
  return await this.aggregate(pipeline);
};

// Get system usage statistics
auditLogSchema.statics.getUsageStats = async function(startDate, endDate) {
  const pipeline = [
    {
      $match: {
        timestamp: { $gte: startDate, $lte: endDate }
      }
    },
    {
      $group: {
        _id: {
          date: { 
            $dateToString: { 
              format: '%Y-%m-%d', 
              date: '$timestamp' 
            }
          },
          action: '$action'
        },
        count: { $sum: 1 }
      }
    },
    {
      $group: {
        _id: '$_id.date',
        actions: {
          $push: {
            action: '$_id.action',
            count: '$count'
          }
        },
        totalEvents: { $sum: '$count' }
      }
    },
    {
      $sort: { '_id': -1 }
    }
  ];
  
  return await this.aggregate(pipeline);
};

// Clean up old audit logs (for maintenance)
auditLogSchema.statics.cleanup = async function(daysToKeep = 90) {
  const cutoffDate = new Date(Date.now() - (daysToKeep * 24 * 60 * 60 * 1000));
  
  const result = await this.deleteMany({
    timestamp: { $lt: cutoffDate },
    severity: { $ne: 'critical' } // Keep critical events longer
  });
  
  return result;
};

// Method to export audit data for compliance
auditLogSchema.statics.exportForCompliance = async function(userId, startDate, endDate) {
  return await this.find({
    userId: mongoose.Types.ObjectId(userId),
    timestamp: { $gte: startDate, $lte: endDate }
  })
  .populate('userId', 'email fullName')
  .sort({ timestamp: -1 })
  .lean();
};

// Pre-save middleware to set severity based on action
auditLogSchema.pre('save', function(next) {
  const criticalActions = [
    'SECURITY_BREACH_DETECTED', 'SESSION_HIJACK_DETECTED', 
    'ACCOUNT_LOCKED', 'SYSTEM_CONFIG_CHANGED',
    'USER_DELETED', 'PROJECT_DELETED'
  ];
  
  const highSeverityActions = [
    'AUTH_FAILED', 'AUTHZ_FAILED', 'PERMISSION_DENIED',
    'SUSPICIOUS_ACTIVITY', 'MULTIPLE_LOGIN_DETECTED',
    'PASSWORD_RESET_REQUEST', 'ROLE_CHANGED'
  ];
  
  const mediumSeverityActions = [
    'USER_CREATED', 'USER_UPDATED', 'PASSWORD_CHANGED',
    'PROJECT_CREATED', 'SPRINT_CREATED', 'TASK_CREATED'
  ];
  
  if (criticalActions.includes(this.action)) {
    this.severity = 'critical';
  } else if (highSeverityActions.includes(this.action)) {
    this.severity = 'high';
  } else if (mediumSeverityActions.includes(this.action)) {
    this.severity = 'medium';
  } else {
    this.severity = 'low';
  }
  
  next();
});

module.exports = mongoose.model('AuditLog', auditLogSchema);