/**
 * Role-based authorization middleware
 * Checks if user has required role(s) to access a resource
 */

const logger = console;
const { AuthorizationError } = require('./errorHandler');

// Define role hierarchy (higher number = more permissions)
const ROLE_HIERARCHY = {
  'guest': 0,
  'team_member': 1,
  'developer': 2,
  'tester': 2,
  'product_owner': 3,
  'scrum_master': 3,
  'team_lead': 4,
  'project_manager': 4,
  'admin': 5,
  'super_admin': 6
};

// Define role permissions
const ROLE_PERMISSIONS = {
  'guest': ['read:public'],
  'team_member': ['read:public', 'read:team', 'create:comment'],
  'developer': ['read:public', 'read:team', 'create:comment', 'update:task', 'create:task'],
  'tester': ['read:public', 'read:team', 'create:comment', 'update:task', 'create:bug'],
  'product_owner': ['read:public', 'read:team', 'create:comment', 'manage:backlog', 'create:story', 'prioritize:backlog'],
  'scrum_master': ['read:public', 'read:team', 'create:comment', 'update:task', 'create:task', 'manage:sprint', 'assign:task'],
  'team_lead': ['read:public', 'read:team', 'create:comment', 'update:task', 'create:task', 'manage:sprint', 'assign:task', 'manage:team', 'create:project'],
  'project_manager': ['read:public', 'read:team', 'create:comment', 'update:task', 'create:task', 'manage:sprint', 'assign:task', 'manage:team', 'create:project', 'manage:project'],
  'admin': ['*'], // All permissions
  'super_admin': ['*']
};

// Cache for role checks (improves performance)
const roleCache = new Map();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

/**
 * Clear role cache for a specific user
 */
const clearRoleCache = (userId) => {
  for (const [key] of roleCache.entries()) {
    if (key.startsWith(`${userId}:`)) {
      roleCache.delete(key);
    }
  }
};

/**
 * Get cached role check result
 */
const getCachedRoleCheck = (userId, requiredRoles) => {
  const cacheKey = `${userId}:${JSON.stringify(requiredRoles)}`;
  const cached = roleCache.get(cacheKey);
  
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.result;
  }
  
  return null;
};

/**
 * Set cached role check result
 */
const setCachedRoleCheck = (userId, requiredRoles, result) => {
  const cacheKey = `${userId}:${JSON.stringify(requiredRoles)}`;
  roleCache.set(cacheKey, {
    result,
    timestamp: Date.now()
  });
  
  // Cleanup old cache entries
  if (roleCache.size > 1000) {
    const now = Date.now();
    for (const [key, value] of roleCache.entries()) {
      if (now - value.timestamp > CACHE_TTL) {
        roleCache.delete(key);
      }
    }
  }
};

/**
 * Check if user has a specific permission
 */
const hasPermission = (userRole, permission) => {
  const permissions = ROLE_PERMISSIONS[userRole] || [];
  
  // Admin has all permissions
  if (permissions.includes('*')) {
    return true;
  }
  
  return permissions.includes(permission);
};

/**
 * Middleware to check if user has required role
 * @param {string|string[]} requiredRoles - Role(s) required to access the resource
 * @param {Object} options - Configuration options
 * @param {boolean} options.requireExact - If true, user must have exact role match
 * @param {boolean} options.requireAll - If true with array, user must have all roles
 * @param {Function} options.customCheck - Custom authorization logic
 */
