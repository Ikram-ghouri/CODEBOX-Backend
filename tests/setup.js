const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const redis = require('redis');

// Set test environment
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret-key-for-testing-only';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-key-for-testing-only';
process.env.MONGODB_URI = 'mongodb://localhost:27017/codebox-test';
process.env.REDIS_URL = 'redis://localhost:6379/1';

let mongoServer;
let redisClient;

// Setup test database
beforeAll(async () => {
  // Start in-memory MongoDB
  mongoServer = await MongoMemoryServer.create();
  const mongoUri = mongoServer.getUri();
  
  // Connect to test database
  await mongoose.connect(mongoUri, {
    useNewUrlParser: true,
    useUnifiedTopology: true,
  });

  // Setup Redis for testing
  // Skip Redis during tests to avoid external dependency flakiness
  if (process.env.SKIP_REDIS !== 'false') {
    process.env.SKIP_REDIS = 'true';
  } else {
    try {
      redisClient = redis.createClient({
        url: process.env.REDIS_URL
      });
      await redisClient.connect();
    } catch (error) {
      console.warn('Redis not available for testing:', error?.message || 'unknown error');
    }
  }
});

// Cleanup after each test
afterEach(async () => {
  // Clear all collections
  const collections = mongoose.connection.collections;
  for (const key in collections) {
    const collection = collections[key];
    await collection.deleteMany({});
  }

  // Clear Redis cache
  if (redisClient) {
    try {
      await redisClient.flushDb();
    } catch (error) {
      console.warn('Redis flush failed:', error?.message || 'unknown error');
    }
  }
});

// Cleanup after all tests
afterAll(async () => {
  // Close database connections
  await mongoose.connection.dropDatabase();
  await mongoose.connection.close();
  
  if (mongoServer) {
    await mongoServer.stop();
  }

  if (redisClient) {
    await redisClient.quit();
  }
});

// Global test utilities
global.testUtils = {
  // Create test user
  createTestUser: async (userData = {}) => {
    const User = require('../models/user');
    const defaultUser = {
      name: 'Test User',
      email: 'test@example.com',
      password: 'password123',
      role: 'team_member',
      ...userData
    };
    // Ensure username exists to satisfy model requirement
    if (!defaultUser.username) {
      const base = (defaultUser.name || defaultUser.email || 'user').toString().toLowerCase();
      defaultUser.username = base.replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '').slice(0, 20) || 'user_' + Date.now().toString().slice(-6);
    }
    
    const user = new User(defaultUser);
    await user.save();
    return user;
  },

  // Create test project
  createTestProject: async (projectData = {}) => {
    const Project = require('../models/project');
    const defaultProject = {
      name: 'Test Project',
      description: 'Test project description',
      status: 'active',
      ...projectData
    };
    
    const project = new Project(defaultProject);
    await project.save();
    return project;
  },

  // Generate JWT token
  generateToken: (user) => {
    const jwt = require('jsonwebtoken');
    return jwt.sign(
      { user: { id: user._id, email: user.email, role: user.role } },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );
  },

  // Wait for async operations
  wait: (ms) => new Promise(resolve => setTimeout(resolve, ms)),

  // Mock external services
  mockOpenAI: () => {
    jest.mock('openai', () => ({
      OpenAI: jest.fn().mockImplementation(() => ({
        chat: {
          completions: {
            create: jest.fn().mockResolvedValue({
              choices: [{
                message: {
                  content: 'Mocked AI response'
                }
              }]
            })
          }
        }
      }))
    }));
  },

  // Mock email service
  mockEmailService: () => {
    jest.mock('../utils/emailService', () => ({
      sendEmail: jest.fn().mockResolvedValue(true),
      sendVerificationEmail: jest.fn().mockResolvedValue(true),
      sendPasswordResetEmail: jest.fn().mockResolvedValue(true)
    }));
  }
};

// Test timeout
jest.setTimeout(30000);

// Export test utilities for tests that import them directly
module.exports = {
  testUtils: global.testUtils
};
