const controller = require('../controllers/recommendationController');

describe('calculateProjectUrgency (white-box)', () => {
  it('maps importance and timeSpanDays to higher urgency for higher importance and shorter spans', () => {
    const { calculateProjectUrgency } = controller._test;

    const lowLong = calculateProjectUrgency({ importance: 'low', timeSpanDays: 14 });
    const medWeek = calculateProjectUrgency({ importance: 'medium', timeSpanDays: 7 });
    const highShort = calculateProjectUrgency({ importance: 'high', timeSpanDays: 2 });
    const criticalNow = calculateProjectUrgency({ importance: 'critical', timeSpanDays: 1 });

    expect(lowLong).toBeLessThan(medWeek);
    expect(medWeek).toBeLessThan(highShort);
    expect(highShort).toBeLessThanOrEqual(criticalNow);
    expect(criticalNow).toBeGreaterThan(0.7);
  });

  it('uses endDate when timeSpanDays not provided', () => {
    const { calculateProjectUrgency } = controller._test;
    const soon = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
    const later = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

    const uSoon = calculateProjectUrgency({ importance: 'medium', endDate: soon });
    const uLater = calculateProjectUrgency({ importance: 'medium', endDate: later });

    expect(uSoon).toBeGreaterThan(uLater);
  });
});
