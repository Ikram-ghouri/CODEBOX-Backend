const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const User = require('../models/user');

// Registration handler
exports.register = async (req, res) => {
  try {
    const { username, email, password, name, role = 'team_member' } = req.body;

    // Validate input
    if (!username || !email || !password || !name) {
      return res.status(400).json({
        status: 'error',
        message: 'Please provide all required fields',
        errors: [{ msg: 'All fields are required: username, email, password, name' }]
      });
    }

    // Check if user already exists
    const existingUser = await User.findOne({
      $or: [{ email }, { username }]
    });

    if (existingUser) {
      return res.status(400).json({
        status: 'error',
        message: 'User already exists',
        errors: [{ msg: 'Email or username is already registered' }]
      });
    }

    // Create new user
    const user = new User({
      username,
      email,
      password,  // Will be hashed by User model pre-save middleware
      name,
      role,
      status: 'active',
      createdAt: new Date()
    });

    await user.save();

    // Create JWT token
    const token = jwt.sign(
      { 
        user: {
          id: user._id.toString(), // Plain user ID
          name: user.name,
          role: user.role,
          email: user.email
        }
      },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRE || '24h' }
    );

    // Return success with token and user info
    res.status(201).json({
      status: 'success',
      message: 'User registered successfully',
      data: {
        user: {
          id: user._id.toString(), // Plain user ID
          name: user.name,
          email: user.email,
          role: user.role,
          username: user.username
        },
        token
      }
    });

  } catch (err) {
    console.error('Registration error:', err);
    res.status(500).json({
      status: 'error',
      message: 'Error registering user',
      error: err.message
    });
  }
};