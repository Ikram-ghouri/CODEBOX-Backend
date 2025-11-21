const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');

const Task = require('../models/task');
const User = require('../models/user');
const controller = require('../controllers/recommendationController');

// Minimal auth and RBAC stubs for tests
const fakeAuth = (user) => (req, _res, next) => { req.user = user || { _id: new mongoose.Types.ObjectId(), role: 'team_lead' }; next(); };
const fakeRBAC = (_req, _res, next) => next();

function buildApp(user) {
  const app = express();
  app.use(express.json());
  app.post('/api/recommendations/projects', fakeAuth(user), fakeRBAC, controller.getProjectRecommendations);
  return app;
}

describe('Project recommendations (black-box)', () => {
  let app;
  let users;

  beforeEach(async () => {
    // Create users with skills/experience
    users = await User.insertMany([
      { username: 'alice', name: 'Alice', email: 'alice@example.com', password: 'password123', role: 'developer', skills: ['react', 'node'], experience: 3 },
      { username: 'bob', name: 'Bob', email: 'bob@example.com', password: 'password123', role: 'developer', skills: ['docker', 'node', 'mongodb'], experience: 5 },
      { username: 'chris', name: 'Chris', email: 'chris@example.com', password: 'password123', role: 'tester', skills: ['qa', 'cypress'], experience: 2 },
    ]);

    // Make Bob appear busy: create tasks assigned to bob to reduce availability
    const bob = users.find(u => u.username === 'bob');
    await Task.insertMany([
      { project: new mongoose.Types.ObjectId(), title: 'Busywork 1', assignedTo: bob._id, estimatedHours: 20, createdBy: bob._id },
      { project: new mongoose.Types.ObjectId(), title: 'Busywork 2', assignedTo: bob._id, estimatedHours: 15, createdBy: bob._id },
    ]);

    const testUser = { _id: users[0]._id, role: 'team_lead' };
    app = buildApp(testUser);
  });

  it('ranks candidates by skills, experience, availability, and urgency', async () => {
    const res = await request(app)
      .post('/api/recommendations/projects')
      .send({
        requiredSkills: ['node', 'react'],
        requiredExperience: 3,
        importance: 'high',
        timeSpanDays: 5,
        topN: 2
      })
      .expect(200);

    expect(res.body).toHaveProperty('topCandidates');
    expect(res.body.topCandidates.length).toBe(2);

    const names = res.body.topCandidates.map(c => c.name);
    // Alice has react+node and good availability; Bob has node but busy; Alice should rank first
    expect(names[0]).toBe('Alice');
  });
});
