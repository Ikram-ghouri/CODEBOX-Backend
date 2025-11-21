const express = require('express');
console.log('>>> Loading recommendation.blackbox.test.js');
const request = require('supertest');
const mongoose = require('mongoose');

const Task = require('../models/task');
const User = require('../models/user');
const Project = require('../models/project');
const controller = require('../controllers/recommendationController');

// Minimal auth and RBAC stubs for tests
const fakeAuth = (user) => (req, _res, next) => { req.user = user || { _id: new mongoose.Types.ObjectId(), role: 'team_lead' }; next(); };
const fakeRBAC = (_req, _res, next) => next();

// Build a tiny app mounting only the tested interfaces
function buildApp(user) {
  const app = express();
  app.use(express.json());
  app.get('/api/recommendations/tasks', fakeAuth(user), fakeRBAC, controller.getTaskRecommendations);
  app.post('/api/recommendations/tasks/:taskId/assign/:userId', fakeAuth(user), fakeRBAC, controller.assignTask);
  return app;
}

describe('Recommendations API (black-box)', () => {
  let app;
  let project;
  let users;
  let tasks;

  beforeEach(async () => {
    console.log('>>> beforeEach: seeding users/projects/tasks');
    // Create users with different skills/experience
    users = await User.insertMany([
      { username: 'alice', name: 'Alice', email: 'alice@example.com', password: 'password123', role: 'team_member', skills: ['react', 'node'], experience: 3 },
      { username: 'bob', name: 'Bob', email: 'bob@example.com', password: 'password123', role: 'developer', skills: ['docker', 'node', 'mongodb'], experience: 5 },
    ]);

    // Create a project where both users are members
    project = await Project.create({
      title: 'RecsProj',
      description: 'Project for rec tests',
      owner: users[0]._id,
      admin: users[0]._id,
      teamLead: users[1]._id,
      team: [{ user: users[0]._id }, { user: users[1]._id }]
    });

    // Create two unassigned tasks in that project
    tasks = await Task.insertMany([
      { project: project._id, title: 'Build UI', requiredSkills: ['react'], requiredExperience: 2, priority: 'high', estimatedHours: 4, createdBy: users[0]._id },
      { project: project._id, title: 'Dockerize API', requiredSkills: ['docker'], requiredExperience: 3, priority: 'medium', estimatedHours: 6, createdBy: users[0]._id },
    ]);

    // Test user is team_lead in project
    const testUser = { _id: users[1]._id, id: users[1]._id, role: 'team_lead' };
    app = buildApp(testUser);
    console.log('>>> beforeEach: app ready');
  });

  it('GET /api/recommendations/tasks returns tasks with ranked candidates', async () => {
    const res = await request(app)
      .get(`/api/recommendations/tasks`)
      .query({ projectId: String(project._id) })
      .expect(200);

    expect(Array.isArray(res.body)).toBe(true);
    // Should contain our two tasks
    const titles = res.body.map(r => r.taskTitle).sort();
    expect(titles).toEqual(['Build UI', 'Dockerize API']);
    // Each has recommendedUsers array
    res.body.forEach(item => {
      expect(Array.isArray(item.recommendedUsers)).toBe(true);
      // Scores sorted desc
      const scores = item.recommendedUsers.map(u => u.score);
      const sorted = [...scores].sort((a,b)=>b-a);
      expect(scores).toEqual(sorted);
    });
  });

  it('POST /api/recommendations/tasks/:taskId/assign/:userId assigns only once', async () => {
    // Pick the docker task and assign Bob (has docker)
    const dockerTask = tasks.find(t => t.title === 'Dockerize API');
    const bob = users.find(u => u.username === 'bob');

    const ok = await request(app)
      .post(`/api/recommendations/tasks/${dockerTask._id}/assign/${bob._id}`)
      .expect(200);

    expect(ok.body).toHaveProperty('message');
    expect(ok.body.task.assignedTo.id).toBe(String(bob._id));

    // Assign again should be 400
    const bad = await request(app)
      .post(`/api/recommendations/tasks/${dockerTask._id}/assign/${bob._id}`)
      .expect(400);
    expect(bad.body.message).toMatch(/already assigned/i);
  });

  it('GET /api/recommendations/tasks 404 on unknown project', async () => {
    const res = await request(app)
      .get('/api/recommendations/tasks')
      .query({ projectId: new mongoose.Types.ObjectId().toString() })
      .expect(404);
    expect(res.body.message).toMatch(/Project not found/i);
  });
});
