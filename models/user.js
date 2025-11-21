const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

const UserSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please enter a valid email']
  },
  passwordHash: {
    type: String,
    required: true,
    select: false // Don't include password hash in queries by default
  },
  fullName: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100
  },
  role: {
    type: String,
    required: true,
    enum: ['super-admin', 'admin', 'product-owner', 'scrum-master', 'developer', 'stakeholder'],
    default: 'developer'
  },
  
  // Security fields
  isActive: {
    type: Boolean,
    default: true
  },
  isEmailVerified: {
    type: Boolean,
    default: false
  },
  emailVerificationToken: String,
  emailVerificationExpires: Date,
  
  // Password reset
  passwordResetToken: String,
  passwordResetExpires: Date,
  
  // Account security
  loginAttempts: {
    type: Number,
    default: 0
  },
  lockUntil: Date,
  twoFactorEnabled: {
    type: Boolean,
    default: false
  },
  twoFactorSecret: String,
  
  // Session management
  refreshTokens: [{
    token: String,
    createdAt: Date,
    expiresAt: Date,
    ipAddress: String,
    userAgent: String
  }],
  
  // Activity tracking
  lastLogin: Date,
  lastActivity: Date,
  loginHistory: [{
    timestamp: Date,
    ipAddress: String,
    userAgent: String,
    success: Boolean,
    location: String
  }],
  
  // Profile information
  avatar: String,
  timezone: {
    type: String,
    default: 'UTC'
  },
  preferences: {
    theme: {
      type: String,
      enum: ['light', 'dark', 'auto'],
      default: 'light'
    },
    language: {
      type: String,
      default: 'en'
    },
    notifications: {
      email: {
        type: Boolean,
        default: true
      },
      browser: {
        type: Boolean,
        default: true
      },
      slack: {
        type: Boolean,
        default: false
      }
    },
    dashboard: {
      defaultView: {
        type: String,
        enum: ['kanban', 'list', 'calendar'],
        default: 'kanban'
      },
      autoRefresh: {
        type: Boolean,
        default: true
      }
    }
  },
  
  // Organization/Team association
  organization: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Organization'
  },
  teams: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Team'
  }],
  
  // Audit fields
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  password: { 
    type: String, 
    required: [true, 'Password is required'],
    minlength: [8, 'Password must be at least 8 characters'],
    select: false // Don't return password by default in queries
  },
  role: {
    type: String,
    enum: {
      values: ['guest', 'team_member', 'developer', 'tester', 'product_owner', 'scrum_master', 'team_lead', 'project_manager', 'admin', 'super_admin'],
      message: '{VALUE} is not a valid role'
    },
    default: 'team_member'
  },
  skills: [{ 
    type: String,
    trim: true,
    lowercase: true
  }],
  experience: { 
    type: Number, 
    default: 0,
    min: [0, 'Experience cannot be negative'],
    max: [50, 'Experience cannot exceed 50 years']
  },
  avatar: {
    type: String,
    default: null,
    validate: {
      validator: function(v) {
        if (!v) return true;
        return /^https?:\/\/.+/.test(v);
      },
      message: 'Avatar must be a valid URL'
    }
  },
  bio: {
    type: String,
    trim: true,
    maxlength: [500, 'Bio cannot exceed 500 characters']
  },
  phone: {
    type: String,
    trim: true,
    match: [/^[+]?[(]?[0-9]{1,4}[)]?[-\s.]?[(]?[0-9]{1,4}[)]?[-\s.]?[0-9]{1,9}$/, 'Please enter a valid phone number']
  },
  status: {
    type: String,
    enum: ['active', 'inactive', 'suspended', 'pending'],
    default: 'active'
  },
  isActive: {
    type: Boolean,
    default: true
  },
  isEmailVerified: {
    type: Boolean,
    default: false
  },
  emailVerificationToken: {
    type: String,
    select: false
  },
  emailVerificationExpires: {
    type: Date,
    select: false
  },
  lastActive: {
    type: Date,
    default: Date.now
  },
  lastLogin: {
    type: Date
  },
  loginAttempts: {
    type: Number,
    default: 0,
    select: false
  },
  lockUntil: {
    type: Date,
    select: false
  },
  passwordChangedAt: {
    type: Date,
    select: false
  },
  passwordResetToken: {
    type: String,
    select: false
  },
  passwordResetExpires: {
    type: Date,
    select: false
  },
  preferences: {
    theme: { 
      type: String, 
      enum: ['light', 'dark', 'auto'], 
      default: 'dark' 
    },
    language: {
      type: String,
      enum: ['en', 'es', 'fr', 'de', 'zh'],
      default: 'en'
    },
    notifications: {
      email: { type: Boolean, default: true },
      push: { type: Boolean, default: true },
      taskUpdates: { type: Boolean, default: true },
      projectUpdates: { type: Boolean, default: true },
      mentions: { type: Boolean, default: true },
      deadlines: { type: Boolean, default: true }
    },
    emailDigest: {
      enabled: { type: Boolean, default: true },
      frequency: { 
        type: String, 
        enum: ['daily', 'weekly', 'monthly'], 
        default: 'weekly' 
      }
    }
  },
  timezone: {
    type: String,
    default: 'UTC'
  },
  workingHours: {
    start: { type: String, default: '09:00' },
    end: { type: String, default: '17:00' },
    daysOfWeek: { 
      type: [Number], 
      default: [1, 2, 3, 4, 5], // Monday to Friday
      validate: {
        validator: function(days) {
          return days.every(day => day >= 0 && day <= 6);
        },
        message: 'Days must be between 0 (Sunday) and 6 (Saturday)'
      }
    }
  },
  socialLinks: {
    github: String,
    linkedin: String,
    twitter: String,
    website: String
  },
  // Third-party integrations (tokens and metadata)
  integrations: {
    gitlab: {
      tokenEnc: { type: String, select: false },
      username: { type: String, trim: true },
      tokenUpdatedAt: { type: Date }
    }
  },
  userCode: {
    type: String,
    unique: true,
    sparse: true,
    trim: true,
    lowercase: true,
    validate: {
      validator: function(v) {
        if (!v) return true; // allow missing for legacy users; controllers will enforce on new register
        // allow formats like 'user01', 'codebox-01', 'team_lead_07'
        return /^[a-z0-9][a-z0-9_-]{2,20}$/.test(v);
      },
      message: 'userCode must be 3-21 chars, start with a letter/number, and only contain lowercase letters, numbers, underscores, or hyphens'
    }
  },
  tokens: [{
    token: {
      type: String,
      required: true
    },
    createdAt: {
      type: Date,
      default: Date.now,
      expires: 604800 // Token expires in 7 days
    }
  }],
  refreshTokens: [{
    token: String,
    createdAt: {
      type: Date,
      default: Date.now
    }
  }],
  // Analytics and tracking
  stats: {
    totalTasksCompleted: { type: Number, default: 0 },
    totalProjectsCompleted: { type: Number, default: 0 },
    averageTaskCompletionTime: { type: Number, default: 0 },
    productivityScore: { type: Number, default: 0, min: 0, max: 100 }
  },
  metadata: {
    ipAddress: String,
    userAgent: String,
    registrationSource: String
  }
}, { 
  timestamps: true,
  toJSON: { 
    virtuals: true,
    transform: function(doc, ret) {
      delete ret.password;
      delete ret.passwordResetToken;
      delete ret.passwordResetExpires;
      delete ret.emailVerificationToken;
      delete ret.loginAttempts;
      delete ret.lockUntil;
      delete ret.__v;
      return ret;
    }
  },
  toObject: { 
    virtuals: true 
  }
});

