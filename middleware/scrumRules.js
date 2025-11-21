/**
 * Scrum Rules Enforcement Middleware
 * Implements core Scrum framework rules and constraints
 * Based on Scrum Primer v1.2
 */

const Project = require('../models/project');
const Sprint = require('../models/sprint');
const User = require('../models/user');

/**
 * SCRUM RULE: Team size should be 7±2 people (5-9 members)
 * Validates team size for Scrum compliance
 */
const validateTeamSize = (req, res, next) => {
  const MIN_TEAM_SIZE = 5;
  const MAX_TEAM_SIZE = 9;
  const OPTIMAL_TEAM_SIZE = 7;

  // Check if this is a team-related operation
  if (req.body.team || req.body.teamMembers) {
    const teamArray = req.body.team || req.body.teamMembers;
    const teamSize = Array.isArray(teamArray) ? teamArray.length : 0;

    // Add creator to team size count
    const totalTeamSize = teamSize + 1; // +1 for creator/owner

    if (totalTeamSize < MIN_TEAM_SIZE) {
      return res.status(400).json({
        status: 'error',
        message: `Scrum Team too small: ${totalTeamSize} members. Scrum requires 7±2 people (minimum ${MIN_TEAM_SIZE})`,
        scrumRule: 'TEAM_SIZE_MIN',
        recommendation: `Add ${MIN_TEAM_SIZE - totalTeamSize} more team member(s) to meet Scrum guidelines`,
        currentSize: totalTeamSize,
        requiredRange: `${MIN_TEAM_SIZE}-${MAX_TEAM_SIZE}`,
        optimal: OPTIMAL_TEAM_SIZE
      });
    }

    if (totalTeamSize > MAX_TEAM_SIZE) {
      return res.status(400).json({
        status: 'error',
        message: `Scrum Team too large: ${totalTeamSize} members. Scrum requires 7±2 people (maximum ${MAX_TEAM_SIZE})`,
        scrumRule: 'TEAM_SIZE_MAX',
        recommendation: 'Consider splitting into multiple Scrum Teams for better effectiveness',
        currentSize: totalTeamSize,
        requiredRange: `${MIN_TEAM_SIZE}-${MAX_TEAM_SIZE}`,
        optimal: OPTIMAL_TEAM_SIZE
      });
    }

    // Store validated team size for use in controller
    req.scrumValidation = {
      teamSize: totalTeamSize,
      isOptimal: totalTeamSize === OPTIMAL_TEAM_SIZE
    };
  }

  next();
};

/**
 * SCRUM RULE: Only ONE Product Owner per product
 * Prevents multiple Product Owners which violates Scrum framework
 */
const validateSingleProductOwner = async (req, res, next) => {
  try {
    // Check if adding/updating a product owner
    const newMemberRole = req.body.role;
    const projectId = req.params.projectId || req.body.projectId;

    if (newMemberRole === 'product-owner' && projectId) {
      const project = await Project.findById(projectId);
      
      if (!project) {
        return res.status(404).json({
          status: 'error',
          message: 'Project not found'
        });
      }

      // Check if a product owner already exists
      const existingPO = project.team.find(member => {
        return member.role === 'product-owner' || member.role === 'product_owner';
      });

      if (existingPO) {
        const poUser = await User.findById(existingPO.user);
        return res.status(400).json({
          status: 'error',
          message: 'Only ONE Product Owner allowed per product (Scrum framework rule)',
          scrumRule: 'SINGLE_PRODUCT_OWNER',
          currentProductOwner: {
            id: existingPO.user,
            name: poUser ? poUser.fullName : 'Unknown'
          },
          recommendation: 'Remove existing Product Owner first, or assign this person a different role'
        });
      }
    }

    next();
  } catch (error) {
    console.error('Error in validateSingleProductOwner:', error);
    next(error);
  }
};

/**
 * SCRUM RULE: Product Owner and Scrum Master cannot be the same person
 * Validates role conflict prevention
 */
const validateRoleConflict = async (req, res, next) => {
  try {
    const userId = req.body.userId || req.params.userId;
    const newRole = req.body.role;
    const projectId = req.params.projectId || req.body.projectId;

    if (!userId || !newRole || !projectId) {
      return next();
    }

    const project = await Project.findById(projectId);
    if (!project) {
      return next();
    }

    // Find user's current role in project
    const currentMember = project.team.find(m => m.user.toString() === userId);
    const currentRole = currentMember ? currentMember.role : null;

    // Check for Product Owner + Scrum Master conflict
    if (
      (currentRole === 'product-owner' && newRole === 'scrum-master') ||
      (currentRole === 'scrum-master' && newRole === 'product-owner') ||
      (currentRole === 'product_owner' && newRole === 'scrum_master') ||
      (currentRole === 'scrum_master' && newRole === 'product_owner')
    ) {
      return res.status(400).json({
        status: 'error',
        message: 'The same person cannot be both Product Owner and Scrum Master',
        scrumRule: 'NO_ROLE_CONFLICT',
        currentRole: currentRole,
        attemptedRole: newRole,
        reason: 'Scrum framework requires separation of these accountabilities to maintain checks and balances'
      });
    }

    next();
  } catch (error) {
    console.error('Error in validateRoleConflict:', error);
    next(error);
  }
};

