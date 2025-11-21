const mongoose = require('mongoose');
const path = require('path');

/**
 * File schema representing a file uploaded to the system,
 * linked to a project, task, or message with comprehensive metadata.
 */
const FileSchema = new mongoose.Schema({
  filename: { 
    type: String, 
    required: [true, 'Filename is required'],
    trim: true
  },
  originalName: {
    type: String,
    required: [true, 'Original filename is required'],
    trim: true
  },
  filepath: { 
    type: String, 
    required: [true, 'Filepath is required']
  },
  url: {
    type: String,
    validate: {
      validator: function(v) {
        if (!v) return true;
        return /^https?:\/\/.+/.test(v) || v.startsWith('/');
      },
      message: 'URL must be a valid URL or path'
    }
  },
  mimetype: { 
    type: String, 
    required: [true, 'MIME type is required']
  },
  size: { 
    type: Number, 
    required: [true, 'File size is required'],
    min: [0, 'File size cannot be negative']
  },
  encoding: {
    type: String,
    default: '7bit'
  },
  extension: {
    type: String,
    lowercase: true,
    trim: true
  },
  category: {
    type: String,
    enum: ['image', 'video', 'audio', 'document', 'archive', 'code', 'other'],
    default: 'other'
  },
  uploadedBy: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User', 
    required: [true, 'Uploader is required']
  },
  project: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Project'
  },
  task: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Task'
  },
  message: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Message'
  },
  chatRoom: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ChatRoom'
  },
  description: {
    type: String,
    trim: true,
    maxlength: [500, 'Description cannot exceed 500 characters']
  },
  tags: [{
    type: String,
    trim: true,
    lowercase: true
  }],
  isPublic: {
    type: Boolean,
    default: false
  },
  isDeleted: {
    type: Boolean,
    default: false
  },
  deletedAt: {
    type: Date
  },
  deletedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  // File versioning
  version: {
    type: Number,
    default: 1,
    min: 1
  },
  parentFile: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'File'
  },
  versions: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'File'
  }],
  // Access tracking
  downloads: {
    type: Number,
    default: 0,
    min: 0
  },
  lastDownloadedAt: {
    type: Date
  },
  views: {
    type: Number,
    default: 0,
    min: 0
  },
  lastViewedAt: {
    type: Date
  },
  // Metadata for different file types
  metadata: {
    // Image metadata
    width: Number,
    height: Number,
    aspectRatio: String,
    
    // Video/Audio metadata
    duration: Number, // in seconds
    bitrate: Number,
    codec: String,
    
    // Document metadata
    pageCount: Number,
    wordCount: Number,
    author: String,
    
    // Archive metadata
    fileCount: Number,
    uncompressedSize: Number
  },
  // Thumbnail for images/videos
  thumbnail: {
    url: String,
    width: Number,
    height: Number
  },
  // Virus scan results
  scanStatus: {
    type: String,
    enum: ['pending', 'scanning', 'clean', 'infected', 'error'],
    default: 'pending'
  },
  scanDate: {
    type: Date
  },
  scanResult: {
    type: String
  },
  // Storage information
  storageProvider: {
    type: String,
    enum: ['local', 's3', 'azure', 'gcs', 'cloudinary'],
    default: 'local'
  },
  storageKey: {
    type: String
  },
  storageBucket: {
    type: String
  },
  // Expiration
  expiresAt: {
    type: Date
  },
  // Access control
  accessControl: {
    allowedUsers: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }],
    allowedRoles: [{
      type: String,
      enum: ['team_member', 'developer', 'tester', 'scrum_master', 'team_lead', 'project_manager', 'admin']
    }]
  },
  // Checksums for integrity
  checksum: {
    md5: String,
    sha256: String
  }
}, { 
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for better query performance
FileSchema.index({ uploadedBy: 1, createdAt: -1 });
FileSchema.index({ project: 1, isDeleted: 1 });
FileSchema.index({ task: 1, isDeleted: 1 });
FileSchema.index({ chatRoom: 1, createdAt: -1 });
FileSchema.index({ message: 1 });
FileSchema.index({ mimetype: 1 });
FileSchema.index({ category: 1 });
FileSchema.index({ isDeleted: 1 });
FileSchema.index({ expiresAt: 1 });
FileSchema.index({ parentFile: 1, version: -1 });

// Compound indexes
FileSchema.index({ project: 1, category: 1, isDeleted: 1 });
FileSchema.index({ uploadedBy: 1, isDeleted: 1, createdAt: -1 });

// Text index for search
FileSchema.index({ originalName: 'text', description: 'text', tags: 'text' });

// Virtual for human-readable file size
FileSchema.virtual('sizeFormatted').get(function() {
  const bytes = this.size;
  if (bytes === 0) return '0 Bytes';
  
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
});

// Virtual for checking if file is an image
FileSchema.virtual('isImage').get(function() {
  return this.category === 'image' || this.mimetype.startsWith('image/');
});

// Virtual for checking if file is a video
FileSchema.virtual('isVideo').get(function() {
  return this.category === 'video' || this.mimetype.startsWith('video/');
});

// Virtual for checking if file is a document
FileSchema.virtual('isDocument').get(function() {
  return this.category === 'document' || 
         ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'].includes(this.mimetype);
});

// Virtual for checking if file has expired
FileSchema.virtual('isExpired').get(function() {
  return this.expiresAt && new Date() > this.expiresAt;
});

// Virtual for full URL (if relative path stored)
FileSchema.virtual('fullUrl').get(function() {
  if (this.url && this.url.startsWith('http')) {
    return this.url;
  }
  // Construct full URL if needed
  return this.url ? `${process.env.BASE_URL || ''}${this.url}` : this.filepath;
});

// Pre-save middleware to extract extension
FileSchema.pre('save', function(next) {
  if (this.isModified('originalName') && !this.extension) {
    this.extension = path.extname(this.originalName).toLowerCase().substring(1);
  }
  next();
});

// Pre-save middleware to set category based on mimetype
FileSchema.pre('save', function(next) {
  if (this.isModified('mimetype') && this.category === 'other') {
    const mime = this.mimetype.toLowerCase();
    
    if (mime.startsWith('image/')) {
      this.category = 'image';
    } else if (mime.startsWith('video/')) {
      this.category = 'video';
    } else if (mime.startsWith('audio/')) {
      this.category = 'audio';
    } else if (mime.includes('pdf') || mime.includes('word') || mime.includes('document') || 
               mime.includes('spreadsheet') || mime.includes('presentation')) {
      this.category = 'document';
    } else if (mime.includes('zip') || mime.includes('tar') || mime.includes('rar') || 
               mime.includes('7z') || mime.includes('gz')) {
      this.category = 'archive';
    } else if (mime.includes('javascript') || mime.includes('json') || mime.includes('xml') ||
               mime.includes('text/')) {
      this.category = 'code';
    }
  }
  next();
});

// Pre-save middleware to handle soft delete
FileSchema.pre('save', function(next) {
  if (this.isModified('isDeleted') && this.isDeleted && !this.deletedAt) {
    this.deletedAt = new Date();
  }
  if (this.isModified('isDeleted') && !this.isDeleted) {
    this.deletedAt = null;
    this.deletedBy = null;
  }
  next();
});

// Instance method to increment downloads
FileSchema.methods.incrementDownloads = function() {
  this.downloads += 1;
  this.lastDownloadedAt = new Date();
  return this.save();
};

// Instance method to increment views
FileSchema.methods.incrementViews = function() {
  this.views += 1;
  this.lastViewedAt = new Date();
  return this.save();
};

// Instance method to soft delete file
FileSchema.methods.softDelete = function(userId) {
  this.isDeleted = true;
  this.deletedAt = new Date();
  this.deletedBy = userId;
  return this.save();
};

// Instance method to restore deleted file
FileSchema.methods.restore = function() {
  this.isDeleted = false;
  this.deletedAt = null;
  this.deletedBy = null;
  return this.save();
};

// Instance method to create new version
FileSchema.methods.createVersion = async function(newFileData) {
  // Create new file as a version
  const newVersion = new this.constructor({
    ...newFileData,
    parentFile: this._id,
    version: this.version + 1,
    project: this.project,
    task: this.task
  });
  
  await newVersion.save();
  
  // Add to versions array
  this.versions.push(newVersion._id);
  await this.save();
  
  return newVersion;
};

// Instance method to check user access
FileSchema.methods.canAccess = function(userId, userRole) {
  // Public files are accessible to all
  if (this.isPublic) return true;
  
  // Uploader can always access
  if (this.uploadedBy.toString() === userId.toString()) return true;
  
  // Check if user is in allowed users
  if (this.accessControl.allowedUsers && 
      this.accessControl.allowedUsers.some(id => id.toString() === userId.toString())) {
    return true;
  }
  
  // Check if user role is in allowed roles
  if (this.accessControl.allowedRoles && 
      this.accessControl.allowedRoles.includes(userRole)) {
    return true;
  }
  
  // Admins can access everything
  if (userRole === 'admin' || userRole === 'super_admin') return true;
  
  return false;
};

// Instance method to update scan status
FileSchema.methods.updateScanStatus = function(status, result = null) {
  this.scanStatus = status;
  this.scanDate = new Date();
  if (result) {
    this.scanResult = result;
  }
  return this.save();
};

// Static method to find files by user
FileSchema.statics.findByUser = function(userId, options = {}) {
  const query = {
    uploadedBy: userId,
    isDeleted: false
  };
  
  if (options.category) {
    query.category = options.category;
  }
  
  if (options.project) {
    query.project = options.project;
  }
  
  return this.find(query)
    .sort({ createdAt: -1 })
    .limit(options.limit || 50)
    .populate('uploadedBy', 'name email avatar')
    .populate('project', 'title')
    .populate('task', 'title');
};

// Static method to find files by project
FileSchema.statics.findByProject = function(projectId, includeDeleted = false) {
  const query = {
    project: projectId
  };
  
  if (!includeDeleted) {
    query.isDeleted = false;
  }
  
  return this.find(query)
    .sort({ createdAt: -1 })
    .populate('uploadedBy', 'name email avatar')
    .populate('task', 'title');
};

// Static method to find files by task
FileSchema.statics.findByTask = function(taskId, includeDeleted = false) {
  const query = {
    task: taskId
  };
  
  if (!includeDeleted) {
    query.isDeleted = false;
  }
  
  return this.find(query)
    .sort({ createdAt: -1 })
    .populate('uploadedBy', 'name email avatar');
};

// Static method to find files by chat room
FileSchema.statics.findByChatRoom = function(chatRoomId, options = {}) {
  const query = {
    chatRoom: chatRoomId,
    isDeleted: false
  };
  
  if (options.category) {
    query.category = options.category;
  }
  
  return this.find(query)
    .sort({ createdAt: -1 })
    .limit(options.limit || 100)
    .populate('uploadedBy', 'name email avatar');
};

// Static method to get storage statistics
FileSchema.statics.getStorageStats = async function(userId = null, projectId = null) {
  const matchStage = { isDeleted: false };
  
  if (userId) {
    matchStage.uploadedBy = mongoose.Types.ObjectId(userId);
  }
  
  if (projectId) {
    matchStage.project = mongoose.Types.ObjectId(projectId);
  }
  
  const stats = await this.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: '$category',
        count: { $sum: 1 },
        totalSize: { $sum: '$size' },
        avgSize: { $avg: '$size' }
      }
    },
    {
      $group: {
        _id: null,
        totalFiles: { $sum: '$count' },
        totalSize: { $sum: '$totalSize' },
        byCategory: {
          $push: {
            category: '$_id',
            count: '$count',
            size: '$totalSize',
            avgSize: '$avgSize'
          }
        }
      }
    }
  ]);
  
  return stats[0] || { totalFiles: 0, totalSize: 0, byCategory: [] };
};

