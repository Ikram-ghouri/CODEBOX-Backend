const ProductBacklog = require('../models/productBacklog');
const Project = require('../models/project');
const { body, validationResult } = require('express-validator');
const mongoose = require('mongoose');

// Normalize a ref or id-like value to string id
const asId = (v) => (v && v._id) ? v._id.toString() : (v ? v.toString() : undefined);

/**
 * Get all product backlog items for a project
 */
exports.getProductBacklogs = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { status, priority, page = 1, limit = 50 } = req.query;

    // Validate project ID
    if (!projectId) {
      return res.status(400).json({
        success: false,
        msg: 'Project ID is required'
      });
    }

    if (!mongoose.Types.ObjectId.isValid(projectId)) {
      return res.status(400).json({
        success: false,
        msg: 'Invalid project ID'
      });
    }

    // Verify project exists
    const project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({
        success: false,
        msg: 'Project not found'
      });
    }

    // Check user access
    const userId = req.user.id?.toString();
    const isLeader = (project.admin && asId(project.admin) === userId) ||
                     (project.teamLead && asId(project.teamLead) === userId) ||
                     (project.createdBy && asId(project.createdBy) === userId) ||
                     (project.owner && asId(project.owner) === userId);
    const inTeam = (Array.isArray(project.team) && project.team.some(member => {
      const uid = (member && (member.user || member))?.toString();
      return uid === userId;
    }));
    const hasAccess = isLeader || inTeam;

    if (!hasAccess && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        msg: 'Access denied to this project'
      });
    }

    const query = { project: projectId };
    if (status) query.status = status;
    // priority in model is a string enum: critical|high|medium|low
    if (priority && ['critical','high','medium','low'].includes(String(priority))) {
      query.priority = String(priority);
    }

    const pageNum = parseInt(page);
    const limitNum = Math.min(parseInt(limit), 100);

    const productBacklogs = await ProductBacklog.find(query)
      .sort({ priority: 1, createdAt: -1 })
      .limit(limitNum)
      .skip((pageNum - 1) * limitNum)
      .lean();

    const total = await ProductBacklog.countDocuments(query);

    res.json({
      success: true,
      productBacklogs,
      count: productBacklogs.length,
      pagination: {
        total,
        totalPages: Math.ceil(total / limitNum),
        currentPage: pageNum,
        limit: limitNum
      }
    });

  } catch (error) {
    console.error('[BACKLOG] Get error:', error);
    res.status(500).json({
      success: false,
      msg: 'Failed to fetch product backlog items',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Create a new product backlog item
 */
exports.createProductBacklog = [
  body('title')
    .trim()
    .notEmpty().withMessage('Title is required')
    .isLength({ min: 3, max: 200 }).withMessage('Title must be between 3 and 200 characters'),
  
  body('description')
    .optional()
    .trim()
    .isLength({ max: 2000 }).withMessage('Description must not exceed 2000 characters'),
  
  // Accept string enum (critical|high|medium|low). Backward-compat: numbers 1..4 will be mapped.
  body('priority')
    .optional()
    .customSanitizer(v => (typeof v === 'string' ? v.toLowerCase() : v))
    .custom((val) => {
      if (val === undefined || val === null || val === '') return true;
      const s = String(val).toLowerCase();
      if (['critical','high','medium','low'].includes(s)) return true;
      const num = parseInt(val, 10);
      return [1,2,3,4].includes(num);
    }).withMessage('Priority must be one of critical|high|medium|low (or 1..4)'),
  
  body('status')
    .optional()
    .customSanitizer(v => (typeof v === 'string' ? v.toLowerCase() : v))
    .isIn(['pending', 'ready', 'in-progress', 'completed', 'cancelled', 'blocked']).withMessage('Invalid status'),

  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ 
          success: false,
          errors: errors.array() 
        });
      }

      const { projectId } = req.params;
      const rawPriority = req.body.priority;
      const { title, description } = req.body;
      const status = (req.body.status ? String(req.body.status).toLowerCase() : 'pending');
      // Map numeric priority to enum string if needed
      const priorityMap = { 1: 'critical', 2: 'high', 3: 'medium', 4: 'low' };
      const rawP = (rawPriority !== undefined && rawPriority !== null) ? String(rawPriority).toLowerCase() : undefined;
      const priority = rawP && ['critical','high','medium','low'].includes(rawP)
        ? rawP
        : priorityMap[parseInt(rawPriority || '3', 10)] || 'medium';

      // Validate project ID
      if (!mongoose.Types.ObjectId.isValid(projectId)) {
        return res.status(400).json({ 
          success: false,
          msg: 'Invalid project ID' 
        });
      }

      // Verify project exists
      const project = await Project.findById(projectId);
      if (!project) {
        return res.status(404).json({ 
          success: false,
          msg: 'Project not found' 
        });
      }

      // Check user access
      const userId = req.user.id?.toString();
      const isLeader2 = (project.admin && asId(project.admin) === userId) ||
                        (project.teamLead && asId(project.teamLead) === userId) ||
                        (project.createdBy && asId(project.createdBy) === userId) ||
                        (project.owner && asId(project.owner) === userId);
      const inTeam2 = (Array.isArray(project.team) && project.team.some(member => {
        const uid = (member && (member.user || member))?.toString();
        return uid === userId;
      }));
      const hasAccess = isLeader2 || inTeam2;
      
      if (!hasAccess && req.user.role !== 'admin') {
        return res.status(403).json({ 
          success: false,
          msg: 'Access denied to this project' 
        });
      }

      const productBacklog = await ProductBacklog.create({
        title,
        description,
        priority,
        status,
        project: projectId,
        createdBy: userId
      });

      console.log(`[BACKLOG] Created: ${productBacklog.title} in project ${projectId}`);

      res.status(201).json({
        success: true,
        productBacklog
      });

    } catch (error) {
      console.error('[BACKLOG] Create error:', error);
      res.status(500).json({ 
        success: false,
        msg: 'Failed to create product backlog item',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }
];

/**
 * Update a product backlog item
 */
exports.updateProductBacklog = [
  body('title')
    .optional()
    .trim()
    .notEmpty().withMessage('Title cannot be empty')
    .isLength({ min: 3, max: 200 }).withMessage('Title must be between 3 and 200 characters'),
  
  body('description')
    .optional()
    .trim()
    .isLength({ max: 2000 }).withMessage('Description must not exceed 2000 characters'),
  
  body('priority')
    .optional()
    .customSanitizer(v => (typeof v === 'string' ? v.toLowerCase() : v))
    .custom((val) => {
      if (val === undefined || val === null || val === '') return true;
      const s = String(val).toLowerCase();
      if (['critical','high','medium','low'].includes(s)) return true;
      const num = parseInt(val, 10);
      return [1,2,3,4].includes(num);
    }).withMessage('Priority must be one of critical|high|medium|low (or 1..4)'),
  
  body('status')
    .optional()
    .customSanitizer(v => (typeof v === 'string' ? v.toLowerCase() : v))
    .isIn(['pending', 'ready', 'in-progress', 'completed', 'cancelled', 'blocked']).withMessage('Invalid status'),

  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ 
          success: false,
          errors: errors.array() 
        });
      }

      const { productBacklogId } = req.params;
  const { title, description } = req.body;
  const status = req.body.status ? String(req.body.status).toLowerCase() : undefined;
  const rawPriority = req.body.priority;

      // Validate backlog ID
      if (!mongoose.Types.ObjectId.isValid(productBacklogId)) {
        return res.status(400).json({ 
          success: false,
          msg: 'Invalid product backlog ID' 
        });
      }

      // Find backlog item
      const backlogItem = await ProductBacklog.findById(productBacklogId);
      if (!backlogItem) {
        return res.status(404).json({ 
          success: false,
          msg: 'Product backlog item not found' 
        });
      }

      // Verify project exists and check access
      const project = await Project.findById(backlogItem.project);
      if (!project) {
        return res.status(404).json({ 
          success: false,
          msg: 'Associated project not found' 
        });
      }

      const userId = req.user.id?.toString();
      const isLeader3 = (project.admin && asId(project.admin) === userId) ||
                        (project.teamLead && asId(project.teamLead) === userId) ||
                        (project.createdBy && asId(project.createdBy) === userId) ||
                        (project.owner && asId(project.owner) === userId);
      const inTeam3 = (Array.isArray(project.team) && project.team.some(member => {
        const uid = (member && (member.user || member))?.toString();
        return uid === userId;
      }));
      const hasAccess = isLeader3 || inTeam3;
      
      if (!hasAccess && req.user.role !== 'admin') {
        return res.status(403).json({ 
          success: false,
          msg: 'Access denied to this project' 
        });
      }

      const updateData = {};
      if (title) updateData.title = title;
      if (description !== undefined) updateData.description = description;
      if (rawPriority !== undefined) {
        const priorityMap2 = { 1: 'critical', 2: 'high', 3: 'medium', 4: 'low' };
        updateData.priority = ['critical','high','medium','low'].includes(String(rawPriority))
          ? String(rawPriority)
          : priorityMap2[parseInt(rawPriority, 10)] || 'medium';
      }
  if (status) updateData.status = status;

      const productBacklog = await ProductBacklog.findByIdAndUpdate(
        productBacklogId,
        updateData,
        { new: true, runValidators: true }
      );

      console.log(`[BACKLOG] Updated: ${productBacklog.title}`);

      res.json({
        success: true,
        productBacklog
      });

    } catch (error) {
      console.error('[BACKLOG] Update error:', error);
      res.status(500).json({ 
        success: false,
        msg: 'Failed to update product backlog item',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }
];

/**
 * Delete a product backlog item
 */
exports.deleteProductBacklog = async (req, res) => {
  try {
    const { productBacklogId } = req.params;

    // Validate backlog ID
    if (!mongoose.Types.ObjectId.isValid(productBacklogId)) {
      return res.status(400).json({ 
        success: false,
        msg: 'Invalid product backlog ID' 
      });
    }

    // Find backlog item
    const backlogItem = await ProductBacklog.findById(productBacklogId);
    if (!backlogItem) {
      return res.status(404).json({ 
        success: false,
        msg: 'Product backlog item not found' 
      });
    }

    // Verify project exists and check access
    const project = await Project.findById(backlogItem.project);
    if (!project) {
      return res.status(404).json({ 
        success: false,
        msg: 'Associated project not found' 
      });
    }

    const userId = req.user.id?.toString();
    const isLeader4 = (project.admin && asId(project.admin) === userId) ||
                      (project.teamLead && asId(project.teamLead) === userId) ||
                      (project.createdBy && asId(project.createdBy) === userId) ||
                      (project.owner && asId(project.owner) === userId);
    const inTeam4 = (Array.isArray(project.team) && project.team.some(member => {
      const uid = (member && (member.user || member))?.toString();
      return uid === userId;
    }));
    const hasAccess = isLeader4 || inTeam4;
    
    if (!hasAccess && req.user.role !== 'admin') {
      return res.status(403).json({ 
        success: false,
        msg: 'Access denied to this project' 
      });
    }

    await ProductBacklog.findByIdAndDelete(productBacklogId);

    console.log(`[BACKLOG] Deleted: ${backlogItem.title}`);
    
    res.json({
      success: true,
      msg: 'Product backlog item deleted'
    });

  } catch (error) {
    console.error('[BACKLOG] Delete error:', error);
    res.status(500).json({ 
      success: false,
      msg: 'Failed to delete product backlog item',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Reorder product backlog items
 */
exports.reorderProductBacklog = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { items } = req.body; // Array of { id, priority }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ 
        success: false,
        msg: 'Items array is required' 
      });
    }

    // Validate project ID
    if (!mongoose.Types.ObjectId.isValid(projectId)) {
      return res.status(400).json({ 
        success: false,
        msg: 'Invalid project ID' 
      });
    }

    // Verify project exists and check access
    const project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({ 
        success: false,
        msg: 'Project not found' 
      });
    }

    const userId = req.user.id?.toString();
    const hasAccess = project.owner?.toString() === userId || 
                      (Array.isArray(project.team) && project.team.some(member => {
                        const uid = (member && (member.user || member))?.toString();
                        return uid === userId;
                      }));
    
    if (!hasAccess && req.user.role !== 'admin') {
      return res.status(403).json({ 
        success: false,
        msg: 'Access denied to this project' 
      });
    }

    // Update priorities
    const updatePromises = items.map(item => 
      ProductBacklog.findOneAndUpdate(
        { _id: item.id, project: projectId },
        { priority: item.priority },
        { new: true }
      )
    );

    await Promise.all(updatePromises);

    console.log(`[BACKLOG] Reordered ${items.length} items in project ${projectId}`);

    res.json({
      success: true,
      msg: 'Product backlog items reordered successfully',
      updated: items.length
    });

  } catch (error) {
    console.error('[BACKLOG] Reorder error:', error);
    res.status(500).json({
      success: false,
      msg: 'Failed to reorder product backlog items',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};


exports.moveToSprint = async (req, res) => {
  try {
    const { projectId, productBacklogId } = req.params;
    const { sprintId } = req.body;
  
    if (!mongoose.Types.ObjectId.isValid(projectId) || !mongoose.Types.ObjectId.isValid(productBacklogId)) {
      return res.status(400).json({ success: false, msg: 'Invalid IDs provided' });
    }

    const backlogItem = await ProductBacklog.findById(productBacklogId);
    if (!backlogItem) {
      return res.status(404).json({ success: false, msg: 'Backlog item not found' });
    }

    if (backlogItem.project.toString() !== projectId.toString()) {
      return res.status(400).json({ success: false, msg: 'Backlog item does not belong to the provided project' });
    }

    // Verify project and user access
    const project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({ success: false, msg: 'Project not found' });
    }

    const userId = req.user.id?.toString();
    const isLeader5 = (project.admin && asId(project.admin) === userId) ||
                      (project.teamLead && asId(project.teamLead) === userId) ||
                      (project.createdBy && asId(project.createdBy) === userId) ||
                      (project.owner && asId(project.owner) === userId);
    const inTeam5 = (Array.isArray(project.team) && project.team.some(member => {
      const uid = (member && (member.user || member))?.toString();
      return uid === userId;
    }));
    const hasAccess = isLeader5 || inTeam5;
    if (!hasAccess && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, msg: 'Access denied to this project' });
    }

    const Sprint = require('../models/sprint');

    // If sprintId is provided, validate it and add to sprint
    if (sprintId) {
      if (!mongoose.Types.ObjectId.isValid(sprintId)) {
        return res.status(400).json({ success: false, msg: 'Invalid sprint ID' });
      }

      const sprint = await Sprint.findById(sprintId);
      if (!sprint) {
        return res.status(404).json({ success: false, msg: 'Sprint not found' });
      }

      if (sprint.project.toString() !== projectId.toString()) {
        return res.status(400).json({ success: false, msg: 'Sprint does not belong to the provided project' });
      }

      // Assign
      backlogItem.sprint = sprint._id;
      backlogItem.status = 'ready';
      await backlogItem.save();

      // Add to sprint if not present
      if (!sprint.productBacklogItems.map(String).includes(backlogItem._id.toString())) {
        sprint.productBacklogItems.push(backlogItem._id);
        await sprint.save();
      }

      // Optionally update sprint metrics
      try { await sprint.updateMetrics(); } catch (e) { /* non-fatal */ }

      return res.json({ success: true, productBacklog: backlogItem });
    }

    // Unassign from sprint (move back to backlog)
    const prevSprintId = backlogItem.sprint;
    backlogItem.sprint = undefined;
    backlogItem.status = 'pending';
    await backlogItem.save();

    if (prevSprintId) {
      const prevSprint = await Sprint.findById(prevSprintId);
      if (prevSprint) {
        prevSprint.productBacklogItems = prevSprint.productBacklogItems.filter(i => i.toString() !== backlogItem._id.toString());
        await prevSprint.save();
        try { await prevSprint.updateMetrics(); } catch (e) { /* non-fatal */ }
      }
    }

    res.json({ success: true, productBacklog: backlogItem });
  } catch (error) {
    console.error('[BACKLOG] moveToSprint error:', error);
    res.status(500).json({ success: false, msg: 'Failed to move backlog item to sprint', error: process.env.NODE_ENV === 'development' ? error.message : undefined });
  }
};