/**
 * SCRUM RULE: Sprint Backlog is locked once Sprint starts
 * Prevents adding/removing work mid-Sprint
 */
const validateSprintLock = async (req, res, next) => {
  try {
    const sprintId = req.params.sprintId || req.body.sprintId;
    
    if (!sprintId) {
      return next();
    }

    const sprint = await Sprint.findById(sprintId);
    
    if (!sprint) {
      return res.status(404).json({
        status: 'error',
        message: 'Sprint not found'
      });
    }

    // Check if trying to add/remove tasks from active sprint
    const isAddingTask = req.body.taskId || req.body.tasks || req.body.addTask;
    const isRemovingTask = req.body.removeTask || req.method === 'DELETE';
    
    if (sprint.status === 'active' && (isAddingTask || isRemovingTask)) {
      return res.status(400).json({
        status: 'error',
        message: 'Cannot modify Sprint Backlog once Sprint has started',
        scrumRule: 'SPRINT_BACKLOG_LOCKED',
        sprintStatus: sprint.status,
        sprintName: sprint.name,
        daysRemaining: sprint.daysRemaining || 'N/A',
        reason: 'Scrum protects team commitment and focus. Changes harm predictability.',
        recommendation: 'Add items to Product Backlog for next Sprint, or abort current Sprint if critical (rare)'
      });
    }

    next();
  } catch (error) {
    console.error('Error in validateSprintLock:', error);
    next(error);
  }
};

/**
 * SCRUM RULE: Sprint duration cannot be extended
 * Prevents changing Sprint end date after commitment
 */

const preventSprintExtension = async (req, res, next) => {
  try {
    // Quick check for explicit endDate/duration changes
    if (req.body.endDate || req.body.extendSprint || req.body.duration) {
      const isExtension = req.method === 'PATCH' || req.method === 'PUT';

      if (isExtension) {
        return res.status(400).json({
          status: 'error',
          message: 'Sprint duration cannot be extended (Scrum framework rule)',
          scrumRule: 'NO_SPRINT_EXTENSION',
          reason: 'Timeboxing is fundamental to Scrum. Teams learn by finishing on time.',
          recommendation: 'Complete what is possible by Sprint end. Incomplete items return to Product Backlog.'
        });
      }
    }

    // Additionally, disallow changing sprint goal once sprint is active
    const sprintId = req.params.sprintId || req.body.sprintId;
    if (sprintId && req.body.goal) {
      const sprint = await Sprint.findById(sprintId).select('status');
      if (sprint && sprint.status === 'active') {
        return res.status(400).json({
          status: 'error',
          message: 'Sprint goal cannot be changed once the sprint is active',
          scrumRule: 'NO_GOAL_CHANGE_DURING_SPRINT',
          sprintStatus: sprint.status,
          recommendation: 'Create a new backlog item for changes and address in the next Sprint.'
        });
      }
    }

    next();
  } catch (error) {
    console.error('Error in preventSprintExtension middleware:', error);
    next(error);
  }
};

/**
 * SCRUM RULE: Daily Scrum is for Development Team only
 * Restricts access to Daily Scrum events
 */
const validateDailyScrumAccess = (req, res, next) => {
  const allowedRoles = ['developer', 'scrum-master', 'scrum_master'];
  
  if (!allowedRoles.includes(req.user.role)) {
    return res.status(403).json({
      status: 'error',
      message: 'Daily Scrum is for Development Team only',
      scrumRule: 'DAILY_SCRUM_TEAM_ONLY',
      yourRole: req.user.role,
      allowedRoles: ['developer', 'scrum-master'],
      reason: 'Daily Scrum is for team self-organization, not status reporting to managers',
      alternative: 'Stakeholders and Product Owner can view Sprint progress via burndown charts'
    });
  }
  
  next();
};

/**
 * Validate Sprint Planning capacity
 * Warns if team is over-committing based on realistic capacity
 */
const validateSprintCapacity = async (req, res, next) => {
  try {
    const { teamSize, duration, committedPoints } = req.body;
    
    if (teamSize && duration && committedPoints) {
      // Scrum guideline: 4-6 hours of productive work per day
      const PRODUCTIVE_HOURS_PER_DAY = 5; // Conservative estimate
      const workDays = duration * 5; // Assuming 5-day work week
      
      const totalCapacityHours = teamSize * workDays * PRODUCTIVE_HOURS_PER_DAY;
      
      // Assuming 1 story point = ~4 hours (adjust based on team)
      const HOURS_PER_POINT = 4;
      const maxRecommendedPoints = Math.floor(totalCapacityHours / HOURS_PER_POINT);
      
      if (committedPoints > maxRecommendedPoints * 1.2) {
        // Warning, but allow (team autonomy)
        req.scrumWarning = {
          type: 'OVER_COMMITMENT',
          message: `Team may be over-committing: ${committedPoints} points vs recommended ${maxRecommendedPoints}`,
          committedPoints,
          recommendedPoints: maxRecommendedPoints,
          capacityHours: totalCapacityHours
        };
      }
    }
    
    next();
  } catch (error) {
    console.error('Error in validateSprintCapacity:', error);
    next(error);
  }
};

module.exports = {
  validateTeamSize,
  validateSingleProductOwner,
  validateRoleConflict,
  validateSprintLock,
  preventSprintExtension,
  validateDailyScrumAccess,
  validateSprintCapacity
};
