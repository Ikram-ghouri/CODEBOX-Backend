// ============================================
// chatbotController.js (Improved)
// ============================================
const OpenAI = require('openai');
const config = require('../config/environment');

let openai = null;

function getOpenAIClient() {
  // Respect configured provider and feature flag
  const llm = config.llm || {};

  if (llm.enableClaudeSonnetForAllClients && llm.provider === 'anthropic') {
    // Anthropic/Claude support is not implemented in this repo (no SDK installed).
    // Return null and handle at call sites with a clear message.
    return null;
  }

  // Default: OpenAI
  if (!openai && process.env.OPENAI_API_KEY) {
    openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }

  return openai;
}

exports.chatbotMessage = async (_req, res) => {
  const llm = config.llm || {};

  if (llm.enableClaudeSonnetForAllClients && llm.provider === 'anthropic') {
    return res.status(503).json({
      success: false,
      error: 'Anthropic/Claude selected but Anthropic SDK is not installed',
      message: 'CLAUDE model enabled via configuration but Anthropic client is not implemented in this deployment'
    });
  }

  if (!process.env.OPENAI_API_KEY) {
    return res.status(503).json({
      success: false,
      error: 'AI chatbot feature is currently disabled',
      message: 'This feature requires OpenAI API configuration'
    });
  }

  return res.status(503).json({
    success: false,
    error: 'AI features are currently stubbed',
    message: 'The chatbot handler exists but runtime calls are not enabled in this environment'
  });
};

exports.healthCheck = async (_req, res) => {
  const llm = config.llm || {};
  return res.status(200).json({
    success: true,
    status: llm.enableClaudeSonnetForAllClients ? 'llm_configured' : 'ai_disabled',
    llmProvider: llm.provider || 'openai',
    enabledClaudeForAll: !!llm.enableClaudeSonnetForAllClients,
    allowedModels: llm.allowedModels || [],
    hasOpenAIKey: !!process.env.OPENAI_API_KEY
  });
};

module.exports = exports;

// ============================================
// fileControllers.js (Improved)
// ============================================
const path = require('path');
const fs = require('fs').promises;
const File = require('../models/file');

/**
 * Upload a file and save metadata to the database
 * Expects multer middleware to handle file upload
 */
