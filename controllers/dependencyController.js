const { Dependency, dependencyTypes, dependencyStatus, criticality, workItemTypes } = require('../models/dependency');
const Project = require('../models/project');
const Task = require('../models/task');
const Epic = require('../models/epic');
const Sprint = require('../models/sprint');
const { validationResult } = require('express-validator');

// Helper function to get work item details
const getWorkItemDetails = async (itemType, itemId) => {
  let model;
  switch (itemType) {
    case 'task':
      model = Task;
      break;
    case 'epic':
      model = Epic;
      break;
    case 'sprint':
      model = Sprint;
      break;
    case 'project':
      model = Project;
      break;
    default:
      throw new Error(`Unsupported work item type: ${itemType}`);
  }
  
  const item = await model.findById(itemId).populate('project');
  if (!item) {
    throw new Error(`${itemType} with ID ${itemId} not found`);
  }
  
  return {
    title: item.name || item.title,
    status: item.status,
    project: item.project || (itemType === 'project' ? item._id : null)
  };
};

// Get all dependencies with filtering and pagination
exports.getDependencies = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      project,
      status,
      type,
      criticality: criticalityFilter,
      itemType,
      itemId,
      includeResolved = false
    } = req.query;

    // Build query
    const query = {};
    
    if (project) {
      query.$or = [
        { 'source.project': project },
        { 'target.project': project }
      ];
    }
    
    if (status) {
      query.status = status;
    } else if (!includeResolved) {
      query.status = { $ne: dependencyStatus.RESOLVED };
    }
    
    if (type) {
      query.type = type;
    }
    
    if (criticalityFilter) {
      query.criticality = criticalityFilter;
    }
    
    if (itemType && itemId) {
      query.$or = [
        { 'source.itemType': itemType, 'source.itemId': itemId },
        { 'target.itemType': itemType, 'target.itemId': itemId }
      ];
    }

    // Execute query with pagination
    const skip = (page - 1) * limit;
    const dependencies = await Dependency.find(query)
      .populate('createdBy', 'name email')
      .populate('updatedBy', 'name email')
      .populate('verifiedBy', 'name email')
      .populate('mitigation.implementedBy', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await Dependency.countDocuments(query);

    res.json({
      success: true,
      data: {
        dependencies,
        pagination: {
          current: parseInt(page),
          pages: Math.ceil(total / limit),
          total,
          limit: parseInt(limit)
        }
      }
    });
  } catch (error) {
    console.error('Error fetching dependencies:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch dependencies',
      error: error.message
    });
  }
};

// Get dependency by ID
exports.getDependencyById = async (req, res) => {
  try {
    const dependency = await Dependency.findById(req.params.id)
      .populate('createdBy', 'name email')
      .populate('updatedBy', 'name email')
      .populate('verifiedBy', 'name email')
      .populate('mitigation.implementedBy', 'name email')
      .populate('notes.author', 'name email');

    if (!dependency) {
      return res.status(404).json({
        success: false,
        message: 'Dependency not found'
      });
    }

    res.json({
      success: true,
      data: dependency
    });
  } catch (error) {
    console.error('Error fetching dependency:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch dependency',
      error: error.message
    });
  }
};

