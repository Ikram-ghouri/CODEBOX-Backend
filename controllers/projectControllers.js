const Project = require('../models/project');
const User = require('../models/user');

const { body, validationResult } = require('express-validator');
const { requireRole } = require('../middleware/roleMiddleware');

/**
 Get all projects owned by the authenticated user or where user is a team member
*/
exports.getProjects = async (req, res) => {
  try {
    console.log('🔍 Fetching projects for user:', req.user.id);
    console.log('🔍 User role:', req.user.role);

    const uid = req.user.id;
    // Query projects where the user is admin, teamLead, or part of team (subdocument shape)
    // Note: Removed legacy `{ team: uid }` condition because `team` is a subdocument array in the current schema
    // and querying it as a plain ObjectId causes Mongoose cast errors. If legacy data exists, migrate it to the
    // `{ user: ObjectId }` shape or use a dedicated migration script.
    const projects = await Project.find({
      $or: [
        { admin: uid },
        { teamLead: uid },
        { createdBy: uid },
        { 'team.user': uid }
      ]
    }).populate('team.user admin teamLead');

    console.log('✅ Found projects:', projects.length);
    console.log('📋 Projects data:', projects);

    res.status(200).json(projects);
  } catch (err) {
    console.error('❌ Error fetching projects:', err);
    console.error('❌ Error stack:', err.stack);
    res.status(500).json({
      status: 'error',
      message: 'Failed to fetch projects',
      error: err.message
    });
  }
};

/**
 * Get a single project by id (members only)
 */
exports.getProjectById = async (req, res) => {
  try {
    const { id } = req.params;
    const project = await Project.findById(id).populate('team.user admin teamLead');
    if (!project) {
      return res.status(404).json({ status: 'error', message: 'Project not found' });
    }

    // Double-check membership if middleware not applied
  const userIdStr = req.user.id.toString();
  const asId = (v) => (v && v._id) ? v._id.toString() : (v ? v.toString() : undefined);
  const isLeader = (project.admin && asId(project.admin) === userIdStr) ||
           (project.teamLead && asId(project.teamLead) === userIdStr) ||
           (project.createdBy && asId(project.createdBy) === userIdStr);
  // Support both team shapes: [{ user: ObjectId }] and [ObjectId]
  const inTeam = (project.team || []).some(t => {
    if (!t) return false;
    if (t.user) return asId(t.user) === userIdStr; // subdoc shape
    return asId(t) === userIdStr; // legacy plain ObjectId
  });
    const isMember = isLeader || inTeam || req.user.role === 'admin';
    if (!isMember) {
      return res.status(403).json({ status: 'error', message: 'Not authorized to view this project' });
    }

    res.json(project);
  } catch (err) {
    console.error('Error fetching project by id:', err);
    res.status(500).json({ status: 'error', message: 'Failed to fetch project' });
  }
};

/**
 * Create a new project
 * Validates input and creates project
 * Only Team Leads and Admins can create projects
 */