exports.uploadFile = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ 
        success: false,
        message: 'No file uploaded' 
      });
    }

    const { projectId, taskId } = req.body;

    // Validate file size (additional check)
    const maxSize = parseInt(process.env.MAX_FILE_SIZE) || 10485760; // 10MB
    if (req.file.size > maxSize) {
      // Delete the uploaded file
      await fs.unlink(req.file.path).catch(() => {});
      return res.status(400).json({ 
        success: false,
        message: `File size exceeds maximum allowed size of ${maxSize / 1048576}MB` 
      });
    }

    const file = new File({
      project: projectId || null,
      task: taskId || null,
      filename: req.file.originalname,
      filepath: req.file.path,
      mimetype: req.file.mimetype,
      size: req.file.size,
      uploadedBy: req.user._id
    });

    await file.save();

    console.log(`[FILE] File uploaded: ${file.filename} by user ${req.user._id}`);

    res.status(201).json({
      success: true,
      message: 'File uploaded successfully',
      file: {
        _id: file._id,
        filename: file.filename,
        originalName: file.filename,
        mimetype: file.mimetype,
        size: file.size,
        uploadedBy: file.uploadedBy,
        projectId: file.project,
        taskId: file.task,
        createdAt: file.createdAt
      }
    });

  } catch (error) {
    console.error('[FILE] Error uploading file:', error);
    
    // Clean up file if database save failed
    if (req.file && req.file.path) {
      await fs.unlink(req.file.path).catch(() => {});
    }

    res.status(500).json({ 
      success: false,
      message: 'Failed to upload file',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Download a file by ID
 */
exports.downloadFile = async (req, res) => {
  try {
    const { id } = req.params;

    const file = await File.findById(id);
    if (!file) {
      return res.status(404).json({ 
        success: false,
        message: 'File not found' 
      });
    }

    // Check if file exists on disk
    try {
      await fs.access(file.filepath);
    } catch (err) {
      return res.status(404).json({ 
        success: false,
        message: 'File not found on server' 
      });
    }

    // Set headers for download
    res.setHeader('Content-Type', file.mimetype);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);

    // Send file
    res.download(path.resolve(file.filepath), file.filename, (err) => {
      if (err) {
        console.error('[FILE] Error downloading file:', err);
        if (!res.headersSent) {
          res.status(500).json({ 
            success: false,
            message: 'Error downloading file' 
          });
        }
      }
    });

  } catch (error) {
    console.error('[FILE] Error downloading file:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to download file',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * List files for a project or task
 */
exports.listFiles = async (req, res) => {
  try {
    const { projectId, taskId, page = 1, limit = 20 } = req.query;

    const query = {};
    if (projectId) query.project = projectId;
    if (taskId) query.task = taskId;

    const pageNum = parseInt(page);
    const limitNum = Math.min(parseInt(limit), 100);

    const files = await File.find(query)
      .populate('uploadedBy', 'name email')
      .sort({ createdAt: -1 })
      .limit(limitNum)
      .skip((pageNum - 1) * limitNum)
      .lean();

    const total = await File.countDocuments(query);

    // Transform the response
    const transformedFiles = files.map(file => ({
      _id: file._id,
      originalName: file.filename,
      filename: file.filename,
      mimetype: file.mimetype,
      size: file.size,
      uploadedBy: file.uploadedBy,
      projectId: file.project,
      taskId: file.task,
      createdAt: file.createdAt
    }));

    res.json({
      success: true,
      files: transformedFiles,
      pagination: {
        total,
        totalPages: Math.ceil(total / limitNum),
        currentPage: pageNum,
        limit: limitNum
      }
    });

  } catch (error) {
    console.error('[FILE] Error listing files:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to list files',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Delete a file
 */
exports.deleteFile = async (req, res) => {
  try {
    const { id } = req.params;

    const file = await File.findById(id);
    if (!file) {
      return res.status(404).json({ 
        success: false,
        message: 'File not found' 
      });
    }

    // Check if user has permission to delete
    if (file.uploadedBy.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ 
        success: false,
        message: 'Not authorized to delete this file' 
      });
    }

    // Delete file from disk
    try {
      await fs.unlink(file.filepath);
    } catch (err) {
      console.warn('[FILE] File not found on disk:', err.message);
    }

    // Delete from database
    await File.findByIdAndDelete(id);

    console.log(`[FILE] File deleted: ${file.filename} by user ${req.user._id}`);

    res.json({
      success: true,
      message: 'File deleted successfully'
    });

  } catch (error) {
    console.error('[FILE] Error deleting file:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to delete file',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

module.exports = exports;

// ============================================
// notificationController.js (Improved)
// ============================================
const Notification = require('../models/notification');
const { body, validationResult } = require('express-validator');

/**
 * Create a new notification
 */
exports.createNotification = [
  body('title').trim().notEmpty().withMessage('Title is required'),
  body('message').trim().notEmpty().withMessage('Message is required'),
  body('type').isIn(['info', 'success', 'warning', 'error']).withMessage('Invalid notification type'),
  body('userId').isMongoId().withMessage('Valid user ID is required'),

  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ 
          success: false,
          errors: errors.array() 
        });
      }

      const { title, message, type, userId, projectId, taskId, link } = req.body;
      
      const notification = await Notification.create({
        title,
        message,
        type,
        userId,
        projectId: projectId || null,
        taskId: taskId || null,
        link: link || null,
        isRead: false
      });

      // Emit socket event if io is available
      const io = req.app.get('io');
      if (io) {
        io.to(`user_${userId}`).emit('newNotification', notification);
      }

      console.log(`[NOTIFICATION] Created for user ${userId}: ${title}`);

      res.status(201).json({
        success: true,
        notification
      });

    } catch (err) {
      console.error('[NOTIFICATION] Create error:', err);
      res.status(500).json({ 
        success: false,
        msg: 'Failed to create notification',
        error: process.env.NODE_ENV === 'development' ? err.message : undefined
      });
    }
  }
];

/**
 * Get notifications for a user
 */
exports.getNotifications = async (req, res) => {
  try {
    const { page = 1, limit = 20, unreadOnly = false } = req.query;
    const userId = req.user.id;

    const pageNum = parseInt(page);
    const limitNum = Math.min(parseInt(limit), 100);

    let query = { userId };
    if (unreadOnly === 'true') {
      query.isRead = false;
    }

    const notifications = await Notification.find(query)
      .populate('projectId', 'title')
      .populate('taskId', 'title')
      .sort({ createdAt: -1 })
      .limit(limitNum)
      .skip((pageNum - 1) * limitNum)
      .lean();

    const total = await Notification.countDocuments(query);
    const unreadCount = await Notification.countDocuments({ userId, isRead: false });

    res.json({
      success: true,
      notifications,
      unreadCount,
      pagination: {
        total,
        totalPages: Math.ceil(total / limitNum),
        currentPage: pageNum,
        limit: limitNum
      }
    });

  } catch (err) {
    console.error('[NOTIFICATION] Get notifications error:', err);
    res.status(500).json({ 
      success: false,
      msg: 'Failed to fetch notifications',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
};

/**
 * Mark notification as read
 */
exports.markAsRead = async (req, res) => {
  try {
    const { id } = req.params;
    
    const notification = await Notification.findOneAndUpdate(
      { _id: id, userId: req.user.id },
      { isRead: true, readAt: new Date() },
      { new: true }
    );
    
    if (!notification) {
      return res.status(404).json({ 
        success: false,
        msg: 'Notification not found' 
      });
    }
    
    res.json({
      success: true,
      notification
    });

  } catch (err) {
    console.error('[NOTIFICATION] Mark as read error:', err);
    res.status(500).json({ 
      success: false,
      msg: 'Failed to mark notification as read',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
};

/**
 * Mark all notifications as read
 */
exports.markAllAsRead = async (req, res) => {
  try {
    const result = await Notification.updateMany(
      { userId: req.user.id, isRead: false },
      { isRead: true, readAt: new Date() }
    );
    
    console.log(`[NOTIFICATION] Marked ${result.modifiedCount} notifications as read for user ${req.user.id}`);
    
    res.json({
      success: true,
      msg: 'All notifications marked as read',
      updated: result.modifiedCount
    });

  } catch (err) {
    console.error('[NOTIFICATION] Mark all as read error:', err);
    res.status(500).json({ 
      success: false,
      msg: 'Failed to mark all notifications as read',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
};

/**
 * Delete notification
 */
exports.deleteNotification = async (req, res) => {
  try {
    const { id } = req.params;
    
    const notification = await Notification.findOneAndDelete({
      _id: id,
      userId: req.user.id
    });
    
    if (!notification) {
      return res.status(404).json({ 
        success: false,
        msg: 'Notification not found' 
      });
    }
    
    res.json({
      success: true,
      msg: 'Notification deleted'
    });

  } catch (err) {
    console.error('[NOTIFICATION] Delete error:', err);
    res.status(500).json({ 
      success: false,
      msg: 'Failed to delete notification',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
};

/**
 * Get unread notification count
 */
exports.getUnreadCount = async (req, res) => {
  try {
    const count = await Notification.countDocuments({
      userId: req.user.id,
      isRead: false
    });
    
    res.json({
      success: true,
      count
    });

  } catch (err) {
    console.error('[NOTIFICATION] Get unread count error:', err);
    res.status(500).json({ 
      success: false,
      msg: 'Failed to get unread count',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
};

/**
 * Delete all read notifications
 */
exports.deleteReadNotifications = async (req, res) => {
  try {
    const result = await Notification.deleteMany({
      userId: req.user.id,
      isRead: true
    });
    
    console.log(`[NOTIFICATION] Deleted ${result.deletedCount} read notifications for user ${req.user.id}`);
    
    res.json({
      success: true,
      msg: 'Read notifications deleted',
      deleted: result.deletedCount
    });

  } catch (err) {
    console.error('[NOTIFICATION] Delete read notifications error:', err);
    res.status(500).json({ 
      success: false,
      msg: 'Failed to delete read notifications',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
};

module.exports = exports;