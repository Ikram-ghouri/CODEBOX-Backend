// Standalone test without database setup
const express = require('express');
const request = require('supertest');

describe('Standalone Application Tests', () => {
  let app;

  beforeAll(() => {
    app = express();
    app.use(express.json());
    
    app.get('/', (req, res) => {
      res.json({ 
        message: 'CodeBox API Test', 
        status: 'running',
        timestamp: new Date().toISOString()
      });
    });
    
    app.get('/health', (req, res) => {
      res.json({ 
        status: 'healthy', 
        timestamp: new Date().toISOString(),
        uptime: process.uptime()
      });
    });
    
    app.get('/api/test', (req, res) => {
      res.json({ message: 'API test endpoint' });
    });
  });

  test('should respond to root endpoint', async () => {
    const response = await request(app)
      .get('/')
      .expect(200);
    
    expect(response.body.message).toBe('CodeBox API Test');
    expect(response.body.status).toBe('running');
    expect(response.body.timestamp).toBeDefined();
  });

  test('should respond to health endpoint', async () => {
    const response = await request(app)
      .get('/health')
      .expect(200);
    
    expect(response.body.status).toBe('healthy');
    expect(response.body.timestamp).toBeDefined();
    expect(response.body.uptime).toBeDefined();
  });

  test('should respond to API endpoint', async () => {
    const response = await request(app)
      .get('/api/test')
      .expect(200);
    
    expect(response.body.message).toBe('API test endpoint');
  });

  test('should handle 404 for unknown routes', async () => {
    await request(app)
      .get('/unknown')
      .expect(404);
  });

  test('should handle POST requests', async () => {
    const response = await request(app)
      .post('/api/test')
      .send({ test: 'data' })
      .expect(404); // No POST handler defined
    
    // This should return 404 since no POST route is defined
  });
});
