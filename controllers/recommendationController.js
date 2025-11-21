const Task = require('../models/task');
const User = require('../models/user');
const Project = require('../models/project');

/**
 * Calculate user's current workload based on assigned tasks' estimated hours.
 */
const calculateWorkload = async (userId) => {
  const assignedTasks = await Task.find({
    assignedTo: userId,
    status: { $ne: 'done' }
  });
  return assignedTasks.reduce((total, task) => total + (task.estimatedHours || 0), 0);
};

/**
 * Calculate user's availability score (0-1, higher is more available).
 */
const calculateAvailability = async (user) => {
  if (!user.isActive) return 0;

  const workload = await calculateWorkload(user._id);
  // Availability decreases with workload, max workload considered is 40 hours/week
  const workloadFactor = Math.max(0, 1 - (workload / 40));
  return workloadFactor;
};

/**
 * Calculate task urgency score (0-1, higher is more urgent).
 */
const calculateUrgency = (task) => {
  // Priority factor: map string or numeric to 1..5 where 1 is highest urgency
  const priorityMap = { critical: 1, high: 2, medium: 3, low: 4 };
  let priorityNum = 5;
  if (typeof task.priority === 'number') {
    priorityNum = Math.min(Math.max(task.priority, 1), 5);
  } else if (typeof task.priority === 'string') {
    const key = task.priority.toLowerCase();
    priorityNum = priorityMap[key] || 5;
  }
  const priorityFactor = (6 - priorityNum) / 5; // 1->1, 5->0.2

  // Due date factor: closer due date = higher urgency
  let dueDateFactor = 0.5; // default medium urgency
  if (task.dueDate) {
    const now = new Date();
    const due = new Date(task.dueDate);
    const daysDiff = (due - now) / (1000 * 60 * 60 * 24);
    if (daysDiff < 0) dueDateFactor = 1; // overdue
    else if (daysDiff <= 1) dueDateFactor = 0.9; // due tomorrow
    else if (daysDiff <= 3) dueDateFactor = 0.7; // due in 3 days
    else if (daysDiff <= 7) dueDateFactor = 0.5; // due in a week
    else dueDateFactor = 0.3; // due later
  }

  return (priorityFactor + dueDateFactor) / 2;
};

/**
 * Calculate project urgency score (0-1) from importance and time span.
 * Supports either timeSpanDays or startDate/endDate. Higher = more urgent.
 */
const calculateProjectUrgency = ({ importance, timeSpanDays, startDate, endDate }) => {
  // Map importance same as task priority
  const priorityMap = { critical: 1, high: 2, medium: 3, low: 4 };
  let priorityNum = 5;
  if (typeof importance === 'number') {
    priorityNum = Math.min(Math.max(importance, 1), 5);
  } else if (typeof importance === 'string') {
    priorityNum = priorityMap[importance.toLowerCase()] || 5;
  }
  const priorityFactor = (6 - priorityNum) / 5;

  // Derive an equivalent dueDateFactor based on provided time span
  let dueDateFactor = 0.5;
  if (typeof timeSpanDays === 'number' && timeSpanDays > 0) {
    if (timeSpanDays <= 1) dueDateFactor = 0.9;
    else if (timeSpanDays <= 3) dueDateFactor = 0.7;
    else if (timeSpanDays <= 7) dueDateFactor = 0.5;
    else dueDateFactor = 0.3;
  } else if (endDate) {
    const now = new Date();
    const due = new Date(endDate);
    const daysDiff = (due - now) / (1000 * 60 * 60 * 24);
    if (daysDiff < 0) dueDateFactor = 1;
    else if (daysDiff <= 1) dueDateFactor = 0.9;
    else if (daysDiff <= 3) dueDateFactor = 0.7;
    else if (daysDiff <= 7) dueDateFactor = 0.5;
    else dueDateFactor = 0.3;
  }

  return (priorityFactor + dueDateFactor) / 2;
};

/**
 * Calculate overall score for user-task match (0-100).
 */
