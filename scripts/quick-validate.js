/*
Quick validation harness: logs in two users, creates a project with user2 as member, and verifies user2 can see the project.

Usage (PowerShell):
  $env:USER1_EMAIL="lead@example.com"; $env:USER1_PASSWORD="pass12345"; $env:USER2_EMAIL="dev@example.com"; $env:USER2_PASSWORD="pass12345"; node scripts/quick-validate.js
*/
const axios = require('axios').default;

const API = process.env.API_BASE_URL || 'http://localhost:5000/api';

const client = axios.create({ baseURL: API, timeout: 10000 });

async function login(email, password) {
  const res = await client.post('/auth/login', { email, password });
  const token = res.data?.token;
  const user = res.data?.user;
  if (!token || !user?.id) throw new Error('Login failed');
  return { token, user };
}

async function createProject(token, payload) {
  const res = await client.post('/projects', payload, { headers: { Authorization: `Bearer ${token}` } });
  return res.data;
}

async function getProjects(token) {
  const res = await client.get('/projects', { headers: { Authorization: `Bearer ${token}` } });
  return Array.isArray(res.data) ? res.data : (res.data?.projects || res.data?.data || []);
}

(async () => {
  try {
    const u1e = process.env.USER1_EMAIL; const u1p = process.env.USER1_PASSWORD;
    const u2e = process.env.USER2_EMAIL; const u2p = process.env.USER2_PASSWORD;
    if (!u1e || !u1p || !u2e || !u2p) {
      console.error('ERROR: Please set USER1_EMAIL, USER1_PASSWORD, USER2_EMAIL, USER2_PASSWORD environment variables.');
      process.exit(2);
    }

    console.log('Logging in user1...');
    const u1 = await login(u1e, u1p);
    console.log(`User1 OK: ${u1.user.email}`);

    console.log('Logging in user2...');
    const u2 = await login(u2e, u2p);
    console.log(`User2 OK: ${u2.user.email}`);

    const payload = {
      title: `Auto Test Project ${Date.now()}`,
      description: 'Validation harness project',
      status: 'planning',
      priority: 'medium',
      category: 'web',
      visibility: 'team',
      team: [u2.user.id]
    };

    console.log('Creating project with user2 as member...');
    const proj = await createProject(u1.token, payload);
    const projectId = proj?._id || proj?.id;
    if (!projectId) throw new Error('Project creation did not return id');
    console.log(`Project created: ${projectId}`);

    console.log('Fetching projects as user2...');
    const projects2 = await getProjects(u2.token);
    const found = projects2.some(p => (p._id || p.id) === projectId);
    if (!found) {
      console.error('FAIL: User2 cannot see the newly created project');
      process.exit(1);
    }

    console.log('PASS: User2 can see the project. Basic membership visibility is working.');
    process.exit(0);
  } catch (err) {
    console.error('Validation script error:', err?.response?.data || err.message);
    process.exit(1);
  }
})();
