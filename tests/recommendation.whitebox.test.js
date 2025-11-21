const mongoose = require('mongoose');
const Task = require('../models/task');
const User = require('../models/user');

// Import controller and access _test helpers
const controller = require('../controllers/recommendationController');
const {_test} = controller;

/**
 * White-box unit tests for recommendation scoring helpers
 */

describe('Recommendation helpers (white-box)', () => {
  describe('calculateUrgency', () => {
    it('prioritizes overdue highest, then near due dates', () => {
      const now = new Date();
      const overdue = { priority: 'medium', dueDate: new Date(now.getTime() - 24*3600*1000) };
      const dueTomorrow = { priority: 'medium', dueDate: new Date(now.getTime() + 0.9*24*3600*1000) };
      const dueNextWeek = { priority: 'medium', dueDate: new Date(now.getTime() + 6*24*3600*1000) };

      const u1 = _test.calculateUrgency(overdue);
      const u2 = _test.calculateUrgency(dueTomorrow);
      const u3 = _test.calculateUrgency(dueNextWeek);

      expect(u1).toBeGreaterThan(u2);
      expect(u2).toBeGreaterThan(u3);
    });

    it('maps priority strings and numbers consistently', () => {
      const t1 = { priority: 'critical' };
      const t2 = { priority: 1 };
      const t3 = { priority: 'low' };
      const t4 = { priority: 5 }; // out of range should clamp to 5 -> low urgency
      expect(_test.calculateUrgency(t1)).toBeCloseTo(_test.calculateUrgency(t2), 5);
      expect(_test.calculateUrgency(t3)).toBeGreaterThan(0);
      expect(_test.calculateUrgency(t4)).toBeLessThan(_test.calculateUrgency(t3));
    });
  });

  describe('calculateAvailability', () => {
    it('decreases with workload (40h baseline)', async () => {
      const user = new User({ username: 'alice', name: 'Alice', email: 'a@a.com', password: 'password123' });
      await user.save();

      // Mock Task.find to return assigned tasks with estimated hours
      const spy = jest.spyOn(Task, 'find').mockResolvedValue([
        { estimatedHours: 10 },
        { estimatedHours: 15 },
      ]);

      const a = await _test.calculateAvailability({ _id: user._id, isActive: true }); // 25/40 -> 0.375 availability factor
      expect(a).toBeGreaterThan(0);
      expect(a).toBeLessThan(1);

      spy.mockResolvedValue([ { estimatedHours: 35 } ]);
      const b = await _test.calculateAvailability({ _id: user._id, isActive: true });
      expect(b).toBeLessThan(a); // heavier workload -> lower availability
      spy.mockRestore();
    });

    it('returns 0 when user is inactive', async () => {
      const a = await _test.calculateAvailability({ _id: 'x', isActive: false });
      expect(a).toBe(0);
    });
  });

  describe('calculateScore', () => {
    it('combines weights with caps and handles partial skill matches', async () => {
      const user = { skills: ['react', 'node', 'mongodb'], experience: 4, _id: new mongoose.Types.ObjectId(), isActive: true };
      const task = { requiredSkills: ['react', 'docker'], requiredExperience: 2, priority: 'high', dueDate: new Date() };

      const score = await _test.calculateScore(user, task);
      expect(score).toBeGreaterThan(0);
      expect(score).toBeLessThanOrEqual(100);

      // Check experience cap (<= 20)
      const user2 = { ...user, experience: 100 };
      const task2 = { ...task, requiredExperience: 5 };
      const score2 = await _test.calculateScore(user2, task2);
      expect(score2).toBeLessThanOrEqual(100);
    });
  });
});