// Create new dependency
exports.createDependency = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const {
      title,
      description,
      type,
      source,
      target,
      criticality: depCriticality,
      lag,
      leadTime,
      impactAssessment,
      tags,
      notes
    } = req.body;

    // Validate and get source item details
    const sourceDetails = await getWorkItemDetails(source.itemType, source.itemId);
    
    // Validate and get target item details
    const targetDetails = await getWorkItemDetails(target.itemType, target.itemId);

    // Check for existing dependency
    const existingDependency = await Dependency.findOne({
      'source.itemType': source.itemType,
      'source.itemId': source.itemId,
      'target.itemType': target.itemType,
      'target.itemId': target.itemId,
      status: { $ne: dependencyStatus.RESOLVED }
    });

    if (existingDependency) {
      return res.status(409).json({
        success: false,
        message: 'Dependency already exists between these items'
      });
    }

    // Create dependency
    const dependency = new Dependency({
      title,
      description,
      type: type || dependencyTypes.FINISH_TO_START,
      source: {
        itemType: source.itemType,
        itemId: source.itemId,
        itemTitle: sourceDetails.title,
        itemStatus: sourceDetails.status,
        project: sourceDetails.project
      },
      target: {
        itemType: target.itemType,
        itemId: target.itemId,
        itemTitle: targetDetails.title,
        itemStatus: targetDetails.status,
        project: targetDetails.project
      },
      criticality: depCriticality || criticality.MEDIUM,
      lag: lag || 0,
      leadTime: leadTime || 0,
      impactAssessment: impactAssessment || {},
      tags: tags || [],
      createdBy: req.user.id,
      detectionMethod: 'manual'
    });

    await dependency.save();

    // Check for circular dependencies
    const sourceProject = sourceDetails.project || source.itemId;
    const circles = await Dependency.detectCircularDependencies(sourceProject);
    if (circles.length > 0) {
      await dependency.addViolation('circular', 'Circular dependency detected', 'high');
    }

    // Add initial note if provided
    if (notes) {
      dependency.notes.push({
        author: req.user.id,
        content: notes
      });
      await dependency.save();
    }

    const populatedDependency = await Dependency.findById(dependency._id)
      .populate('createdBy', 'name email');

    res.status(201).json({
      success: true,
      message: 'Dependency created successfully',
      data: populatedDependency
    });
  } catch (error) {
    console.error('Error creating dependency:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create dependency',
      error: error.message
    });
  }
};

// Update dependency
exports.updateDependency = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const dependency = await Dependency.findById(req.params.id);
    if (!dependency) {
      return res.status(404).json({
        success: false,
        message: 'Dependency not found'
      });
    }

    const {
      title,
      description,
      type,
      criticality: depCriticality,
      lag,
      leadTime,
      impactAssessment,
      tags,
      status
    } = req.body;

    // Update fields
    if (title !== undefined) dependency.title = title;
    if (description !== undefined) dependency.description = description;
    if (type !== undefined) dependency.type = type;
    if (depCriticality !== undefined) dependency.criticality = depCriticality;
    if (lag !== undefined) dependency.lag = lag;
    if (leadTime !== undefined) dependency.leadTime = leadTime;
    if (impactAssessment !== undefined) dependency.impactAssessment = { ...dependency.impactAssessment, ...impactAssessment };
    if (tags !== undefined) dependency.tags = tags;
    if (status !== undefined) dependency.status = status;

    dependency.updatedBy = req.user.id;

    await dependency.save();

    const updatedDependency = await Dependency.findById(dependency._id)
      .populate('createdBy updatedBy', 'name email');

    res.json({
      success: true,
      message: 'Dependency updated successfully',
      data: updatedDependency
    });
  } catch (error) {
    console.error('Error updating dependency:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update dependency',
      error: error.message
    });
  }
};

// Delete dependency
exports.deleteDependency = async (req, res) => {
  try {
    const dependency = await Dependency.findById(req.params.id);
    if (!dependency) {
      return res.status(404).json({
        success: false,
        message: 'Dependency not found'
      });
    }

    await Dependency.findByIdAndDelete(req.params.id);

    res.json({
      success: true,
      message: 'Dependency deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting dependency:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete dependency',
      error: error.message
    });
  }
};

// Get dependencies for specific work item
exports.getWorkItemDependencies = async (req, res) => {
  try {
    const { itemType, itemId } = req.params;
    const { direction = 'both' } = req.query;

    let query;
    if (direction === 'incoming') {
      query = { 'target.itemType': itemType, 'target.itemId': itemId };
    } else if (direction === 'outgoing') {
      query = { 'source.itemType': itemType, 'source.itemId': itemId };
    } else {
      query = {
        $or: [
          { 'source.itemType': itemType, 'source.itemId': itemId },
          { 'target.itemType': itemType, 'target.itemId': itemId }
        ]
      };
    }

    const dependencies = await Dependency.find(query)
      .populate('createdBy', 'name email')
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      data: dependencies
    });
  } catch (error) {
    console.error('Error fetching work item dependencies:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch work item dependencies',
      error: error.message
    });
  }
};

