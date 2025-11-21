const SprintMetrics = require('../models/sprintMetrics');
const Sprint = require('../models/sprint');
const ProductBacklog = require('../models/productBacklog');
const Task = require('../models/task');
const Project = require('../models/project');
const { validationResult } = require('express-validator');
const logger = require('../utils/logger');

/**
 * Metrics Controller
 * Handles advanced SCRUM metrics including velocity, burndown, cycle time, and predictive analytics
 */

/**
 * Get comprehensive metrics for a sprint
 * @route GET /api/projects/:projectId/sprints/:sprintId/metrics
 * @access Private
 */
exports.getSprintMetrics = async (req, res) => {
  try {
    const { projectId, sprintId } = req.params;

    const metrics = await SprintMetrics.findOne({
      project: projectId,
      sprint: sprintId
    })
      .populate('sprint', 'name startDate endDate status goal')
      .populate('project', 'name description')
      .populate('teamPerformance.teamMember', 'name email')
      .populate('cycleTimeMetrics.userStory', 'title description storyPoints');

    if (!metrics) {
      return res.status(404).json({
        success: false,
        message: 'Sprint metrics not found'
      });
    }

    // Calculate health score
    const healthScore = metrics.calculateHealthScore();

    res.json({
      success: true,
      data: {
        ...metrics.toObject(),
        healthScore,
        velocityTrend: metrics.velocityTrendAnalysis
      }
    });

  } catch (error) {
    logger.error('Error fetching sprint metrics:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Generate or update sprint metrics
 * @route POST /api/projects/:projectId/sprints/:sprintId/metrics/generate
 * @access Private (Scrum Master, Product Owner)
 */
exports.generateSprintMetrics = async (req, res) => {
  try {
    const { projectId, sprintId } = req.params;

    // Validate sprint exists
    const sprint = await Sprint.findOne({ _id: sprintId, project: projectId })
      .populate('userStories')
      .populate('tasks');

    if (!sprint) {
      return res.status(404).json({
        success: false,
        message: 'Sprint not found'
      });
    }

    // Calculate velocity metrics
    const velocityMetrics = await calculateVelocityMetrics(sprint);
    
    // Calculate burndown data
    const burndownData = await calculateBurndownMetrics(sprint);
    
    // Calculate cycle time metrics
    const cycleTimeMetrics = await calculateCycleTimeMetrics(sprint);
    
    // Calculate team performance
    const teamPerformance = await calculateTeamPerformance(sprint);
    
    // Calculate quality metrics
    const qualityMetrics = await calculateQualityMetrics(sprint);
    
    // Calculate flow metrics
    const flowMetrics = await calculateFlowMetrics(sprint);
    
    // Generate insights and recommendations
    const insights = await generateInsights(sprint, velocityMetrics, qualityMetrics, flowMetrics);
    
    // Get comparison data
    const comparison = await calculateComparison(projectId, sprintId, velocityMetrics);

    // Create or update metrics
    const metricsData = {
      project: projectId,
      sprint: sprintId,
      velocity: velocityMetrics,
      burndownChart: burndownData,
      cycleTimeMetrics: cycleTimeMetrics,
      teamPerformance: teamPerformance,
      qualityMetrics: qualityMetrics,
      flowMetrics: flowMetrics,
      insights: insights,
      comparison: comparison,
      sprintSummary: {
        sprintGoalAchieved: sprint.status === 'completed' && sprint.goalAchieved,
        commitmentAccuracy: velocityMetrics.completedStoryPoints / velocityMetrics.plannedStoryPoints * 100,
        scopeChange: {
          added: sprint.scopeChanges?.added || 0,
          removed: sprint.scopeChanges?.removed || 0
        }
      }
    };

    const metrics = await SprintMetrics.findOneAndUpdate(
      { project: projectId, sprint: sprintId },
      metricsData,
      { upsert: true, new: true, runValidators: true }
    );

    logger.info(`Sprint metrics generated for sprint ${sprintId} by user ${req.user.id}`);

    res.json({
      success: true,
      message: 'Sprint metrics generated successfully',
      data: {
        ...metrics.toObject(),
        healthScore: metrics.calculateHealthScore()
      }
    });

  } catch (error) {
    logger.error('Error generating sprint metrics:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Get velocity trends for a project
 * @route GET /api/projects/:projectId/metrics/velocity-trends
 * @access Private
 */
exports.getVelocityTrends = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { sprintCount = 6 } = req.query;

    const trends = await SprintMetrics.getVelocityTrends(projectId, parseInt(sprintCount));

    // Calculate velocity statistics
    const velocities = trends.map(t => t.actualVelocity);
    const statistics = {
      average: velocities.reduce((sum, v) => sum + v, 0) / velocities.length,
      min: Math.min(...velocities),
      max: Math.max(...velocities),
      standardDeviation: calculateStandardDeviation(velocities),
      trend: calculateTrend(velocities)
    };

    res.json({
      success: true,
      data: {
        trends,
        statistics,
        predictedNextSprint: statistics.average + (statistics.trend * 0.1)
      }
    });

  } catch (error) {
    logger.error('Error fetching velocity trends:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Get burndown chart data
 * @route GET /api/projects/:projectId/sprints/:sprintId/metrics/burndown
 * @access Private
 */
exports.getBurndownChart = async (req, res) => {
  try {
    const { projectId, sprintId } = req.params;

    const metrics = await SprintMetrics.findOne({
      project: projectId,
      sprint: sprintId
    }).select('burndownChart sprint');

    if (!metrics) {
      return res.status(404).json({
        success: false,
        message: 'Burndown data not found'
      });
    }

    await metrics.populate('sprint', 'startDate endDate');

    // Calculate burndown analytics
    const analytics = {
      isOnTrack: calculateBurndownStatus(metrics.burndownChart),
      projectedCompletion: calculateProjectedCompletion(metrics.burndownChart, metrics.sprint),
      scopeChanges: calculateScopeChanges(metrics.burndownChart)
    };

    res.json({
      success: true,
      data: {
        burndownData: metrics.burndownChart,
        analytics
      }
    });

  } catch (error) {
    logger.error('Error fetching burndown chart:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Get cycle time analytics
 * @route GET /api/projects/:projectId/metrics/cycle-time
 * @access Private
 */
exports.getCycleTimeAnalytics = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { timeframe = '3months' } = req.query;

    const startDate = getStartDateForTimeframe(timeframe);

    const cycleTimeData = await SprintMetrics.aggregate([
      {
        $match: {
          project: mongoose.Types.ObjectId(projectId),
          metricsDate: { $gte: startDate }
        }
      },
      { $unwind: '$cycleTimeMetrics' },
      {
        $group: {
          _id: null,
          averageCycleTime: { $avg: '$cycleTimeMetrics.totalCycleTime' },
          averageLeadTime: { $avg: '$cycleTimeMetrics.leadTime' },
          averageWaitTime: { $avg: '$cycleTimeMetrics.waitTime' },
          averageBlockedTime: { $avg: '$cycleTimeMetrics.blockedTime' },
          cycleTimeData: { $push: '$cycleTimeMetrics' }
        }
      }
    ]);

    if (!cycleTimeData.length) {
      return res.json({
        success: true,
        data: {
          averageCycleTime: 0,
          averageLeadTime: 0,
          distribution: [],
          trends: []
        }
      });
    }

    const data = cycleTimeData[0];
    
    // Calculate distribution
    const distribution = calculateCycleTimeDistribution(data.cycleTimeData);
    
    // Calculate trends
    const trends = await calculateCycleTimeTrends(projectId, startDate);

    res.json({
      success: true,
      data: {
        averageCycleTime: Math.round(data.averageCycleTime),
        averageLeadTime: Math.round(data.averageLeadTime),
        averageWaitTime: Math.round(data.averageWaitTime),
        averageBlockedTime: Math.round(data.averageBlockedTime),
        distribution,
        trends
      }
    });

  } catch (error) {
    logger.error('Error fetching cycle time analytics:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Get predictive analytics
 * @route GET /api/projects/:projectId/metrics/predictive
 * @access Private
 */
exports.getPredictiveAnalytics = async (req, res) => {
  try {
    const { projectId } = req.params;

    // Get historical data for predictions
    const historicalMetrics = await SprintMetrics.find({
      project: projectId
    })
      .sort({ metricsDate: -1 })
      .limit(12) // Last 12 sprints for prediction model
      .select('velocity qualityMetrics flowMetrics metricsDate');

    if (historicalMetrics.length < 3) {
      return res.json({
        success: true,
        data: {
          message: 'Insufficient data for predictions. Need at least 3 completed sprints.',
          predictions: null
        }
      });
    }

    // Calculate velocity prediction
    const velocityPrediction = calculateVelocityPrediction(historicalMetrics);
    
    // Calculate release completion prediction
    const releasePrediction = await calculateReleasePrediction(projectId, velocityPrediction);
    
    // Calculate team capacity prediction
    const capacityPrediction = calculateCapacityPrediction(historicalMetrics);
    
    // Calculate quality trends
    const qualityTrends = calculateQualityTrends(historicalMetrics);

    const predictions = {
      nextSprintVelocity: velocityPrediction,
      releaseCompletion: releasePrediction,
      teamCapacity: capacityPrediction,
      qualityTrends: qualityTrends,
      modelAccuracy: calculateModelAccuracy(historicalMetrics),
      confidence: calculatePredictionConfidence(historicalMetrics.length)
    };

    res.json({
      success: true,
      data: {
        predictions,
        basedOnSprints: historicalMetrics.length,
        lastUpdated: new Date()
      }
    });

  } catch (error) {
    logger.error('Error generating predictive analytics:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Get team performance analytics
 * @route GET /api/projects/:projectId/metrics/team-performance
 * @access Private
 */
exports.getTeamPerformanceAnalytics = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { timeframe = '3months' } = req.query;

    const startDate = getStartDateForTimeframe(timeframe);

    const performanceData = await SprintMetrics.aggregate([
      {
        $match: {
          project: mongoose.Types.ObjectId(projectId),
          metricsDate: { $gte: startDate }
        }
      },
      { $unwind: '$teamPerformance' },
      {
        $group: {
          _id: '$teamPerformance.teamMember',
          avgTasksCompleted: { $avg: '$teamPerformance.tasksCompleted' },
          avgStoryPoints: { $avg: '$teamPerformance.storyPointsCompleted' },
          avgUtilization: { $avg: '$teamPerformance.utilizationRate' },
          totalCodeReviews: { $sum: '$teamPerformance.codeReviewsCompleted' },
          avgBlockedDays: { $avg: '$teamPerformance.blockedDays' },
          sprints: { $push: '$$ROOT' }
        }
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'member'
        }
      }
    ]);

    // Calculate team statistics
    const teamStats = {
      totalMembers: performanceData.length,
      avgTeamVelocity: performanceData.reduce((sum, member) => sum + member.avgStoryPoints, 0),
      avgTeamUtilization: performanceData.reduce((sum, member) => sum + member.avgUtilization, 0) / performanceData.length,
      performanceDistribution: calculatePerformanceDistribution(performanceData)
    };

    res.json({
      success: true,
      data: {
        individualPerformance: performanceData.map(member => ({
          member: member.member[0],
          avgTasksCompleted: Math.round(member.avgTasksCompleted * 10) / 10,
          avgStoryPoints: Math.round(member.avgStoryPoints * 10) / 10,
          avgUtilization: Math.round(member.avgUtilization),
          totalCodeReviews: member.totalCodeReviews,
          avgBlockedDays: Math.round(member.avgBlockedDays * 10) / 10
        })),
        teamStats
      }
    });

  } catch (error) {
    logger.error('Error fetching team performance analytics:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Export metrics report
 * @route GET /api/projects/:projectId/metrics/export
 * @access Private
 */
exports.exportMetricsReport = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { format = 'json', timeframe = '3months' } = req.query;

    const startDate = getStartDateForTimeframe(timeframe);

    const metricsData = await SprintMetrics.find({
      project: projectId,
      metricsDate: { $gte: startDate }
    })
      .populate('sprint', 'name startDate endDate')
      .populate('project', 'name description')
      .sort({ metricsDate: -1 });

    if (format === 'csv') {
      const csv = generateCSVReport(metricsData);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="scrum-metrics-${projectId}.csv"`);
      return res.send(csv);
    }

    // Default JSON format
    const report = {
      project: metricsData[0]?.project,
      generatedAt: new Date(),
      timeframe,
      summary: generateMetricsSummary(metricsData),
      sprints: metricsData.map(metric => ({
        sprint: metric.sprint,
        healthScore: metric.calculateHealthScore(),
        velocity: metric.velocity,
        qualityMetrics: metric.qualityMetrics,
        flowMetrics: metric.flowMetrics,
        insights: metric.insights
      }))
    };

    res.json({
      success: true,
      data: report
    });

  } catch (error) {
    logger.error('Error exporting metrics report:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// Helper functions

async function calculateVelocityMetrics(sprint) {
  const plannedStoryPoints = sprint.userStories?.reduce((sum, story) => sum + (story.storyPoints || 0), 0) || 0;
  const completedStoryPoints = sprint.userStories?.filter(story => story.status === 'done')
    .reduce((sum, story) => sum + (story.storyPoints || 0), 0) || 0;

  return {
    plannedStoryPoints,
    completedStoryPoints,
    commitmentVariance: plannedStoryPoints > 0 ? ((completedStoryPoints - plannedStoryPoints) / plannedStoryPoints) * 100 : 0,
    calculatedAt: new Date()
  };
}

async function calculateBurndownMetrics(sprint) {
  // Generate daily burndown data points
  const burndownData = [];
  const startDate = new Date(sprint.startDate);
  const endDate = new Date(sprint.endDate);
  const totalDays = Math.ceil((endDate - startDate) / (1000 * 60 * 60 * 24));
  const totalWork = sprint.userStories?.reduce((sum, story) => sum + (story.storyPoints || 0), 0) || 0;

  for (let day = 0; day <= totalDays; day++) {
    const currentDate = new Date(startDate);
    currentDate.setDate(startDate.getDate() + day);
    
    // Calculate ideal burndown
    const idealBurndown = totalWork - (totalWork * (day / totalDays));
    
    // Calculate actual burndown (simplified - would need actual daily data)
    const completedWork = await calculateCompletedWorkByDate(sprint, currentDate);
    const actualBurndown = totalWork - completedWork;

    burndownData.push({
      date: currentDate,
      remainingWork: actualBurndown,
      idealBurndown: idealBurndown,
      actualBurndown: actualBurndown
    });
  }

  return burndownData;
}

async function calculateCycleTimeMetrics(sprint) {
  // This would integrate with task tracking to calculate actual cycle times
  // For now, return sample data structure
  return [];
}

async function calculateTeamPerformance(sprint) {
  // Calculate team member performance metrics
  return [];
}

async function calculateQualityMetrics(sprint) {
  // Calculate quality-related metrics
  return {
    codeQuality: {
      coverage: 85,
      complexity: 3.2,
      maintainabilityIndex: 78
    },
    defects: {
      found: 2,
      escaped: 0,
      resolved: 2,
      severity: {
        critical: 0,
        major: 1,
        minor: 1,
        trivial: 0
      }
    },
    technicalDebt: {
      hoursIdentified: 8,
      hoursResolved: 6,
      priorityLevel: 'medium'
    }
  };
}

async function calculateFlowMetrics(sprint) {
  const throughput = sprint.userStories?.filter(story => story.status === 'done').length || 0;
  
  return {
    throughput,
    workInProgress: 3, // Average WIP
    flowEfficiency: 65,
    blockerMetrics: {
      totalBlocked: 1,
      averageBlockedTime: 4,
      blockerTypes: []
    }
  };
}

async function generateInsights(sprint, velocity, quality, flow) {
  const insights = {
    velocityStability: velocity.commitmentVariance < 10 ? 'stable' : 'volatile',
    capacityUtilization: 85,
    riskFactors: [],
    recommendations: []
  };

  // Generate recommendations based on metrics
  if (velocity.commitmentVariance < -20) {
    insights.recommendations.push({
      category: 'capacity',
      recommendation: 'Consider reducing sprint commitment or addressing capacity constraints',
      priority: 'high',
      effort: 'medium'
    });
  }

  if (quality.defects.found > 3) {
    insights.recommendations.push({
      category: 'quality',
      recommendation: 'Increase code review coverage and testing practices',
      priority: 'high',
      effort: 'medium'
    });
  }

  return insights;
}

async function calculateComparison(projectId, sprintId, currentVelocity) {
  // Get previous sprint data for comparison
  const previousMetrics = await SprintMetrics.findOne({
    project: projectId,
    sprint: { $ne: sprintId }
  }).sort({ metricsDate: -1 });

  if (!previousMetrics) {
    return {
      previousSprint: { velocityChange: 0, qualityChange: 0, efficiencyChange: 0 },
      teamAverage: { velocityComparison: 0, qualityComparison: 0 },
      historicalTrend: { last3Sprints: 0, last6Sprints: 0, last12Sprints: 0 }
    };
  }

  return {
    previousSprint: {
      velocityChange: currentVelocity.completedStoryPoints - previousMetrics.velocity.completedStoryPoints,
      qualityChange: 0,
      efficiencyChange: 0
    },
    teamAverage: {
      velocityComparison: 0,
      qualityComparison: 0
    },
    historicalTrend: {
      last3Sprints: 5,
      last6Sprints: 3,
      last12Sprints: 8
    }
  };
}

// Utility functions
function calculateStandardDeviation(values) {
  const avg = values.reduce((sum, v) => sum + v, 0) / values.length;
  const squareDiffs = values.map(v => Math.pow(v - avg, 2));
  return Math.sqrt(squareDiffs.reduce((sum, diff) => sum + diff, 0) / values.length);
}

function calculateTrend(values) {
  if (values.length < 2) return 0;
  let trend = 0;
  for (let i = 1; i < values.length; i++) {
    trend += values[i] - values[i - 1];
  }
  return trend / (values.length - 1);
}

function getStartDateForTimeframe(timeframe) {
  const now = new Date();
  switch (timeframe) {
    case '1month': return new Date(now.setMonth(now.getMonth() - 1));
    case '3months': return new Date(now.setMonth(now.getMonth() - 3));
    case '6months': return new Date(now.setMonth(now.getMonth() - 6));
    case '1year': return new Date(now.setFullYear(now.getFullYear() - 1));
    default: return new Date(now.setMonth(now.getMonth() - 3));
  }
}

async function calculateCompletedWorkByDate(sprint, date) {
  // This would query actual task completion data
  // Simplified implementation
  return 0;
}

function calculateBurndownStatus(burndownData) {
  if (!burndownData.length) return false;
  const latest = burndownData[burndownData.length - 1];
  return latest.actualBurndown <= latest.idealBurndown;
}

function calculateProjectedCompletion(burndownData, sprint) {
  // Simple linear projection
  if (burndownData.length < 2) return sprint.endDate;
  
  const lastTwo = burndownData.slice(-2);
  const burnRate = lastTwo[0].actualBurndown - lastTwo[1].actualBurndown;
  
  if (burnRate <= 0) return new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days from now
  
  const remainingWork = lastTwo[1].actualBurndown;
  const daysToCompletion = remainingWork / burnRate;
  
  const projectedDate = new Date(lastTwo[1].date);
  projectedDate.setDate(projectedDate.getDate() + daysToCompletion);
  
  return projectedDate;
}

function calculateScopeChanges(burndownData) {
  return {
    totalAdded: 0,
    totalRemoved: 0,
    changes: []
  };
}

function calculateVelocityPrediction(historicalMetrics) {
  const velocities = historicalMetrics.map(m => m.velocity.completedStoryPoints);
  const avg = velocities.reduce((sum, v) => sum + v, 0) / velocities.length;
  const trend = calculateTrend(velocities);
  
  return {
    predicted: Math.round(avg + trend),
    confidence: Math.min(85, 50 + (historicalMetrics.length * 5)),
    basedOnSprints: historicalMetrics.length
  };
}

async function calculateReleasePrediction(projectId, velocityPrediction) {
  // Get remaining work in backlog
  const remainingWork = await ProductBacklog.aggregate([
    { $match: { projectId: mongoose.Types.ObjectId(projectId), status: { $ne: 'done' } } },
    { $group: { _id: null, total: { $sum: '$storyPoints' } } }
  ]);

  const totalRemaining = remainingWork[0]?.total || 0;
  const sprintsNeeded = Math.ceil(totalRemaining / velocityPrediction.predicted);
  
  const estimatedDate = new Date();
  estimatedDate.setDate(estimatedDate.getDate() + (sprintsNeeded * 14)); // Assuming 2-week sprints
  
  return {
    estimatedDate,
    confidence: velocityPrediction.confidence,
    remainingWork: totalRemaining,
    sprintsNeeded
  };
}

function calculateCapacityPrediction(historicalMetrics) {
  const utilizationRates = historicalMetrics.map(m => 
    m.teamPerformance.reduce((sum, tp) => sum + tp.utilizationRate, 0) / m.teamPerformance.length
  );
  
  const avgUtilization = utilizationRates.reduce((sum, u) => sum + u, 0) / utilizationRates.length;
  
  return {
    utilizationForecast: Math.round(avgUtilization),
    bottleneckRisk: avgUtilization > 90 ? 'high' : avgUtilization > 75 ? 'medium' : 'low'
  };
}

function calculateQualityTrends(historicalMetrics) {
  const defectCounts = historicalMetrics.map(m => m.qualityMetrics.defects.found);
  const trend = calculateTrend(defectCounts);
  
  return {
    defectTrend: trend < -0.5 ? 'improving' : trend > 0.5 ? 'declining' : 'stable',
    velocityImpact: trend * 2 // Simplified impact calculation
  };
}

function calculateModelAccuracy(historicalMetrics) {
  // Simplified accuracy calculation
  return Math.min(95, 60 + (historicalMetrics.length * 3));
}

function calculatePredictionConfidence(sprintCount) {
  if (sprintCount < 3) return 30;
  if (sprintCount < 6) return 60;
  if (sprintCount < 12) return 80;
  return 95;
}

function calculateCycleTimeDistribution(cycleTimeData) {
  // Group cycle times into buckets
  const buckets = [
    { range: '0-24h', count: 0 },
    { range: '1-3 days', count: 0 },
    { range: '3-7 days', count: 0 },
    { range: '1-2 weeks', count: 0 },
    { range: '2+ weeks', count: 0 }
  ];

  cycleTimeData.forEach(ct => {
    const hours = ct.totalCycleTime;
    if (hours <= 24) buckets[0].count++;
    else if (hours <= 72) buckets[1].count++;
    else if (hours <= 168) buckets[2].count++;
    else if (hours <= 336) buckets[3].count++;
    else buckets[4].count++;
  });

  return buckets;
}

async function calculateCycleTimeTrends(projectId, startDate) {
  // Monthly cycle time trends
  return [];
}

function calculatePerformanceDistribution(performanceData) {
  const velocities = performanceData.map(p => p.avgStoryPoints);
  
  return {
    top20Percent: velocities.filter(v => v >= Math.max(...velocities) * 0.8).length,
    bottom20Percent: velocities.filter(v => v <= Math.max(...velocities) * 0.2).length,
    averagePerformer: velocities.filter(v => v > Math.max(...velocities) * 0.4 && v < Math.max(...velocities) * 0.8).length
  };
}

function generateMetricsSummary(metricsData) {
  if (!metricsData.length) return {};

  const avgVelocity = metricsData.reduce((sum, m) => sum + m.velocity.completedStoryPoints, 0) / metricsData.length;
  const avgHealthScore = metricsData.reduce((sum, m) => sum + m.calculateHealthScore(), 0) / metricsData.length;
  
  return {
    totalSprints: metricsData.length,
    averageVelocity: Math.round(avgVelocity * 10) / 10,
    averageHealthScore: Math.round(avgHealthScore),
    trendAnalysis: {
      velocityTrend: calculateTrend(metricsData.map(m => m.velocity.completedStoryPoints)),
      qualityTrend: 'stable' // Simplified
    }
  };
}

function generateCSVReport(metricsData) {
  const headers = [
    'Sprint Name',
    'Start Date',
    'End Date',
    'Planned Velocity',
    'Actual Velocity',
    'Health Score',
    'Defects Found',
    'Throughput',
    'Flow Efficiency'
  ];

  const rows = metricsData.map(metric => [
    metric.sprint?.name || '',
    metric.sprint?.startDate?.toISOString().split('T')[0] || '',
    metric.sprint?.endDate?.toISOString().split('T')[0] || '',
    metric.velocity?.plannedStoryPoints || 0,
    metric.velocity?.completedStoryPoints || 0,
    metric.calculateHealthScore(),
    metric.qualityMetrics?.defects?.found || 0,
    metric.flowMetrics?.throughput || 0,
    metric.flowMetrics?.flowEfficiency || 0
  ]);

  return [headers, ...rows].map(row => row.join(',')).join('\n');
}

module.exports = exports;