// Static method to find expired files
FileSchema.statics.findExpired = function() {
  return this.find({
    expiresAt: { $lt: new Date() },
    isDeleted: false
  });
};

// Static method to clean up old deleted files
FileSchema.statics.cleanupDeletedFiles = async function(daysOld = 30) {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - daysOld);
  
  return this.deleteMany({
    isDeleted: true,
    deletedAt: { $lt: cutoffDate }
  });
};

// Static method to find duplicate files
FileSchema.statics.findDuplicates = async function(checksum) {
  if (!checksum || !checksum.sha256) return [];
  
  return this.find({
    'checksum.sha256': checksum.sha256,
    isDeleted: false
  });
};

// Static method to search files
FileSchema.statics.searchFiles = function(searchTerm, options = {}) {
  const query = {
    $text: { $search: searchTerm },
    isDeleted: false
  };
  
  if (options.category) {
    query.category = options.category;
  }
  
  if (options.userId) {
    query.uploadedBy = options.userId;
  }
  
  if (options.projectId) {
    query.project = options.projectId;
  }
  
  return this.find(query, { score: { $meta: 'textScore' } })
    .sort({ score: { $meta: 'textScore' } })
    .limit(options.limit || 50)
    .populate('uploadedBy', 'name email avatar')
    .populate('project', 'title');
};

module.exports = mongoose.model('File', FileSchema);