const requireRole = (requiredRoles, options = {}) => {
  const {
    requireExact = false,
    requireAll = false,
    customCheck = null
  } = options;

  return async (req, res, next) => {
    try {
      // Ensure user is authenticated
      if (!req.user) {
        logger.warn('Authorization check failed: No user in request', {
          path: req.path,
          method: req.method,
          ip: req.ip
        });
        
        throw new AuthorizationError('Authentication required');
      }

      const userRole = req.user.role;
      const userId = req.user.id;

      logger.debug('Role authorization check', {
        userId,
        userRole,
        requiredRoles: JSON.stringify(requiredRoles),
        requireExact,
        requireAll,
        path: req.path,
        method: req.method
      });

      // Validate user role exists
      if (!userRole) {
        logger.error('User role not found', { userId, path: req.path });
        throw new AuthorizationError('User role not found');
      }

      // Check if user role is valid
      if (ROLE_HIERARCHY[userRole] === undefined) {
        logger.error('Invalid user role', { userId, userRole });
        throw new AuthorizationError('Invalid user role');
      }

      // Check cache
      const cachedResult = getCachedRoleCheck(userId, requiredRoles);
      if (cachedResult !== null) {
        if (cachedResult) {
          return next();
        } else {
          throw new AuthorizationError(`Access denied. Required role: ${Array.isArray(requiredRoles) ? requiredRoles.join(' or ') : requiredRoles}`);
        }
      }

      // Convert single role to array
      const roles = Array.isArray(requiredRoles) ? requiredRoles : [requiredRoles];

      // Validate required roles
      const invalidRoles = roles.filter(role => ROLE_HIERARCHY[role] === undefined);
      if (invalidRoles.length > 0) {
        logger.error('Invalid required roles specified', { invalidRoles });
        throw new Error('Invalid role configuration');
      }

      let hasAccess = false;

      if (requireExact) {
        // Exact role match required
        if (requireAll) {
          hasAccess = roles.every(role => role === userRole);
        } else {
          hasAccess = roles.includes(userRole);
        }
      } else {
        // Hierarchical check - user role must be >= required role
        const userLevel = ROLE_HIERARCHY[userRole];
        
        if (requireAll) {
          // User must meet or exceed all required roles
          hasAccess = roles.every(role => userLevel >= ROLE_HIERARCHY[role]);
        } else {
          // User must meet or exceed at least one required role
          const requiredLevel = Math.min(...roles.map(role => ROLE_HIERARCHY[role]));
          hasAccess = userLevel >= requiredLevel;
        }
      }

      // Custom authorization check
      if (hasAccess && customCheck) {
        try {
          hasAccess = await customCheck(req, userRole);
        } catch (error) {
          logger.error('Custom authorization check failed', {
            error: error.message,
            userId,
            path: req.path
          });
          hasAccess = false;
        }
      }

      // Cache the result
      setCachedRoleCheck(userId, requiredRoles, hasAccess);

      if (!hasAccess) {
        logger.warn('Authorization denied', {
          userId,
          userRole,
          requiredRoles: roles,
          requireExact,
          requireAll,
          userLevel: ROLE_HIERARCHY[userRole],
          path: req.path,
          method: req.method,
          ip: req.ip
        });

        // Log security event for repeated authorization failures
        const failureKey = `auth_failures:${userId}`;
        const failures = (roleCache.get(failureKey)?.count || 0) + 1;
        roleCache.set(failureKey, { count: failures, timestamp: Date.now() });

        if (failures > 5) {
          logger.logSecurity('Multiple Authorization Failures', {
            userId,
            userRole,
            failures,
            path: req.path
          });
        }

        throw new AuthorizationError(
          `Access denied. Required role: ${roles.join(' or ')}`
        );
      }

      logger.debug('Authorization successful', {
        userId,
        userRole,
        path: req.path
      });

      next();
    } catch (error) {
      if (error instanceof AuthorizationError) {
        return res.status(403).json({
          status: 'error',
          message: error.message,
          code: 'AUTHORIZATION_ERROR'
        });
      }

      logger.error('Role middleware error', {
        error: error.message,
        stack: error.stack,
        path: req.path
      });

      res.status(500).json({
        status: 'error',
        message: 'Authorization check failed',
        code: 'INTERNAL_ERROR'
      });
    }
  };
};

/**
 * Check if user has specific permission
 */
const requirePermission = (permission) => {
  return (req, res, next) => {
    try {
      if (!req.user || !req.user.role) {
        throw new AuthorizationError('Authentication required');
      }

      if (!hasPermission(req.user.role, permission)) {
        logger.warn('Permission denied', {
          userId: req.user.id,
          userRole: req.user.role,
          permission,
          path: req.path
        });

        throw new AuthorizationError(`Permission required: ${permission}`);
      }

      next();
    } catch (error) {
      if (error instanceof AuthorizationError) {
        return res.status(403).json({
          status: 'error',
          message: error.message,
          code: 'PERMISSION_DENIED'
        });
      }

      next(error);
    }
  };
};

/**
 * Check if user is Team Lead or higher
 */
const requireTeamLead = requireRole(['team_lead'], { requireExact: false });

/**
 * Check if user is Admin
 */
const requireAdmin = requireRole(['admin'], { requireExact: true });

/**
 * Check if user is Super Admin
 */
const requireSuperAdmin = requireRole(['super_admin'], { requireExact: true });

/**
 * Check if user can manage team (Team Lead, Project Manager, or Admin)
 */
const requireTeamManager = requireRole(['team_lead', 'project_manager', 'admin'], { requireExact: false });

/**
 * Check if user can assign tasks (Scrum Master or higher)
 */
const requireTaskAssigner = requireRole(['scrum_master'], { requireExact: false });

/**
 * Check if user can manage projects (Team Lead, Project Manager, or Admin)
 */
const requireProjectManager = requireRole(['team_lead', 'project_manager', 'admin'], { requireExact: false });

/**
 * Check if user can manage sprints (Scrum Master or higher)
 */
const requireSprintManager = requireRole(['scrum_master'], { requireExact: false });


const requireDeveloper = requireRole(['developer', 'tester'], { requireExact: false });


const requireTeamMemberOrHigher = requireRole(['team_member'], { requireExact: false });


