const dayjs = require('dayjs');
const Sprint = require('../../models/sprint');
const ProductBacklog = require('../../models/productBacklog');

/**
 * BurndownService
 * Computes and persists sprint burndown data from MongoDB.
 */
class BurndownService {
  /**
   * Compute burndown for a sprint and persist to Sprint.burndownData.
   * Returns normalized data for API consumers.
   */
  async computeSprintBurndown(sprintId) {
    const sprint = await Sprint.findById(sprintId);
    if (!sprint) throw new Error('Sprint not found');

    const items = await ProductBacklog.find({ sprint: sprint._id, isArchived: false });
    const totalPoints = items.reduce((sum, i) => sum + (i.storyPoints || 0), 0);

    const start = dayjs(sprint.startDate).startOf('day');
    const end = dayjs(Math.min(new Date().getTime(), sprint.endDate.getTime())).startOf('day');
    const totalDays = Math.max(1, dayjs(sprint.endDate).startOf('day').diff(start, 'day'));

    const days = [];
    let cursor = start.clone();
    while (cursor.isBefore(end.add(1, 'day'))) {
      days.push(cursor.clone());
      cursor = cursor.add(1, 'day');
    }

    const completedByDate = (d) => items
      .filter(i => i.status === 'completed' && i.completedDate && dayjs(i.completedDate).isSameOrBefore(d, 'day'))
      .reduce((sum, i) => sum + (i.storyPoints || 0), 0);

    const data = days.map((d, idx) => {
      const completed = completedByDate(d);
      const remaining = Math.max(0, totalPoints - completed);
      const ideal = Math.max(0, Math.round(totalPoints - (totalPoints * (idx / Math.max(1, totalDays)))));
      return {
        date: d.format('YYYY-MM-DD'),
        remainingPoints: remaining,
        idealPoints: ideal,
        completedPoints: completed
      };
    });

    // Persist to Sprint.burndownData (dates as Date objects)
    sprint.burndownData = data.map(row => ({
      date: new Date(row.date + 'T00:00:00Z'),
      remainingPoints: row.remainingPoints,
      idealPoints: row.idealPoints,
      completedPoints: row.completedPoints
    }));
    await sprint.save();

    return {
      sprintId: sprint._id.toString(),
      totalPoints,
      burndownData: data
    };
  }
}

module.exports = new BurndownService();