exports.createProject = async (req, res) => {
  try {
    const { title, description, team } = req.body;
    // Optional fields the client may provide
    const {
      status: bodyStatus,
      priority: bodyPriority,
      category: bodyCategory,
      tags: bodyTags,
      startDate: bodyStartDate,
      endDate: bodyEndDate,
      projectKey: bodyProjectKey,
      visibility: bodyVisibility
    } = req.body;

    // Enforce role-based access at controller level as a second line of defense
    const allowedRoles = ['scrum_master', 'team_lead'];
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        status: 'error',
        message: 'Only Scrum Master or Team Lead can create projects'
      });
    }

    // Basic validation
    if (!title || title.trim() === '') {
      return res.status(400).json({
        status: 'error',
        message: 'Title is required',
        errors: [{ msg: 'Title is required', param: 'title' }]
      });
    }

    if (!description || description.trim() === '') {
      return res.status(400).json({
        status: 'error',
        message: 'Description is required',
        errors: [{ msg: 'Description is required', param: 'description' }]
      });
    }

    // Validate team array if provided
    if (team && !Array.isArray(team)) {
      return res.status(400).json({
        status: 'error',
        message: 'Team must be an array of user IDs',
        errors: [{ msg: 'Team must be an array of user IDs', param: 'team' }]
      });
    }

    // Validate team members are valid MongoDB ObjectIds and not duplicates
    let formattedTeam = [];
    if (team && team.length > 0) {
      const uniqueTeam = [...new Set(team)]; // Remove duplicates

      // Validate each team member ID
      for (const memberId of uniqueTeam) {
        if (!memberId || !memberId.match(/^[0-9a-fA-F]{24}$/)) {
          return res.status(400).json({
            status: 'error',
            message: 'Invalid team member ID format',
            errors: [{ msg: 'Invalid team member ID format', param: 'team' }]
          });
        }

        // Check if user exists
        const userExists = await User.findById(memberId);
        if (!userExists) {
          return res.status(400).json({
            status: 'error',
            message: `Team member with ID ${memberId} does not exist`,
            errors: [{ msg: `Team member with ID ${memberId} does not exist`, param: 'team' }]
          });
        }

        // Don't add owner to team (handled by pre-save middleware)
        if (memberId === req.user.id) {
          continue;
        }

        formattedTeam.push({
          user: memberId,
          role: 'member',
          joinedAt: new Date(),
          permissions: {
            canEdit: true,
            canDelete: false,
            canInvite: false,
            canManageTasks: true,
            canManageSprints: false
          }
        });
      }
    }

    // Create project with formatted team and role-based leadership
    const projectData = {
      title: title.trim(),
      description: description.trim(),
      admin: req.user.role === 'admin' ? req.user.id : null,
      // user roles use snake_case (team_lead) in the User model and middleware
      teamLead: req.user.role === 'team_lead' ? req.user.id : null,
      team: formattedTeam,
      createdBy: req.user.id,
      createdByUserCode: (req.user.userCode || req.user.username || '').toLowerCase()
    };

    // Safely map optional fields if provided
    const allowedStatuses = ['planning', 'active', 'on-hold', 'completed', 'cancelled', 'archived'];
    if (bodyStatus) {
      const s = String(bodyStatus).toLowerCase();
      if (allowedStatuses.includes(s)) projectData.status = s;
    }

    const allowedPriorities = ['critical', 'high', 'medium', 'low'];
    if (bodyPriority) {
      const p = String(bodyPriority).toLowerCase();
      if (allowedPriorities.includes(p)) projectData.priority = p;
    }

    const allowedVisibilities = ['public', 'private', 'team'];
    if (bodyVisibility) {
      const v = String(bodyVisibility).toLowerCase();
      if (allowedVisibilities.includes(v)) projectData.visibility = v;
    }

    const allowedCategories = ['web', 'mobile', 'desktop', 'api', 'infrastructure', 'data', 'design', 'other'];
    if (bodyCategory) {
      const c = String(bodyCategory).toLowerCase();
      if (allowedCategories.includes(c)) projectData.category = c;
    }

    if (Array.isArray(bodyTags)) {
      projectData.tags = bodyTags.map(t => String(t).trim().toLowerCase()).filter(Boolean);
    }

    if (bodyStartDate) projectData.startDate = new Date(bodyStartDate);
    if (bodyEndDate) projectData.endDate = new Date(bodyEndDate);
    if (bodyProjectKey) projectData.projectKey = String(bodyProjectKey).toUpperCase().slice(0, 10);

    console.log(`[PROJECT_CREATE] User ${req.user.id} creating project as ${req.user.role}`);

    const project = await Project.create(projectData);

    console.log(`[PROJECT_CREATE] SUCCESS: Project created with ID ${project._id}`);

    // Populate team members and leadership for response
    await project.populate('team.user', 'name email avatar');
    await project.populate('admin', 'name email avatar');
    await project.populate('teamLead', 'name email avatar');

    res.status(201).json({
      status: 'success',
      data: project
    });

  } catch (err) {
    console.error('[PROJECT_CREATE] ERROR:', err);

    // Handle MongoDB validation errors
    if (err.name === 'ValidationError') {
      const errors = Object.values(err.errors).map(error => ({
        msg: error.message,
        param: error.path
      }));

      return res.status(400).json({
        status: 'error',
        message: 'Validation failed',
        errors
      });
    }

    // Handle duplicate key errors (e.g., projectKey)
    if (err.code === 11000) {
      return res.status(400).json({
        status: 'error',
        message: 'Project key already exists',
        errors: [{ msg: 'Project key must be unique', param: 'projectKey' }]
      });
    }

    res.status(500).json({
      status: 'error',
      message: 'Failed to create project',
      error: err.message
    });
  }
};