/**
 * Get all product backlog items across projects (admin / manager use)
 */
exports.getAllProductBacklogs = async (req, res) => {
  try {
    const { page = 1, limit = 100, status, priority, project } = req.query;
    const pageNum = Math.max(1, parseInt(page));
    const limitNum = Math.min(500, parseInt(limit));

    const query = { isArchived: false };
    if (status) {
      const s = String(status).toLowerCase();
      // Normalize common variants
      const statusMap = {
        inprogress: 'in-progress',
        'in-progress': 'in-progress',
        pending: 'pending',
        ready: 'ready',
        completed: 'completed',
        cancelled: 'cancelled',
        canceled: 'cancelled',
        blocked: 'blocked'
      };
      if (statusMap[s]) query.status = statusMap[s];
    }
    if (priority) {
      const p = String(priority).toLowerCase();
      const pMap = { '1': 'critical', '2': 'high', '3': 'medium', '4': 'low',
        critical: 'critical', high: 'high', medium: 'medium', low: 'low' };
      if (pMap[p]) query.priority = pMap[p];
    }
    if (project) query.project = project;

    const items = await ProductBacklog.find(query)
      .sort({ createdAt: -1 })
      .limit(limitNum)
      .skip((pageNum - 1) * limitNum)
      .populate('project', 'title')
      .populate('createdBy', 'name email');

    const total = await ProductBacklog.countDocuments(query);

    res.json({ success: true, items, total, page: pageNum, limit: limitNum });
  } catch (error) {
    console.error('[BACKLOG] getAllProductBacklogs error:', error);
    res.status(500).json({ success: false, msg: 'Failed to fetch product backlog items', error: process.env.NODE_ENV === 'development' ? error.message : undefined });
  }
};

