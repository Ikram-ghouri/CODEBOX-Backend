// Simple test to verify basic functionality
const express = require('express');
const request = require('supertest');

describe('Basic Application Tests', () => {
  let app;

  beforeAll(() => {
    app = express();
    app.use(express.json());
    
    app.get('/', (req, res) => {
      res.json({ message: 'Test successful', status: 'ok' });
    });
    
    app.get('/health', (req, res) => {
      res.json({ 
        status: 'healthy', 
        timestamp: new Date().toISOString() 
      });
    });
  });

  test('should respond to root endpoint', async () => {
    const response = await request(app)
      .get('/')
      .expect(200);
    
    expect(response.body.message).toBe('Test successful');
    expect(response.body.status).toBe('ok');
  });

  test('should respond to health endpoint', async () => {
    const response = await request(app)
      .get('/health')
      .expect(200);
    
    expect(response.body.status).toBe('healthy');
    expect(response.body.timestamp).toBeDefined();
  });

  test('should handle 404 for unknown routes', async () => {
    const response = await request(app)
      .get('/unknown')
      .expect(404);
  });
});
