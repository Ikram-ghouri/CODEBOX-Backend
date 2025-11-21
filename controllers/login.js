const User = require('../models/user');

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Validate input
    if (!email || !password) {
      return res.status(400).json({
        status: 'error',
        message: 'Please provide email and password',
        errors: [{ msg: 'Email and password are required' }]
      });
    }

    // Find user by email and include password for comparison
    const user = await User.findOne({ email }).select('+password');

    if (!user) {
      return res.status(401).json({
        status: 'error',
        message: 'Invalid credentials',
        errors: [{ msg: 'Invalid email or password' }]
      });
    }

    // Check if password matches
    const isMatch = await user.comparePassword(password);

    if (!isMatch) {
      return res.status(401).json({
        status: 'error',
        message: 'Invalid credentials',
        errors: [{ msg: 'Invalid email or password' }]
      });
    }

    // Generate JWT token
    const token = user.generateAuthToken();

    // Return success with token and user info
    res.status(200).json({
      status: 'success',
      message: 'Login successful',
      data: {
        user: {
          id: user._id.toString(), // Plain string ID
          name: user.name,
          email: user.email,
          role: user.role,
          username: user.username
        },
        token
      }
    });

  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({
      status: 'error',
      message: 'Error logging in',
      error: err.message
    });
  }
};