exports.updateProject = async (req, res) => {
  try {
    const { title, description, team } = req.body;
    const {
      status: bodyStatus,
      priority: bodyPriority,
      category: bodyCategory,
      tags: bodyTags,
      startDate: bodyStartDate,
      endDate: bodyEndDate,
      projectKey: bodyProjectKey,
      visibility: bodyVisibility
    } = req.body;
    
    const allowedRoles = ['scrum_master', 'team_lead'];
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ msg: 'Only Scrum Master or Team Lead can update projects' });
    }

    // Find project and check permissions
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ msg: 'Project not found' });
    }

    // Check if user has permission to update
    const isTeamLead = project.teamLead?.toString() === req.user.id;
    const isScrumMasterMember = Array.isArray(project.team) && project.team.some(t => t.user?.toString() === req.user.id);
    if (!(isTeamLead || (req.user.role === 'scrum_master' && isScrumMasterMember))) {
      return res.status(403).json({ msg: 'Not authorized to update this project' });
    }

    const updatePayload = { title, description, team };

    const allowedStatuses = ['planning', 'active', 'on-hold', 'completed', 'cancelled', 'archived'];
    if (bodyStatus) {
      const s = String(bodyStatus).toLowerCase();
      if (allowedStatuses.includes(s)) updatePayload.status = s;
    }

    const allowedPriorities = ['critical', 'high', 'medium', 'low'];
    if (bodyPriority) {
      const p = String(bodyPriority).toLowerCase();
      if (allowedPriorities.includes(p)) updatePayload.priority = p;
    }

    const allowedVisibilities = ['public', 'private', 'team'];
    if (bodyVisibility) {
      const v = String(bodyVisibility).toLowerCase();
      if (allowedVisibilities.includes(v)) updatePayload.visibility = v;
    }

    const allowedCategories = ['web', 'mobile', 'desktop', 'api', 'infrastructure', 'data', 'design', 'other'];
    if (bodyCategory) {
      const c = String(bodyCategory).toLowerCase();
      if (allowedCategories.includes(c)) updatePayload.category = c;
    }

    if (Array.isArray(bodyTags)) {
      updatePayload.tags = bodyTags.map(t => String(t).trim().toLowerCase()).filter(Boolean);
    }

    if (bodyStartDate) updatePayload.startDate = new Date(bodyStartDate);
    if (bodyEndDate) updatePayload.endDate = new Date(bodyEndDate);
    if (bodyProjectKey) updatePayload.projectKey = String(bodyProjectKey).toUpperCase().slice(0, 10);

    const updatedProject = await Project.findByIdAndUpdate(
      req.params.id,
      updatePayload,
      { new: true }
    ).populate('team.user admin teamLead');

    res.json(updatedProject);
  } catch (err) {
    console.error(err);
    res.status(500).json({ msg: 'Server error' });
  }
};


exports.deleteProject = async (req, res) => {
  try {
    // Role guard
    const allowedRoles = ['scrum_master', 'team_lead'];
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ msg: 'Only Scrum Master or Team Lead can delete projects' });
    }

    // Find project and check permissions
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ msg: 'Project not found' });
    }

    const isTeamLead = project.teamLead?.toString() === req.user.id;
    const isScrumMasterMember = Array.isArray(project.team) && project.team.some(t => t.user?.toString() === req.user.id);
    if (!(isTeamLead || (req.user.role === 'scrum_master' && isScrumMasterMember))) {
      return res.status(403).json({ msg: 'Not authorized to delete this project' });
    }

    await Project.findByIdAndDelete(req.params.id);
    res.json({ msg: 'Project deleted' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ msg: 'Server error' });
  }
};

/**
 * Add members to a project team (Team Lead or Scrum Master only)
 * Body: { members: [userId, ...] }
 */