// Get dependency graph for visualization
exports.getDependencyGraph = async (req, res) => {
  try {
    const { project } = req.params;
    const { depth = 3, itemType, itemId } = req.query;

    let dependencies;
    if (itemType && itemId) {
      // Get dependencies for specific item with depth limit
      dependencies = await getDependenciesWithDepth(itemType, itemId, parseInt(depth));
    } else {
      // Get all dependencies for project
      dependencies = await Dependency.findByProject(project, { status: dependencyStatus.ACTIVE });
    }

    // Build graph structure
    const nodes = new Map();
    const edges = [];

    dependencies.forEach(dep => {
      const sourceKey = `${dep.source.itemType}:${dep.source.itemId}`;
      const targetKey = `${dep.target.itemType}:${dep.target.itemId}`;

      // Add source node
      if (!nodes.has(sourceKey)) {
        nodes.set(sourceKey, {
          id: sourceKey,
          type: dep.source.itemType,
          itemId: dep.source.itemId,
          title: dep.source.itemTitle,
          status: dep.source.itemStatus,
          project: dep.source.project
        });
      }

      // Add target node
      if (!nodes.has(targetKey)) {
        nodes.set(targetKey, {
          id: targetKey,
          type: dep.target.itemType,
          itemId: dep.target.itemId,
          title: dep.target.itemTitle,
          status: dep.target.itemStatus,
          project: dep.target.project
        });
      }

      // Add edge
      edges.push({
        id: dep._id,
        source: sourceKey,
        target: targetKey,
        type: dep.type,
        criticality: dep.criticality,
        status: dep.status,
        riskScore: dep.riskScore,
        isViolated: dep.isViolated,
        isOverdue: dep.isOverdue
      });
    });

    res.json({
      success: true,
      data: {
        nodes: Array.from(nodes.values()),
        edges,
        metadata: {
          totalNodes: nodes.size,
          totalEdges: edges.length,
          criticalEdges: edges.filter(e => e.criticality === 'critical').length,
          violatedEdges: edges.filter(e => e.isViolated).length
        }
      }
    });
  } catch (error) {
    console.error('Error building dependency graph:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to build dependency graph',
      error: error.message
    });
  }
};

// Get critical path analysis
exports.getCriticalPath = async (req, res) => {
  try {
    const { project } = req.params;
    const { startType, startId, endType, endId } = req.query;

    if (!startType || !startId || !endType || !endId) {
      return res.status(400).json({
        success: false,
        message: 'Start and end items are required for critical path analysis'
      });
    }

    const criticalPath = await Dependency.getCriticalPath(project, startType, startId, endType, endId);

    res.json({
      success: true,
      data: criticalPath
    });
  } catch (error) {
    console.error('Error calculating critical path:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to calculate critical path',
      error: error.message
    });
  }
};

// Get impact analysis
exports.getImpactAnalysis = async (req, res) => {
  try {
    const { itemType, itemId } = req.params;
    const { changeType = 'delay' } = req.query;

    const impact = await Dependency.getImpactAnalysis(itemType, itemId, changeType);

    res.json({
      success: true,
      data: impact
    });
  } catch (error) {
    console.error('Error performing impact analysis:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to perform impact analysis',
      error: error.message
    });
  }
};

// Detect circular dependencies
exports.detectCircularDependencies = async (req, res) => {
  try {
    const { project } = req.params;

    const cycles = await Dependency.detectCircularDependencies(project);

    res.json({
      success: true,
      data: {
        cyclesDetected: cycles.length,
        cycles: cycles.map(cycle => ({
          path: cycle,
          severity: cycle.length > 5 ? 'high' : 'medium'
        }))
      }
    });
  } catch (error) {
    console.error('Error detecting circular dependencies:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to detect circular dependencies',
      error: error.message
    });
  }
};

// Get dependency health metrics
exports.getDependencyHealth = async (req, res) => {
  try {
    const { project } = req.params;

    const health = await Dependency.getDependencyHealth(project);

    res.json({
      success: true,
      data: health
    });
  } catch (error) {
    console.error('Error calculating dependency health:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to calculate dependency health',
      error: error.message
    });
  }
};

