const request = require('supertest');
const express = require('express');
const app = express();
const User = require('../models/user');
const Project = require('../models/project');
const ChatRoom = require('../models/chatRoom');
const Message = require('../models/message');
const mongoose = require('mongoose');

// Import routes and middleware
const authRoutes = require('../routes/authRoutes');
const messageRoutes = require('../routes/messagesRoutes');
const authMiddleware = require('../middleware/authMiddleware');

// Setup app for testing
app.use(express.json());
app.use('/api/auth', authRoutes);
app.use('/api/messages', authMiddleware, messageRoutes);

// Mock the envValidator to prevent process.exit
jest.mock('../utils/envValidator', () => ({
  validateEnvVars: () => ({ isValid: true, missing: [], warnings: [] }),
  logEnvValidation: () => {}
}));

// Mock the database connection
jest.mock('../config/db', () => jest.fn());

// Mock JWT secret for tests
process.env.JWT_SECRET = 'test_jwt_secret_for_testing_purposes_only';
process.env.MONGO_URI = 'mongodb://127.0.0.1:27017/codebox_test';

/**
 * Test suite for Chat System with Access Limitations
 * Tests Jira-style chat restrictions where users can only communicate with project team members
 */

describe('Chat System with Access Limitations', () => {
  let user1, user2, user3, project1, project2, token1, token2, token3, server;

  beforeAll(async () => {
    // Connect to test database
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/codebox_test');
    }
    server = app.listen(0); // Use random port
  });

  afterAll(async () => {
    if (server) server.close();
    // Clean up test database
    await User.deleteMany({});
    await Project.deleteMany({});
    await ChatRoom.deleteMany({});
    await Message.deleteMany({});
    await mongoose.connection.close();
  });

  beforeEach(async () => {
    // Clear collections
    await User.deleteMany({});
    await Project.deleteMany({});
    await ChatRoom.deleteMany({});
    await Message.deleteMany({});

    // Create test users
    user1 = new User({
      name: 'User One',
      email: 'user1@example.com',
      password: '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', // hashed 'password'
      role: 'team_member'
    });

    user2 = new User({
      name: 'User Two',
      email: 'user2@example.com',
      password: '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
      role: 'team_member'
    });

    user3 = new User({
      name: 'User Three',
      email: 'user3@example.com',
      password: '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
      role: 'team_member'
    });

    await user1.save();
    await user2.save();
    await user3.save();

    // Create test projects
    project1 = new Project({
      title: 'Project One',
      description: 'Test project one',
      owner: user1._id,
      team: [user1._id, user2._id]
    });

    project2 = new Project({
      title: 'Project Two',
      description: 'Test project two',
      owner: user3._id,
      team: [user3._id]
    });

    await project1.save();
    await project2.save();

    // Get auth tokens
    const login1 = await request(app)
      .post('/api/auth/login')
      .send({ email: 'user1@example.com', password: 'password' });
    token1 = login1.body.token;

    const login2 = await request(app)
      .post('/api/auth/login')
      .send({ email: 'user2@example.com', password: 'password' });
    token2 = login2.body.token;

    const login3 = await request(app)
      .post('/api/auth/login')
      .send({ email: 'user3@example.com', password: 'password' });
    token3 = login3.body.token;
  });

  describe('Chat Room Creation', () => {
    it('should allow creating direct message between users in same project', async () => {
      const response = await request(app)
        .post('/api/messages/rooms')
        .set('Authorization', `Bearer ${token1}`)
        .send({
          name: 'Direct Chat',
          members: [user2._id.toString()],
          type: 'direct'
        })
        .expect(201);

      expect(response.body.members).toContain(user1._id.toString());
      expect(response.body.members).toContain(user2._id.toString());
    });

    it('should reject direct message between users not in same project', async () => {
      const response = await request(app)
        .post('/api/messages/rooms')
        .set('Authorization', `Bearer ${token1}`)
        .send({
          name: 'Invalid Direct Chat',
          members: [user3._id.toString()],
          type: 'direct'
        })
        .expect(403);

      expect(response.body.message).toBe('Direct messages are only allowed between users in the same project');
    });

    it('should allow creating group chat with users in same project', async () => {
      const response = await request(app)
        .post('/api/messages/rooms')
        .set('Authorization', `Bearer ${token1}`)
        .send({
          name: 'Group Chat',
          members: [user2._id.toString()],
          type: 'group'
        })
        .expect(201);

      expect(response.body.members).toContain(user1._id.toString());
      expect(response.body.members).toContain(user2._id.toString());
    });

    it('should reject group chat with users not in same project', async () => {
      const response = await request(app)
        .post('/api/messages/rooms')
        .set('Authorization', `Bearer ${token1}`)
        .send({
          name: 'Invalid Group Chat',
          members: [user3._id.toString()],
          type: 'group'
        })
        .expect(403);

      expect(response.body.message).toBe('Group chats are only allowed between users in the same project');
    });
  });

  describe('Message Sending', () => {
    let chatRoom;

    beforeEach(async () => {
      // Create a valid chat room
      chatRoom = new ChatRoom({
        name: 'Test Chat',
        members: [user1._id, user2._id],
        type: 'direct'
      });
      await chatRoom.save();
    });

    it('should allow member to send message', async () => {
      const response = await request(app)
        .post('/api/messages/messages')
        .set('Authorization', `Bearer ${token1}`)
        .send({
          chatRoomId: chatRoom._id,
          content: 'Hello World',
          type: 'text'
        })
        .expect(201);

      expect(response.body.content).toBe('Hello World');
      expect(response.body.sender.toString()).toBe(user1._id.toString());
    });

    it('should reject non-member from sending message', async () => {
      const response = await request(app)
        .post('/api/messages/messages')
        .set('Authorization', `Bearer ${token3}`)
        .send({
          chatRoomId: chatRoom._id,
          content: 'Unauthorized message',
          type: 'text'
        })
        .expect(403);

      expect(response.body.message).toBe('You are not a member of this chat room');
    });
  });

  describe('Message Retrieval', () => {
    let chatRoom, message;

    beforeEach(async () => {
      // Create a valid chat room and message
      chatRoom = new ChatRoom({
        name: 'Test Chat',
        members: [user1._id, user2._id],
        type: 'direct'
      });
      await chatRoom.save();

      message = new Message({
        chatRoom: chatRoom._id,
        sender: user1._id,
        content: 'Test message',
        type: 'text'
      });
      await message.save();
    });

    it('should allow member to get messages', async () => {
      const response = await request(app)
        .get(`/api/messages/messages/${chatRoom._id}`)
        .set('Authorization', `Bearer ${token1}`)
        .expect(200);

      expect(response.body).toHaveLength(1);
      expect(response.body[0].content).toBe('Test message');
    });

    it('should reject non-member from getting messages', async () => {
      const response = await request(app)
        .get(`/api/messages/messages/${chatRoom._id}`)
        .set('Authorization', `Bearer ${token3}`)
        .expect(403);

      expect(response.body.message).toBe('You are not a member of this chat room');
    });
  });

  describe('Chat Room Listing', () => {
    beforeEach(async () => {
      // Create chat rooms
      const chatRoom1 = new ChatRoom({
        name: 'Chat 1',
        members: [user1._id, user2._id],
        type: 'direct'
      });

      const chatRoom2 = new ChatRoom({
        name: 'Chat 2',
        members: [user3._id],
        type: 'direct'
      });

      await chatRoom1.save();
      await chatRoom2.save();
    });

    it('should return only user\'s chat rooms', async () => {
      const response = await request(app)
        .get('/api/messages/rooms')
        .set('Authorization', `Bearer ${token1}`)
        .expect(200);

      expect(response.body).toHaveLength(1);
      expect(response.body[0].members).toContain(user1._id.toString());
    });
  });
});