// Virtual for user's full profile
UserSchema.virtual('fullProfile').get(function() {
  return {
    id: this._id,
    name: this.name,
    email: this.email,
    role: this.role,
    skills: this.skills,
    experience: this.experience,
    avatar: this.avatar,
    bio: this.bio,
    phone: this.phone,
    status: this.status,
    isActive: this.isActive,
    isEmailVerified: this.isEmailVerified,
    lastActive: this.lastActive,
    lastLogin: this.lastLogin,
    preferences: this.preferences,
    timezone: this.timezone,
    workingHours: this.workingHours,
    socialLinks: this.socialLinks,
    stats: this.stats,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt
  };
});

// Virtual for checking if account is locked
UserSchema.virtual('isLocked').get(function() {
  return !!(this.lockUntil && this.lockUntil > Date.now());
});

// Virtual for checking if user is online (active in last 5 minutes)
UserSchema.virtual('isOnline').get(function() {
  if (!this.lastActive) return false;
  const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
  return this.lastActive > fiveMinutesAgo;
});

// Indexes for better query performance
UserSchema.index({ role: 1 });
UserSchema.index({ status: 1 });
UserSchema.index({ isActive: 1 });
UserSchema.index({ lastActive: -1 });
UserSchema.index({ 'skills': 1 });
UserSchema.index({ createdAt: -1 });
UserSchema.index({ isEmailVerified: 1 });