const requireOwnerOrAdmin = (userIdGetter = (req) => req.params.userId || req.params.id) => {
  return (req, res, next) => {
    try {
      if (!req.user) {
        throw new AuthorizationError('Authentication required');
      }

      const resourceUserId = typeof userIdGetter === 'function' 
        ? userIdGetter(req) 
        : req.params[userIdGetter];
      
      const currentUserId = req.user.id.toString();
      const isAdmin = ROLE_HIERARCHY[req.user.role] >= ROLE_HIERARCHY['admin'];

      if (resourceUserId !== currentUserId && !isAdmin) {
        logger.warn('Ownership check failed', {
          currentUserId,
          resourceUserId,
          path: req.path,
          isAdmin
        });

        throw new AuthorizationError('You can only access your own resources');
      }

      next();
    } catch (error) {
      if (error instanceof AuthorizationError) {
        return res.status(403).json({
          status: 'error',
          message: error.message,
          code: 'OWNERSHIP_DENIED'
        });
      }

      next(error);
    }
  };
};

/**
 * Check if user is member of a specific project/team
 */
const requireProjectMember = (projectIdGetter = (req) => req.params.projectId) => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        throw new AuthorizationError('Authentication required');
      }

      // Admin bypass
      if (ROLE_HIERARCHY[req.user.role] >= ROLE_HIERARCHY['admin']) {
        return next();
      }

      // Allow async project id resolvers
      const projectId = typeof projectIdGetter === 'function'
        ? await projectIdGetter(req)
        : req.params[projectIdGetter];

      // Check if project exists and user is a member
      const Project = require('../models/project');
      const project = await Project.findById(projectId);

      if (!project) {
        return res.status(404).json({
          status: 'error',
          message: 'Project not found',
          code: 'PROJECT_NOT_FOUND'
        });
      }

      // Support different team shapes: array of ObjectIds or array of objects with { user }
      const userIdStr = req.user.id.toString();
      const asId = (v) => (v && v._id) ? v._id.toString() : (v ? v.toString() : undefined);
      const teamArr = Array.isArray(project.team) ? project.team : [];
      const isInTeam = teamArr.some(m => {
        if (!m) return false;
        // If stored as ObjectId
        if (typeof m === 'string' || (m && m._id && !m.user)) {
          return asId(m) === userIdStr;
        }
        // If stored as object with user field
        if (m.user) {
          return asId(m.user) === userIdStr;
        }
        return false;
      });

      const isLeader = (project.admin && asId(project.admin) === userIdStr) ||
                       (project.teamLead && asId(project.teamLead) === userIdStr) ||
                       (project.createdBy && asId(project.createdBy) === userIdStr);

      const isMember = isInTeam || isLeader;

      if (!isMember) {
        logger.warn('Project membership check failed', {
          userId: req.user.id,
          projectId,
          path: req.path
        });

        throw new AuthorizationError('You are not a member of this project');
      }

      // Attach project to request for use in route handlers
      req.project = project;
      next();
    } catch (error) {
      if (error instanceof AuthorizationError) {
        return res.status(403).json({
          status: 'error',
          message: error.message,
          code: 'PROJECT_ACCESS_DENIED'
        });
      }

      next(error);
    }
  };
};

/**
 * Combine multiple authorization checks with AND logic
 */
const requireAll = (...middlewares) => {
  return async (req, res, next) => {
    try {
      for (const middleware of middlewares) {
        await new Promise((resolve, reject) => {
          middleware(req, res, (err) => {
            if (err) reject(err);
            else resolve();
          });
        });
      }
      next();
    } catch (error) {
      next(error);
    }
  };
};

/**
 * Combine multiple authorization checks with OR logic
 */
const requireAny = (...middlewares) => {
  return async (req, res, next) => {
    let lastError = null;

    for (const middleware of middlewares) {
      try {
        await new Promise((resolve, reject) => {
          middleware(req, res, (err) => {
            if (err) reject(err);
            else resolve();
          });
        });
        return next(); // Success, continue
      } catch (error) {
        lastError = error;
        // Continue to next middleware
      }
    }

    // All checks failed
    next(lastError || new AuthorizationError('Authorization failed'));
  };
};

/**
 * Get user's effective permissions
 */
const getUserPermissions = (req, res) => {
  if (!req.user || !req.user.role) {
    return res.status(401).json({
      status: 'error',
      message: 'Not authenticated'
    });
  }

  res.json({
    status: 'success',
    data: {
      role: req.user.role,
      level: ROLE_HIERARCHY[req.user.role],
      permissions: ROLE_PERMISSIONS[req.user.role] || []
    }
  });
};

module.exports = {
  // Core functions
  requireRole,
  requirePermission,
  hasPermission,
  
  // Predefined role checks
  requireTeamLead,
  requireAdmin,
  requireSuperAdmin,
  requireTeamManager,
  requireTaskAssigner,
  requireProjectManager,
  requireSprintManager,
  requireDeveloper,
  requireTeamMemberOrHigher,
  
  // Resource-specific checks
  requireOwnerOrAdmin,
  requireProjectMember,
  
  // Combinators
  requireAll,
  requireAny,
  
  // Utilities
  getUserPermissions,
  clearRoleCache,
  
  // Constants
  ROLE_HIERARCHY,
  ROLE_PERMISSIONS
};