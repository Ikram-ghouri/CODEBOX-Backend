const express = require('express');
const request = require('supertest');

const Project = require('../models/project');
const User = require('../models/user');
const projectRoutes = require('../routes/projectRoutes');

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/projects', projectRoutes);
  return app;
}

describe('Project details access', () => {
  let users = {};
  let project;

  beforeEach(async () => {
    const [lead, member, stranger] = await User.insertMany([
      { username: 'lead2', name: 'Lead Two', email: 'lead2@example.com', password: 'password123', role: 'team_lead' },
      { username: 'dev2', name: 'Dev Two', email: 'dev2@example.com', password: 'password123', role: 'developer' },
      { username: 'stranger2', name: 'Stranger Two', email: 'str2@example.com', password: 'password123', role: 'developer' },
    ]);
    users = { lead, member, stranger };

    project = await Project.create({
      title: 'Project Z',
      description: 'Details access test',
      teamLead: lead._id,
      createdBy: lead._id,
      team: [{ user: member._id, role: 'member' }],
      projectKey: 'PROJZ'
    });
  });

  it('allows member to fetch project details', async () => {
    const app = buildApp();
    const token = global.testUtils.generateToken({ _id: users.member._id, email: users.member.email, role: users.member.role });
    const res = await request(app)
      .get(`/api/projects/${project._id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(res.body).toHaveProperty('_id');
    expect(res.body._id).toBe(String(project._id));
  });

  it('denies non-member from fetching project details', async () => {
    const app = buildApp();
    const token = global.testUtils.generateToken({ _id: users.stranger._id, email: users.stranger.email, role: users.stranger.role });
    await request(app)
      .get(`/api/projects/${project._id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
  });
});
