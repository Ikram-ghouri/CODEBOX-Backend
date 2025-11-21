/**
 * Project Access Control Middleware
 * Handles role-based permissions for project operations
 */

const { ROLE_HIERARCHY } = require('./roleMiddleware');

// Define operation permissions
const OPERATION_PERMISSIONS = {
  // As per requirement: Only Scrum Master and Team Lead can create/update/delete
  CREATE_PROJECT: ['scrum_master', 'team_lead'],
  MANAGE_PROJECT: ['scrum_master', 'team_lead'],
  CREATE_SPRINT: ['scrum_master', 'team_lead'],
  MANAGE_SPRINT: ['scrum_master', 'team_lead'],
  CREATE_BACKLOG: ['product_owner', 'scrum_master', 'team_lead'],
  MANAGE_BACKLOG: ['product_owner', 'scrum_master', 'team_lead'],
};

/**
 * Check if user has permission for a specific operation
 */
const hasPermission = (userRole, operation) => {
  if (!OPERATION_PERMISSIONS[operation]) {
    return false;
  }
  return OPERATION_PERMISSIONS[operation].includes(userRole);
};

/**
 * Middleware to check operation permissions
 */
const checkOperationPermission = (operation) => {
  return (req, res, next) => {
    const userRole = req.user.role;

    if (!userRole || !hasPermission(userRole, operation)) {
      return res.status(403).json({
        status: 'error',
        message: 'You do not have permission to perform this operation'
      });
    }

    next();
  };
};

// Export middleware functions
module.exports = {
  checkOperationPermission,
  OPERATION_PERMISSIONS
};