// Compound indexes
UserSchema.index({ role: 1, status: 1 });
UserSchema.index({ isActive: 1, status: 1 });

// Text index for search
UserSchema.index({ name: 'text', email: 'text', bio: 'text', skills: 'text' });

// Pre-save middleware to hash password
UserSchema.pre('save', async function(next) {
  // Only hash password if it has been modified
  if (!this.isModified('password')) {
    return next();
  }

  try {
    // Hash password with bcrypt
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    
    // Update passwordChangedAt if password is changed (not on new document)
    if (!this.isNew) {
      this.passwordChangedAt = Date.now() - 1000; // Subtract 1 second to ensure token is created after password change
    }
    
    next();
  } catch (error) {
    next(error);
  }
});

// Pre-save middleware to update lastActive
UserSchema.pre('save', function(next) {
  if (this.isModified() && !this.isNew) {
    this.lastActive = new Date();
  }
  next();
});

// Pre-save middleware to normalize skills
UserSchema.pre('save', function(next) {
  if (this.isModified('skills')) {
    this.skills = [...new Set(this.skills.map(skill => skill.toLowerCase().trim()))];
  }
  next();
});

// Pre-save middleware to generate a sequential userCode if not provided
UserSchema.pre('save', async function(next) {
  try {
    // Only generate on new documents when userCode not provided
    if (this.isNew && !this.userCode) {
      const Counter = require('./counter');
      // find and increment counter atomically
      const counter = await Counter.findByIdAndUpdate(
        { _id: 'userCode' },
        { $inc: { seq: 1 } },
        { new: true, upsert: true }
      );

      // Simple, human-friendly code like User1, User2, ...
      this.userCode = `User${counter.seq}`;
    }

    next();
  } catch (err) {
    next(err);
  }
});

// Instance method to compare passwords
UserSchema.methods.comparePassword = async function(candidatePassword) {
  try {
    return await bcrypt.compare(candidatePassword, this.password);
  } catch (error) {
    throw new Error('Password comparison failed');
  }
};

// Instance method to generate JWT token
UserSchema.methods.generateAuthToken = function() {
  const token = jwt.sign(
    { 
      user: {
        id: this._id,
        email: this.email,
        role: this.role,
        name: this.name
      }
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRE || '24h' }
  );
  
  return token;
};

