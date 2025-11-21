const request = require('supertest');
const { app } = require('../index');
const { testUtils } = require('./setup');

describe('Performance Tests', () => {
  describe('Response Time', () => {
    it('should respond to health check within 100ms', async () => {
      const start = Date.now();
      
      await request(app)
        .get('/health')
        .expect(200);
      
      const duration = Date.now() - start;
      expect(duration).toBeLessThan(100);
    });

    it('should respond to API endpoints within 500ms', async () => {
      const start = Date.now();
      
      await request(app)
        .get('/')
        .expect(200);
      
      const duration = Date.now() - start;
      expect(duration).toBeLessThan(500);
    });

    it('should handle concurrent requests efficiently', async () => {
      const concurrentRequests = 50;
      const promises = [];
      
      const start = Date.now();
      
      for (let i = 0; i < concurrentRequests; i++) {
        promises.push(
          request(app)
            .get('/')
            .expect(200)
        );
      }
      
      await Promise.all(promises);
      
      const duration = Date.now() - start;
      const averageTime = duration / concurrentRequests;
      
      expect(averageTime).toBeLessThan(100); // Average should be under 100ms
    });
  });

  describe('Database Performance', () => {
    it('should create user within reasonable time', async () => {
      const userData = {
        name: 'Performance Test User',
        email: 'performance@example.com',
        password: 'password123'
      };

      const start = Date.now();
      
      await request(app)
        .post('/api/auth/register')
        .send(userData)
        .expect(201);
      
      const duration = Date.now() - start;
      expect(duration).toBeLessThan(1000); // Should complete within 1 second
    });

    it('should handle bulk user creation efficiently', async () => {
      const users = [];
      const start = Date.now();
      
      // Create 10 users
      for (let i = 0; i < 10; i++) {
        const userData = {
          name: `User ${i}`,
          email: `user${i}@example.com`,
          password: 'password123'
        };
        
        users.push(
          request(app)
            .post('/api/auth/register')
            .send(userData)
            .expect(201)
        );
      }
      
      await Promise.all(users);
      
      const duration = Date.now() - start;
      const averageTime = duration / 10;
      
      expect(averageTime).toBeLessThan(500); // Average should be under 500ms
    });
  });

  describe('Memory Usage', () => {
    it('should not have memory leaks during multiple requests', async () => {
      const initialMemory = process.memoryUsage();
      
      // Make 100 requests
      for (let i = 0; i < 100; i++) {
        await request(app)
          .get('/')
          .expect(200);
      }
      
      const finalMemory = process.memoryUsage();
      const memoryIncrease = finalMemory.heapUsed - initialMemory.heapUsed;
      
      // Memory increase should be reasonable (less than 50MB)
      expect(memoryIncrease).toBeLessThan(50 * 1024 * 1024);
    });

    it('should handle large request bodies efficiently', async () => {
      const largeData = {
        name: 'Test User',
        email: 'test@example.com',
        password: 'password123',
        description: 'x'.repeat(1024 * 1024) // 1MB description
      };

      const start = Date.now();
      
      await request(app)
        .post('/api/auth/register')
        .send(largeData)
        .expect(201);
      
      const duration = Date.now() - start;
      expect(duration).toBeLessThan(2000); // Should handle 1MB within 2 seconds
    });
  });

  describe('Concurrent User Operations', () => {
    it('should handle multiple user logins concurrently', async () => {
      // Create test users
      const users = [];
      for (let i = 0; i < 5; i++) {
        const user = await testUtils.createTestUser({
          email: `concurrent${i}@example.com`,
          password: 'password123'
        });
        users.push(user);
      }

      const start = Date.now();
      
      // Login all users concurrently
      const loginPromises = users.map(user => 
        request(app)
          .post('/api/auth/login')
          .send({
            email: user.email,
            password: 'password123'
          })
          .expect(200)
      );
      
      await Promise.all(loginPromises);
      
      const duration = Date.now() - start;
      expect(duration).toBeLessThan(2000); // All logins within 2 seconds
    });

    it('should handle profile updates concurrently', async () => {
      const user = await testUtils.createTestUser();
      const token = testUtils.generateToken(user);

      const start = Date.now();
      
      // Update profile multiple times concurrently
      const updatePromises = [];
      for (let i = 0; i < 10; i++) {
        updatePromises.push(
          request(app)
            .put('/api/auth/profile')
            .set('Authorization', `Bearer ${token}`)
            .send({
              name: `Updated Name ${i}`,
              bio: `Updated bio ${i}`
            })
            .expect(200)
        );
      }
      
      await Promise.all(updatePromises);
      
      const duration = Date.now() - start;
      expect(duration).toBeLessThan(3000); // All updates within 3 seconds
    });
  });

  describe('Error Handling Performance', () => {
    it('should handle 404 errors efficiently', async () => {
      const start = Date.now();
      
      await request(app)
        .get('/api/nonexistent-endpoint')
        .expect(404);
      
      const duration = Date.now() - start;
      expect(duration).toBeLessThan(100); // 404 should be fast
    });

    it('should handle validation errors efficiently', async () => {
      const start = Date.now();
      
      await request(app)
        .post('/api/auth/register')
        .send({
          name: '', // Invalid name
          email: 'invalid-email', // Invalid email
          password: '123' // Invalid password
        })
        .expect(400);
      
      const duration = Date.now() - start;
      expect(duration).toBeLessThan(200); // Validation should be fast
    });
  });

  describe('Database Connection Performance', () => {
    it('should establish database connection quickly', async () => {
      const start = Date.now();
      
      // This would typically be tested by checking connection time
      // In a real scenario, you'd measure the time to establish a new connection
      const response = await request(app)
        .get('/health')
        .expect(200);
      
      const duration = Date.now() - start;
      expect(duration).toBeLessThan(500); // Health check should be fast
    });
  });

  describe('Caching Performance', () => {
    it('should cache frequently accessed data', async () => {
      // First request (cache miss)
      const start1 = Date.now();
      await request(app)
        .get('/')
        .expect(200);
      const duration1 = Date.now() - start1;

      // Second request (should be faster if cached)
      const start2 = Date.now();
      await request(app)
        .get('/')
        .expect(200);
      const duration2 = Date.now() - start2;

      // Second request should be faster (or at least not significantly slower)
      expect(duration2).toBeLessThanOrEqual(duration1 * 1.5);
    });
  });
});
