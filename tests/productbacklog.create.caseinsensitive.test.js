const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');

const productBacklogRoutes = require('../routes/productBacklogRoutes');
const Project = require('../models/project');
const User = require('../models/user');

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/product-backlog', productBacklogRoutes);
  return app;
}

describe('Product Backlog create accepts case-insensitive fields', () => {
  let lead; let project;
  beforeEach(async () => {
    lead = await User.create({ username:'lead3', name:'Lead Three', email:'lead3@example.com', password:'password123', role:'team_lead' });
  project = await Project.create({ title:'Project PX', description:'A test project for PX', teamLead: lead._id, createdBy: lead._id, projectKey:'PX' });
  });

  it('creates backlog with Priority=Low and Status=Pending', async () => {
    const app = buildApp();
    const token = global.testUtils.generateToken({ _id: lead._id, email: lead.email, role: lead.role });

    const res = await request(app)
      .post(`/api/product-backlog/${project._id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Item A', description: 'desc', priority: 'Low', status: 'Pending' })
      .expect(201);

    expect(res.body.success).toBe(true);
    expect(res.body.productBacklog).toMatchObject({ title: 'Item A', priority: 'low', status: 'pending' });
  });
});