const calculateScore = async (user, task) => {
  // Skill match (0-30 points)
  const requiredSkills = task.requiredSkills || [];
  const userSkills = user.skills || [];
  const skillMatch = requiredSkills.length > 0 ?
    (requiredSkills.filter(skill => userSkills.includes(skill)).length / requiredSkills.length) * 30 : 15;

  // Experience match (0-20 points)
  const expMatch = Math.min((user.experience / Math.max(task.requiredExperience || 1, 1)) * 20, 20);

  // Availability (0-25 points)
  const availability = await calculateAvailability(user);
  const availabilityScore = availability * 25;

  // Urgency (0-25 points) - tasks with higher urgency get higher scores
  const urgency = calculateUrgency(task);
  const urgencyScore = urgency * 25;

  return skillMatch + expMatch + availabilityScore + urgencyScore;
};

/**
 * Recommend tasks to team members based on advanced scoring algorithm.
 * Returns a list of tasks with recommended users ranked by score.
 */
exports.getTaskRecommendations = async (req, res) => {
  try {
    const { projectId } = req.query;
    if (process.env.NODE_ENV === 'test') {
      console.log('[recs] start getTaskRecommendations', { projectId });
    }

  let tasks;
    if (projectId && projectId.trim() !== '') {
      // Verify project exists
      const project = await Project.findById(projectId);
      if (!project) {
        return res.status(404).json({ message: 'Project not found' });
      }
      // Get unassigned tasks for this project
      tasks = await Task.find({ project: projectId, assignedTo: null });
    } else {
        // Get all unassigned tasks if no projectId specified
        // Restrict scope to projects the requester belongs to (unless admin)
        if (req.user.role !== 'admin') {
          const userProjects = await Project.find({
            $or: [
              { admin: req.user.id },
              { teamLead: req.user.id },
              { 'team.user': req.user.id }
            ]
          }).select('_id');
          const projectIds = userProjects.map(p => p._id);
          tasks = await Task.find({ assignedTo: null, project: { $in: projectIds } });
        } else {
          tasks = await Task.find({ assignedTo: null });
        }
      }
    if (process.env.NODE_ENV === 'test') {
      console.log('[recs] tasks fetched', { count: tasks.length });
    }

    // Get all users with roles that can be assigned tasks
    // Filter users based on project team membership if user is not admin
    let userQuery = { role: { $in: ['team_member', 'team_lead', 'admin', 'scrum_master', 'developer', 'tester'] } };

    // If projectId specified: recommend among that project's members only
    if (projectId) {
      const proj = await Project.findById(projectId).select('admin teamLead team');
      if (!proj) return res.status(404).json({ message: 'Project not found' });
      const memberIds = new Set();
      if (proj.admin) memberIds.add(proj.admin.toString());
      if (proj.teamLead) memberIds.add(proj.teamLead.toString());
      (proj.team || []).forEach(t => t?.user && memberIds.add(t.user.toString()));
      userQuery._id = { $in: Array.from(memberIds) };
    } else if (req.user.role !== 'admin') {
      // For non-admin requests without project filter, constrain to projects they belong to
      const userProjects = await Project.find({
        $or: [
          { admin: req.user.id },
          { teamLead: req.user.id },
          { 'team.user': req.user.id }
        ]
      }).select('admin teamLead team');

      const memberIds = new Set();
      userProjects.forEach(p => {
        if (p.admin) memberIds.add(p.admin.toString());
        if (p.teamLead) memberIds.add(p.teamLead.toString());
        (p.team || []).forEach(t => t?.user && memberIds.add(t.user.toString()));
      });
      userQuery._id = { $in: Array.from(memberIds) };
    }

    const users = await User.find(userQuery);
    if (process.env.NODE_ENV === 'test') {
      console.log('[recs] users fetched', { count: users.length });
    }

    // Prepare recommendations
    const recommendations = [];

    for (const task of tasks) {
      const requiredSkills = task.requiredSkills || [];

      // Filter users who have all required skills and enough experience
      const suitableUsers = users.filter(user => {
        const userSkills = user.skills || [];
        const hasSkills = requiredSkills.every(skill => userSkills.includes(skill));
        const hasExperience = user.experience >= (task.requiredExperience || 0);
        return hasSkills && hasExperience;
      });

      // Calculate scores for suitable users
      const scoredUsers = [];
      for (const user of suitableUsers) {
        const score = await calculateScore(user, task);
        scoredUsers.push({
          id: user._id,
          name: user.name,
          skills: user.skills,
          experience: user.experience,
          score: Math.round(score * 100) / 100 // round to 2 decimal places
        });
      }

      // Sort by score descending
      scoredUsers.sort((a, b) => b.score - a.score);

      recommendations.push({
        taskId: task._id,
        taskTitle: task.title,
        priority: task.priority,
        dueDate: task.dueDate,
        estimatedHours: task.estimatedHours,
        recommendedUsers: scoredUsers
      });
    }
    if (process.env.NODE_ENV === 'test') {
      console.log('[recs] responding', { tasks: recommendations.length });
    }
    res.json(recommendations);
  } catch (error) {
    console.error('Error getting task recommendations:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

/**
 * Assign a task to a specific user.
 */
exports.assignTask = async (req, res) => {
  try {
    const { taskId, userId } = req.params;

    // Find task and user
    const task = await Task.findById(taskId);
    const user = await User.findById(userId);

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Check if task is already assigned
    if (task.assignedTo) {
      return res.status(400).json({ message: 'Task is already assigned' });
    }

    // Check if user has appropriate role for task assignment
    const allowedRoles = ['team_member', 'team_lead', 'admin', 'scrum_master', 'developer', 'tester'];
    if (!allowedRoles.includes(user.role)) {
      return res.status(403).json({ message: 'User does not have permission to be assigned tasks' });
    }

    // Assign task
    task.assignedTo = userId;
    task.status = 'in-progress'; // Assuming assignment starts progress
    await task.save();

    res.json({
      message: 'Task assigned successfully',
      task: {
        id: task._id,
        title: task.title,
        assignedTo: {
          id: user._id,
          name: user.name
        }
      }
    });
  } catch (error) {
    console.error('Error assigning task:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

/**
 * Recommend a project team based on project attributes (skills, experience, importance, timespan).
 * Body params:
 * - requiredSkills: string[]
 * - requiredExperience: number
 * - importance: 'critical'|'high'|'medium'|'low' | 1..5
 * - timeSpanDays?: number
 * - startDate?: string | Date
 * - endDate?: string | Date
 * - topN?: number (default 5)
 * - preferAvailable?: boolean (boost availability)
 */
exports.getProjectRecommendations = async (req, res) => {
  try {
    const {
      requiredSkills = [],
      requiredExperience = 0,
      importance = 'medium',
      timeSpanDays,
      startDate,
      endDate,
      topN = 5,
      preferAvailable = true,
    } = req.body || {};

    // Candidate users: active roles that can be assigned tasks
    const allowedRoles = ['team_member', 'team_lead', 'admin', 'scrum_master', 'developer', 'tester'];
    const candidates = await User.find({
      role: { $in: allowedRoles },
      isActive: true,
      status: 'active',
    });

    const urgency = calculateProjectUrgency({ importance, timeSpanDays, startDate, endDate });

    const scored = [];
    for (const user of candidates) {
      // Skill match (0-30 points) — allow partial matches
      const userSkills = user.skills || [];
      const reqSkills = requiredSkills || [];
      const overlap = reqSkills.filter(s => userSkills.includes(String(s).toLowerCase()));
      const skillMatch = reqSkills.length > 0 ? (overlap.length / reqSkills.length) * 30 : 15;

      // Experience match (0-20)
      const expMatch = Math.min((user.experience / Math.max(requiredExperience || 1, 1)) * 20, 20);

      // Availability (0-25)
      const availability = await calculateAvailability(user);
      const availabilityScore = availability * 25 * (preferAvailable ? 1.1 : 1); // small boost

      // Urgency (0-25)
      const urgencyScore = urgency * 25;

      const score = skillMatch + expMatch + availabilityScore + urgencyScore;

      scored.push({
        id: user._id,
        name: user.name,
        role: user.role,
        skills: user.skills,
        experience: user.experience,
        availability: Math.round(availability * 100) / 100,
        score: Math.round(score * 100) / 100,
      });
    }

    scored.sort((a, b) => b.score - a.score);
    res.json({
      importance,
      timeSpanDays,
      urgency: Math.round(urgency * 100) / 100,
      topCandidates: scored.slice(0, Math.max(parseInt(topN, 10) || 5, 1)),
      totalCandidates: scored.length,
    });
  } catch (err) {
    console.error('Error getting project recommendations:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

// Expose internal helpers for white-box testing only
if (process.env.NODE_ENV === 'test') {
  module.exports._test = {
    calculateWorkload,
    calculateAvailability,
    calculateUrgency,
    calculateScore,
    calculateProjectUrgency,
  };
}
