const express = require('express');
const router = express.Router();
const authController = require('../controllers/authControllers');
const { authMiddleware } = require('../middleware/authMiddleware');
const { requireAdmin } = require('../middleware/roleMiddleware');

/**
 * Public Routes
 */
router.post('/register', authController.register);
// Alias for signup to match external clients
router.post('/signup', authController.register);
router.post('/login', authController.login);
router.post('/refresh', authController.refreshToken);

// Admin-only: create user (allows admin to supply userCode)
router.post('/users', authMiddleware, requireAdmin, authController.register);

/**
 * Protected Routes
 */
router.post('/logout', authMiddleware, authController.logout);
router.get('/profile', authMiddleware, authController.getProfile);
router.put('/profile', authMiddleware, authController.updateProfile);
router.get('/users', authMiddleware, authController.getAllUsers);
// User search (must be declared before '/users/:id')
router.get('/users/search', authMiddleware, authController.searchUsers);
router.get('/users/:id', authMiddleware, authController.getUserById);
router.put('/users/:id/role', authMiddleware, authController.updateUserRole);

module.exports = router;