// Add violation to dependency
exports.addViolation = async (req, res) => {
  try {
    const { id } = req.params;
    const { type, description, severity = 'medium' } = req.body;

    const dependency = await Dependency.findById(id);
    if (!dependency) {
      return res.status(404).json({
        success: false,
        message: 'Dependency not found'
      });
    }

    await dependency.addViolation(type, description, severity);

    const updatedDependency = await Dependency.findById(id)
      .populate('createdBy updatedBy', 'name email');

    res.json({
      success: true,
      message: 'Violation added successfully',
      data: updatedDependency
    });
  } catch (error) {
    console.error('Error adding violation:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add violation',
      error: error.message
    });
  }
};

// Resolve violation
exports.resolveViolation = async (req, res) => {
  try {
    const { id, violationId } = req.params;

    const dependency = await Dependency.findById(id);
    if (!dependency) {
      return res.status(404).json({
        success: false,
        message: 'Dependency not found'
      });
    }

    await dependency.resolveViolation(violationId, req.user.id);

    const updatedDependency = await Dependency.findById(id)
      .populate('createdBy updatedBy', 'name email');

    res.json({
      success: true,
      message: 'Violation resolved successfully',
      data: updatedDependency
    });
  } catch (error) {
    console.error('Error resolving violation:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to resolve violation',
      error: error.message
    });
  }
};

// Apply mitigation strategy
exports.applyMitigation = async (req, res) => {
  try {
    const { id } = req.params;
    const { strategy, description } = req.body;

    const dependency = await Dependency.findById(id);
    if (!dependency) {
      return res.status(404).json({
        success: false,
        message: 'Dependency not found'
      });
    }

    await dependency.applyMitigation(strategy, description, req.user.id);

    const updatedDependency = await Dependency.findById(id)
      .populate('createdBy updatedBy mitigation.implementedBy', 'name email');

    res.json({
      success: true,
      message: 'Mitigation applied successfully',
      data: updatedDependency
    });
  } catch (error) {
    console.error('Error applying mitigation:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to apply mitigation',
      error: error.message
    });
  }
};

// Verify dependency
exports.verifyDependency = async (req, res) => {
  try {
    const { id } = req.params;

    const dependency = await Dependency.findById(id);
    if (!dependency) {
      return res.status(404).json({
        success: false,
        message: 'Dependency not found'
      });
    }

    await dependency.verify(req.user.id);

    const updatedDependency = await Dependency.findById(id)
      .populate('createdBy updatedBy verifiedBy', 'name email');

    res.json({
      success: true,
      message: 'Dependency verified successfully',
      data: updatedDependency
    });
  } catch (error) {
    console.error('Error verifying dependency:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to verify dependency',
      error: error.message
    });
  }
};

// Add note to dependency
exports.addNote = async (req, res) => {
  try {
    const { id } = req.params;
    const { content } = req.body;

    const dependency = await Dependency.findById(id);
    if (!dependency) {
      return res.status(404).json({
        success: false,
        message: 'Dependency not found'
      });
    }

    dependency.notes.push({
      author: req.user.id,
      content
    });

    await dependency.save();

    const updatedDependency = await Dependency.findById(id)
      .populate('notes.author', 'name email');

    res.json({
      success: true,
      message: 'Note added successfully',
      data: updatedDependency
    });
  } catch (error) {
    console.error('Error adding note:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add note',
      error: error.message
    });
  }
};

// Helper function to get dependencies with depth
async function getDependenciesWithDepth(itemType, itemId, maxDepth) {
  const visited = new Set();
  const dependencies = [];

  async function traverse(currentType, currentId, depth) {
    if (depth > maxDepth) return;
    
    const key = `${currentType}:${currentId}`;
    if (visited.has(key)) return;
    visited.add(key);

    const deps = await Dependency.findByWorkItem(currentType, currentId);
    dependencies.push(...deps);

    for (const dep of deps) {
      if (dep.source.itemType === currentType && dep.source.itemId.toString() === currentId) {
        await traverse(dep.target.itemType, dep.target.itemId, depth + 1);
      } else {
        await traverse(dep.source.itemType, dep.source.itemId, depth + 1);
      }
    }
  }

  await traverse(itemType, itemId, 0);
  return dependencies;
}

module.exports = exports;