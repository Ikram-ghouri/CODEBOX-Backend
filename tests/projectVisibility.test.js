const mongoose = require('mongoose');
const Project = require('../models/project');
const User = require('../models/user');
const ProductBacklog = require('../models/productBacklog');
const projectController = require('../controllers/projectControllers');
const backlogController = require('../controllers/productbacklogControllers');

// Helper to mock Express res
function createMockRes() {
  const res = {};
  res.statusCode = 200;
  res.status = (code) => { res.statusCode = code; return res; };
  res.jsonData = undefined;
  res.json = (data) => { res.jsonData = data; return res; };
  return res;
}

// Helper to mock req.user
function createUserPayload(user) {
  return { id: user._id.toString(), email: user.email, role: user.role, name: user.name, username: user.username, userCode: user.userCode };
}

describe('Project visibility and membership', () => {
  let lead, dev;

  beforeAll(async () => {
    // Users will be created in individual tests to ensure clean state
  });

  afterAll(async () => {
    await mongoose.connection.close();
  });

  test('Developer sees project created by team lead when added to team', async () => {
    // Create users
    lead = new User({ username: 'lead1', name: 'Lead One', email: 'lead1@example.com', password: 'password123', role: 'team_lead' });
    dev = new User({ username: 'dev1', name: 'Dev One', email: 'dev1@example.com', password: 'password123', role: 'developer' });
    await lead.save();
    await dev.save();

    // Create project with developer in team
    const project = await Project.create({
      title: 'Vis Project',
      description: 'Ensure visibility for team members',
      teamLead: lead._id,
      createdBy: lead._id,
      team: [{ user: dev._id, role: 'member' }],
      status: 'active'
    });

    // Controller: getProjects as developer
    const req = { user: createUserPayload(dev) };
    const res = createMockRes();
    await projectController.getProjects(req, res);

    expect(res.statusCode).toBe(200);
    const body = res.jsonData;
    expect(Array.isArray(body)).toBe(true);
    // Should include the project
    const ids = body.map(p => p._id?.toString());
    expect(ids).toContain(project._id.toString());
  });

  test('Developer can read product backlog for a project they are a member of', async () => {
    // Create users
    const lead2 = new User({ username: 'lead2', name: 'Lead Two', email: 'lead2@example.com', password: 'password123', role: 'team_lead' });
    const dev2 = new User({ username: 'dev2', name: 'Dev Two', email: 'dev2@example.com', password: 'password123', role: 'developer' });
    await lead2.save();
    await dev2.save();

    // Create project
    const project2 = await Project.create({
      title: 'Backlog Project',
      description: 'Backlog visibility test',
      teamLead: lead2._id,
      createdBy: lead2._id,
      team: [{ user: dev2._id, role: 'member' }],
      status: 'active'
    });

    // Seed two backlog items
    await ProductBacklog.create({ title: 'Item 1', project: project2._id, createdBy: lead2._id, priority: 'medium', status: 'pending' });
    await ProductBacklog.create({ title: 'Item 2', project: project2._id, createdBy: lead2._id, priority: 'high', status: 'ready' });

    const req = { params: { projectId: project2._id.toString() }, query: {}, user: createUserPayload(dev2) };
    const res = createMockRes();

    await backlogController.getProductBacklogs(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.jsonData?.success).toBe(true);
    expect(res.jsonData?.count).toBe(2);
  });
});
