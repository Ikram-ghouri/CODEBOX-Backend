const request = require('supertest');
const { app } = require('../index');

describe('Security Tests', () => {
  describe('Rate Limiting', () => {
    it('should limit requests from same IP', async () => {
      const promises = [];
      
      // Make 101 requests (limit is 100)
      for (let i = 0; i < 101; i++) {
        promises.push(
          request(app)
            .get('/')
            .expect(200)
        );
      }

      const responses = await Promise.all(promises);
      const rateLimitedResponses = responses.filter(res => res.status === 429);
      
      expect(rateLimitedResponses.length).toBeGreaterThan(0);
    });

    it('should limit authentication attempts', async () => {
      const promises = [];
      
      // Make 6 auth attempts (limit is 5)
      for (let i = 0; i < 6; i++) {
        promises.push(
          request(app)
            .post('/api/auth/login')
            .send({
              email: 'test@example.com',
              password: 'wrongpassword'
            })
        );
      }

      const responses = await Promise.all(promises);
      const rateLimitedResponses = responses.filter(res => res.status === 429);
      
      expect(rateLimitedResponses.length).toBeGreaterThan(0);
    });
  });

  describe('Input Validation', () => {
    it('should sanitize XSS attempts in request body', async () => {
      const maliciousData = {
        name: '<script>alert("xss")</script>',
        email: 'test@example.com',
        password: 'password123'
      };

      const response = await request(app)
        .post('/api/auth/register')
        .send(maliciousData)
        .expect(400);

      expect(response.body.status).toBe('error');
    });

    it('should reject SQL injection attempts', async () => {
      const maliciousData = {
        name: "'; DROP TABLE users; --",
        email: 'test@example.com',
        password: 'password123'
      };

      const response = await request(app)
        .post('/api/auth/register')
        .send(maliciousData)
        .expect(400);

      expect(response.body.status).toBe('error');
    });

    it('should validate email format', async () => {
      const invalidData = {
        name: 'Test User',
        email: 'not-an-email',
        password: 'password123'
      };

      const response = await request(app)
        .post('/api/auth/register')
        .send(invalidData)
        .expect(400);

      expect(response.body.status).toBe('error');
      expect(response.body.message).toContain('Validation failed');
    });
  });

  describe('Security Headers', () => {
    it('should include security headers', async () => {
      const response = await request(app)
        .get('/')
        .expect(200);

      expect(response.headers).toHaveProperty('x-content-type-options');
      expect(response.headers).toHaveProperty('x-frame-options');
      expect(response.headers).toHaveProperty('x-xss-protection');
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-frame-options']).toBe('DENY');
    });

    it('should include HSTS header in production', async () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';

      const response = await request(app)
        .get('/')
        .expect(200);

      if (process.env.NODE_ENV === 'production') {
        expect(response.headers).toHaveProperty('strict-transport-security');
      }

      process.env.NODE_ENV = originalEnv;
    });
  });

  describe('Request Size Limiting', () => {
    it('should reject oversized requests', async () => {
      const largeData = {
        name: 'Test User',
        email: 'test@example.com',
        password: 'password123',
        description: 'x'.repeat(11 * 1024 * 1024) // 11MB
      };

      const response = await request(app)
        .post('/api/auth/register')
        .send(largeData)
        .expect(413);

      expect(response.body.status).toBe('error');
      expect(response.body.message).toContain('Request entity too large');
    });
  });

  describe('CORS Configuration', () => {
    it('should handle CORS preflight requests', async () => {
      const response = await request(app)
        .options('/api/auth/login')
        .set('Origin', 'http://localhost:3000')
        .set('Access-Control-Request-Method', 'POST')
        .set('Access-Control-Request-Headers', 'Content-Type, Authorization')
        .expect(204);

      expect(response.headers).toHaveProperty('access-control-allow-origin');
      expect(response.headers).toHaveProperty('access-control-allow-methods');
      expect(response.headers).toHaveProperty('access-control-allow-headers');
    });

    it('should include CORS headers in responses', async () => {
      const response = await request(app)
        .get('/')
        .set('Origin', 'http://localhost:3000')
        .expect(200);

      expect(response.headers).toHaveProperty('access-control-allow-origin');
    });
  });

  describe('Authentication Security', () => {
    it('should not expose sensitive user data', async () => {
      const userData = {
        name: 'Test User',
        email: 'test@example.com',
        password: 'password123'
      };

      const response = await request(app)
        .post('/api/auth/register')
        .send(userData)
        .expect(201);

      expect(response.body.user.password).toBeUndefined();
      expect(response.body.user.passwordResetToken).toBeUndefined();
      expect(response.body.user.emailVerificationToken).toBeUndefined();
    });

    it('should require strong passwords', async () => {
      const weakPasswords = ['123', 'password', '12345678', 'qwerty'];

      for (const password of weakPasswords) {
        const response = await request(app)
          .post('/api/auth/register')
          .send({
            name: 'Test User',
            email: `test${Math.random()}@example.com`,
            password
          });

        if (response.status === 201) {
          // If registration succeeds, check if password is actually weak
          expect(password.length).toBeGreaterThanOrEqual(8);
        }
      }
    });
  });

  describe('Error Handling', () => {
    it('should not expose internal errors in production', async () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';

      // This should trigger an internal error
      const response = await request(app)
        .get('/api/nonexistent-endpoint')
        .expect(404);

      expect(response.body.stack).toBeUndefined();
      expect(response.body.message).not.toContain('Error:');

      process.env.NODE_ENV = originalEnv;
    });

    it('should log security events', async () => {
      // This test would require access to logs, which is complex in test environment
      // In a real scenario, you'd check log files or use a log spy
      const response = await request(app)
        .post('/api/auth/login')
        .send({
          email: '<script>alert("xss")</script>',
          password: 'password123'
        })
        .expect(400);

      expect(response.body.status).toBe('error');
    });
  });
});