exports.addProjectMembers = async (req, res) => {
  try {
    const { id } = req.params; // project id
    const { members } = req.body;

    // Role guard (must be able to manage project)
    const allowedRoles = ['scrum_master', 'team_lead'];
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ status: 'error', message: 'Only Scrum Master or Team Lead can add members' });
    }

    if (!Array.isArray(members) || members.length === 0) {
      return res.status(400).json({ status: 'error', message: 'members must be a non-empty array of user IDs' });
    }

    const project = await Project.findById(id);
    if (!project) return res.status(404).json({ status: 'error', message: 'Project not found' });

    // Ensure the actor is part of this project leadership/team
    const actorId = req.user.id.toString();
    const isLeader = [project.teamLead, project.admin, project.createdBy]
      .filter(Boolean)
      .map(x => x.toString())
      .includes(actorId);
    const inTeam = Array.isArray(project.team) && project.team.some(t => (t.user || t).toString() === actorId);
    if (!(isLeader || inTeam)) {
      return res.status(403).json({ status: 'error', message: 'Not authorized to modify this project' });
    }

    // Validate members and add missing ones
    const uniqueIds = [...new Set(members)].filter(Boolean);
    const invalid = uniqueIds.filter(id => !id.match(/^[0-9a-fA-F]{24}$/));
    if (invalid.length) {
      return res.status(400).json({ status: 'error', message: 'Invalid member ID format', details: { invalid } });
    }

    const foundUsers = await User.find({ _id: { $in: uniqueIds } }).select('_id');
    const foundSet = new Set(foundUsers.map(u => u._id.toString()));
    const missing = uniqueIds.filter(id => !foundSet.has(id));
    if (missing.length) {
      return res.status(400).json({ status: 'error', message: 'Some users not found', details: { missing } });
    }

    // Append new members
    const existingSet = new Set((project.team || []).map(m => (m.user || m).toString()));
    const toAdd = uniqueIds.filter(uid => !existingSet.has(uid) && ![project.teamLead, project.admin, project.createdBy].filter(Boolean).map(x => x.toString()).includes(uid));

    toAdd.forEach(uid => {
      project.team.push({ user: uid, role: 'member', joinedAt: new Date(), permissions: { canEdit: true, canManageTasks: true } });
    });

    await project.save();
    await project.populate('team.user admin teamLead');

    res.status(200).json({ status: 'success', data: project, added: toAdd.length });
  } catch (err) {
    console.error('[PROJECT_MEMBERS:add] error', err);
    res.status(500).json({ status: 'error', message: 'Failed to add members', error: err.message });
  }
};

/**
 * Remove a member from project team (Team Lead or Scrum Master only)
 */
exports.removeProjectMember = async (req, res) => {
  try {
    const { id, userId } = req.params; // project id and member id

    const allowedRoles = ['scrum_master', 'team_lead'];
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ status: 'error', message: 'Only Scrum Master or Team Lead can remove members' });
    }

    const project = await Project.findById(id);
    if (!project) return res.status(404).json({ status: 'error', message: 'Project not found' });

    const actorId = req.user.id.toString();
    const isLeader = [project.teamLead, project.admin, project.createdBy]
      .filter(Boolean)
      .map(x => x.toString())
      .includes(actorId);
    const inTeam = Array.isArray(project.team) && project.team.some(t => (t.user || t).toString() === actorId);
    if (!(isLeader || inTeam)) {
      return res.status(403).json({ status: 'error', message: 'Not authorized to modify this project' });
    }

    // Don't allow removing leaders
    const protectedIds = [project.teamLead, project.admin, project.createdBy].filter(Boolean).map(x => x.toString());
    if (protectedIds.includes(userId)) {
      return res.status(400).json({ status: 'error', message: 'Cannot remove project leaders' });
    }

    const before = project.team.length;
    project.team = (project.team || []).filter(m => (m.user || m).toString() !== userId);
    if (project.team.length === before) {
      return res.status(404).json({ status: 'error', message: 'Member not found in team' });
    }

    await project.save();
    await project.populate('team.user admin teamLead');
    res.json({ status: 'success', data: project });
  } catch (err) {
    console.error('[PROJECT_MEMBERS:remove] error', err);
    res.status(500).json({ status: 'error', message: 'Failed to remove member', error: err.message });
  }
};