/**
 * Create a global product backlog item (admin / manager use)
 */
exports.createGlobalProductBacklog = [
  body('title')
    .trim()
    .notEmpty().withMessage('Title is required')
    .isLength({ min: 3, max: 200 }).withMessage('Title must be between 3 and 200 characters'),

  body('description')
    .optional()
    .trim()
    .isLength({ max: 2000 }).withMessage('Description must not exceed 2000 characters'),

  body('priority')
    .optional()
    .isInt({ min: 1, max: 5 }).withMessage('Priority must be between 1 and 5'),

  body('status')
    .optional()
    .isIn(['pending', 'in-progress', 'completed', 'cancelled']).withMessage('Invalid status'),

  body('project')
    .isMongoId().withMessage('Valid project ID is required'),

  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          errors: errors.array()
        });
      }

      const { title, description, priority = 3, status = 'pending', project } = req.body;

      // Verify project exists
      const projectDoc = await Project.findById(project);
      if (!projectDoc) {
        return res.status(404).json({
          success: false,
          msg: 'Project not found'
        });
      }

      const productBacklog = await ProductBacklog.create({
        title,
        description,
        priority,
        status,
        project,
        createdBy: req.user.id
      });

      console.log(`[BACKLOG] Created global: ${productBacklog.title} in project ${project}`);

      res.status(201).json({
        success: true,
        productBacklog
      });

    } catch (error) {
      console.error('[BACKLOG] Create global error:', error);
      res.status(500).json({
        success: false,
        msg: 'Failed to create global product backlog item',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }
];

/**
 * Reorder product backlog items (drag and drop)
 */
exports.reorderProductBacklog = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { items } = req.body; // Array of { _id, order }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        msg: 'Items array is required'
      });
    }

    // Verify project access
    const project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({ success: false, msg: 'Project not found' });
    }

    const userId = req.user.id?.toString();
    const isLeader = (project.admin && asId(project.admin) === userId) ||
                     (project.teamLead && asId(project.teamLead) === userId) ||
                     (project.createdBy && asId(project.createdBy) === userId);
    if (!isLeader && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, msg: 'Only project leaders can reorder backlog' });
    }

    // Bulk update order
    const bulkOps = items.map(item => ({
      updateOne: {
        filter: { _id: item._id, project: projectId },
        update: { $set: { order: item.order } }
      }
    }));

    await ProductBacklog.bulkWrite(bulkOps);

    res.json({
      success: true,
      message: 'Backlog reordered successfully'
    });

  } catch (error) {
    console.error('[BACKLOG] Reorder error:', error);
    res.status(500).json({
      success: false,
      msg: 'Failed to reorder backlog items',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Bulk update product backlog items (priority, story points, tags)
 */
exports.bulkUpdateProductBacklog = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { itemIds, updates } = req.body; // itemIds: array of IDs, updates: { priority?, storyPoints?, tags? }

    if (!Array.isArray(itemIds) || itemIds.length === 0) {
      return res.status(400).json({
        success: false,
        msg: 'Item IDs array is required'
      });
    }

    if (!updates || typeof updates !== 'object') {
      return res.status(400).json({
        success: false,
        msg: 'Updates object is required'
      });
    }

    // Verify project access
    const project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({ success: false, msg: 'Project not found' });
    }

    const userId = req.user.id?.toString();
    const isLeader = (project.admin && asId(project.admin) === userId) ||
                     (project.teamLead && asId(project.teamLead) === userId) ||
                     (project.createdBy && asId(project.createdBy) === userId);
    if (!isLeader && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, msg: 'Only project leaders can bulk update backlog' });
    }

    // Validate updates
    const allowedFields = ['priority', 'storyPoints', 'tags', 'status', 'assignedTo'];
    const updateDoc = {};
    for (const [key, value] of Object.entries(updates)) {
      if (allowedFields.includes(key)) {
        updateDoc[key] = value;
      }
    }

    if (Object.keys(updateDoc).length === 0) {
      return res.status(400).json({
        success: false,
        msg: 'No valid update fields provided'
      });
    }

    // Bulk update
    const result = await ProductBacklog.updateMany(
      { _id: { $in: itemIds }, project: projectId },
      { $set: updateDoc }
    );

    res.json({
      success: true,
      message: 'Backlog items updated successfully',
      modifiedCount: result.modifiedCount
    });

  } catch (error) {
    console.error('[BACKLOG] Bulk update error:', error);
    res.status(500).json({
      success: false,
      msg: 'Failed to bulk update backlog items',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Update acceptance criteria for a backlog item
 */
exports.updateAcceptanceCriteria = async (req, res) => {
  try {
    const { productBacklogId } = req.params;
    const { acceptanceCriteria } = req.body; // Array of { description, isCompleted? }

    if (!Array.isArray(acceptanceCriteria)) {
      return res.status(400).json({
        success: false,
        msg: 'Acceptance criteria must be an array'
      });
    }

    const backlogItem = await ProductBacklog.findById(productBacklogId);
    if (!backlogItem) {
      return res.status(404).json({ success: false, msg: 'Backlog item not found' });
    }

    // Verify project access
    const project = await Project.findById(backlogItem.project);
    if (!project) {
      return res.status(404).json({ success: false, msg: 'Project not found' });
    }

    const userId = req.user.id?.toString();
    const isLeader = (project.admin && asId(project.admin) === userId) ||
                     (project.teamLead && asId(project.teamLead) === userId) ||
                     (project.createdBy && asId(project.createdBy) === userId);
    const inTeam = Array.isArray(project.team) && project.team.some(member => {
      const uid = (member && (member.user || member))?.toString();
      return uid === userId;
    });

    if (!isLeader && !inTeam && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, msg: 'Access denied' });
    }

    backlogItem.acceptanceCriteria = acceptanceCriteria.map(ac => ({
      description: ac.description,
      isCompleted: ac.isCompleted || false,
      completedAt: ac.isCompleted ? (ac.completedAt || new Date()) : undefined
    }));

    await backlogItem.save();

    res.json({
      success: true,
      message: 'Acceptance criteria updated successfully',
      acceptanceCriteria: backlogItem.acceptanceCriteria
    });

  } catch (error) {
    console.error('[BACKLOG] Update acceptance criteria error:', error);
    res.status(500).json({
      success: false,
      msg: 'Failed to update acceptance criteria',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

module.exports = {
  getProductBacklogs: exports.getProductBacklogs,
  createProductBacklog: exports.createProductBacklog,
  updateProductBacklog: exports.updateProductBacklog,
  deleteProductBacklog: exports.deleteProductBacklog,
  reorderProductBacklog: exports.reorderProductBacklog,
  bulkUpdateProductBacklog: exports.bulkUpdateProductBacklog,
  updateAcceptanceCriteria: exports.updateAcceptanceCriteria,
  moveToSprint: exports.moveToSprint,
  getAllProductBacklogs: exports.getAllProductBacklogs,
  createGlobalProductBacklog: exports.createGlobalProductBacklog
};
