const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');

const Project = require('../models/project');
const User = require('../models/user');
const kanbanRoutes = require('../routes/kanbanRoutes');

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/kanban', kanbanRoutes);
  return app;
}

describe('Kanban access control', () => {
  let users = {};
  let project;

  beforeEach(async () => {
    // Create users
    const [lead, member, stranger] = await User.insertMany([
      { username: 'leaduser', name: 'Lead', email: 'lead@example.com', password: 'password123', role: 'team_lead' },
      { username: 'devuser', name: 'Dev', email: 'dev@example.com', password: 'password123', role: 'developer' },
      { username: 'stranger', name: 'Stranger', email: 'x@example.com', password: 'password123', role: 'developer' },
    ]);
    users = { lead, member, stranger };

    // Create project with team lead and member
    project = await Project.create({
      title: 'Proj',
      description: 'A test project',
      teamLead: lead._id,
      team: [{ user: member._id, role: 'member' }],
      createdBy: lead._id,
      projectKey: 'PROJ1'
    });
  });

  it('allows project member to view board', async () => {
    const app = buildApp();
    const token = global.testUtils.generateToken({ _id: users.member._id, email: users.member.email, role: users.member.role });
    const res = await request(app)
      .get(`/api/kanban/${project._id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(res.body).toHaveProperty('columns');
  });

  it('denies non-member from viewing board', async () => {
    const app = buildApp();
    const token = global.testUtils.generateToken({ _id: users.stranger._id, email: users.stranger.email, role: users.stranger.role });
    await request(app)
      .get(`/api/kanban/${project._id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
  });
});
