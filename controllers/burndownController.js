const Project = require('../models/project');
const Sprint = require('../models/sprint');
const BurndownService = require('../services/analytics/BurndownService');

exports.getSprintBurndown = async (req, res) => {
  try {
    const { projectId, sprintId } = req.params;

    // Basic access check: user must be a member of the project
    const project = await Project.findOne({ _id: projectId, 'members.userId': req.user._id });
    if (!project) return res.status(404).json({ message: 'Project not found or access denied' });

    const sprint = await Sprint.findOne({ _id: sprintId, project: projectId });
    if (!sprint) return res.status(404).json({ message: 'Sprint not found' });

    // If burndown data missing or stale, recompute; otherwise return existing
    const needsCompute = !sprint.burndownData || sprint.burndownData.length === 0;
    let payload;
    if (needsCompute) {
      payload = await BurndownService.computeSprintBurndown(sprintId);
    } else {
      payload = {
        sprintId: sprint._id.toString(),
        totalPoints: sprint.committedStoryPoints || sprint.burndownData?.[0]?.remainingPoints || 0,
        burndownData: sprint.burndownData.map(d => ({
          date: new Date(d.date).toISOString().slice(0, 10),
          remainingPoints: d.remainingPoints,
          idealPoints: d.idealPoints,
          completedPoints: d.completedPoints || 0
        }))
      };
    }

    return res.json(payload);
  } catch (err) {
    console.error('getSprintBurndown error:', err);
    return res.status(500).json({ message: 'Failed to get burndown data' });
  }
};

module.exports = {
  getSprintBurndown: exports.getSprintBurndown
};