// Instance method to generate refresh token
UserSchema.methods.generateRefreshToken = function() {
  const refreshToken = jwt.sign(
    { 
      user: {
        id: this._id
      }
    },
    process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
  
  return refreshToken;
};

// Instance method to check if password was changed after JWT was issued
UserSchema.methods.changedPasswordAfter = function(JWTTimestamp) {
  if (this.passwordChangedAt) {
    const changedTimestamp = parseInt(this.passwordChangedAt.getTime() / 1000, 10);
    return JWTTimestamp < changedTimestamp;
  }
  return false;
};

// Instance method to generate password reset token
UserSchema.methods.createPasswordResetToken = function() {
  const crypto = require('crypto');
  const resetToken = crypto.randomBytes(32).toString('hex');
  
  this.passwordResetToken = crypto
    .createHash('sha256')
    .update(resetToken)
    .digest('hex');
  
  this.passwordResetExpires = Date.now() + 10 * 60 * 1000; // 10 minutes
  
  return resetToken;
};

// Instance method to generate email verification token
UserSchema.methods.createEmailVerificationToken = function() {
  const crypto = require('crypto');
  const verificationToken = crypto.randomBytes(32).toString('hex');
  
  this.emailVerificationToken = crypto
    .createHash('sha256')
    .update(verificationToken)
    .digest('hex');
  
  this.emailVerificationExpires = Date.now() + 24 * 60 * 60 * 1000; // 24 hours
  
  return verificationToken;
};

// Instance method to increment login attempts
UserSchema.methods.incLoginAttempts = function() {
  // If we have a previous lock that has expired, restart at 1
  if (this.lockUntil && this.lockUntil < Date.now()) {
    return this.updateOne({
      $set: { loginAttempts: 1 },
      $unset: { lockUntil: 1 }
    });
  }
  
  // Otherwise increment
  const updates = { $inc: { loginAttempts: 1 } };
  
  // Lock the account after 5 failed attempts
  const maxAttempts = 5;
  const lockTime = 2 * 60 * 60 * 1000; // 2 hours
  
  if (this.loginAttempts + 1 >= maxAttempts && !this.isLocked) {
    updates.$set = { lockUntil: Date.now() + lockTime };
  }
  
  return this.updateOne(updates);
};

// Instance method to reset login attempts
UserSchema.methods.resetLoginAttempts = function() {
  return this.updateOne({
    $set: { loginAttempts: 0 },
    $unset: { lockUntil: 1 }
  });
};

// Static method to find by credentials
UserSchema.statics.findByCredentials = async function(email, password) {
  const user = await this.findOne({ email }).select('+password +loginAttempts +lockUntil');
  
  if (!user) {
    throw new Error('Invalid email or password');
  }
  
  // Check if account is locked
  if (user.isLocked) {
    throw new Error('Account is locked due to too many failed login attempts. Please try again later.');
  }
  
  // Check if account is suspended
  if (user.status === 'suspended') {
    throw new Error('Account is suspended. Please contact support.');
  }
  
  const isPasswordMatch = await user.comparePassword(password);
  
  if (!isPasswordMatch) {
    await user.incLoginAttempts();
    throw new Error('Invalid email or password');
  }
  
  // Reset login attempts on successful login
  if (user.loginAttempts > 0) {
    await user.resetLoginAttempts();
  }
  
  // Update last login
  user.lastLogin = new Date();
  await user.save();
  
  return user;
};

// Static method to find active users by role
UserSchema.statics.findActiveByRole = function(role) {
  return this.find({ 
    role, 
    isActive: true, 
    status: 'active' 
  });
};

// Static method to find users by skills
UserSchema.statics.findBySkills = function(skills, minExperience = 0) {
  return this.find({
    skills: { $in: skills.map(s => s.toLowerCase()) },
    experience: { $gte: minExperience },
    isActive: true,
    status: 'active'
  });
};

// Static method to get user statistics
UserSchema.statics.getStatistics = async function() {
  const stats = await this.aggregate([
    {
      $group: {
        _id: null,
        totalUsers: { $sum: 1 },
        activeUsers: {
          $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] }
        },
        verifiedUsers: {
          $sum: { $cond: ['$isEmailVerified', 1, 0] }
        },
        averageExperience: { $avg: '$experience' }
      }
    },
    {
      $project: {
        _id: 0,
        totalUsers: 1,
        activeUsers: 1,
        verifiedUsers: 1,
        averageExperience: { $round: ['$averageExperience', 1] }
      }
    }
  ]);
  
  return stats[0] || {};
};

module.exports = mongoose.model('User', UserSchema);
