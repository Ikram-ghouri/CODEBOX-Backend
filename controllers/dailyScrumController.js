const DailyScrum = require('../models/dailyScrum');
const Sprint = require('../models/sprint');
const User = require('../models/user');
const Project = require('../models/project');

// SCRUM Daily Scrum Controller
// Implements 15-minute timeboxed meetings for Development Team synchronization

// Get daily scrums for a project/sprint
const getDailyScrums = async (req, res) => {
  try {
    const { projectId, sprintId } = req.params;
    const { status, date, limit = 10, page = 1 } = req.query;

    let query = {};
    if (projectId) query.project = projectId;
    if (sprintId) query.sprint = sprintId;
    if (status) query.status = status;
    
    if (date) {
      const searchDate = new Date(date);
      const startOfDay = new Date(searchDate);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(searchDate);
      endOfDay.setHours(23, 59, 59, 999);
      
      query['meetingSchedule.scheduledDate'] = {
        $gte: startOfDay,
        $lte: endOfDay
      };
    }

    const meetings = await DailyScrum.find(query)
      .populate('sprint', 'sprintNumber startDate endDate status')
      .populate('project', 'name')
      .populate('developmentTeam.teamMembers.userId', 'name email role avatar')
      .populate('developmentTeam.scrumMaster', 'name email role avatar')
      .populate('developmentTeam.observers.userId', 'name email role')
      .populate('facilitatedBy', 'name email role')
      .sort({ 'meetingSchedule.scheduledDate': -1, 'meetingSchedule.scheduledTime': 1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await DailyScrum.countDocuments(query);

    res.json({
      success: true,
      data: {
        meetings,
        pagination: {
          current: page,
          total: Math.ceil(total / limit),
          count: meetings.length,
          totalRecords: total
        }
      }
    });
  } catch (error) {
    console.error('Error fetching daily scrums:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch daily scrums',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// Get today's meetings for user
const getTodaysMeetings = async (req, res) => {
  try {
    const userId = req.user.id;
    const { date } = req.query;
    
    const searchDate = date ? new Date(date) : new Date();
    const meetings = await DailyScrum.getTodaysMeetings(userId, searchDate);

    res.json({
      success: true,
      data: meetings
    });
  } catch (error) {
    console.error('Error fetching today\'s meetings:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch today\'s meetings',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// Create daily scrum meeting
const createDailyScrum = async (req, res) => {
  try {
    const {
      sprintId,
      projectId,
      meetingSchedule,
      developmentTeam,
      recurringPattern
    } = req.body;

    // Validate sprint exists and is active
    const sprint = await Sprint.findById(sprintId);
    if (!sprint) {
      return res.status(404).json({
        success: false,
        message: 'Sprint not found'
      });
    }

    if (sprint.status !== 'active') {
      return res.status(400).json({
        success: false,
        message: 'Daily Scrums can only be created for active sprints'
      });
    }

    // Ensure 15-minute timebox
    if (meetingSchedule.duration > 15) {
      return res.status(400).json({
        success: false,
        message: 'Daily Scrum duration cannot exceed 15 minutes (SCRUM guideline)'
      });
    }

    const meetingData = {
      sprint: sprintId,
      project: projectId,
      meetingSchedule: {
        ...meetingSchedule,
        duration: Math.min(meetingSchedule.duration || 15, 15) // Enforce 15-minute max
      },
      developmentTeam: {
        scrumMaster: developmentTeam.scrumMaster,
        teamMembers: developmentTeam.teamMembers.map(member => ({
          ...member,
          attendance: 'absent', // Default until meeting starts
          speakingTime: 0,
          impedimentsRaised: 0,
          commitmentsMade: 0
        })),
        observers: developmentTeam.observers || []
      },
      recurringPattern: recurringPattern || {
        isRecurring: true,
        frequency: 'weekdays-only',
        daysOfWeek: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
        autoGenerate: true
      },
      createdBy: req.user.id,
      facilitatedBy: developmentTeam.scrumMaster || req.user.id,
      status: 'scheduled'
    };

    const meeting = new DailyScrum(meetingData);
    await meeting.save();

    const populatedMeeting = await DailyScrum.findById(meeting._id)
      .populate('sprint', 'sprintNumber startDate endDate')
      .populate('project', 'name')
      .populate('developmentTeam.teamMembers.userId', 'name email role');

    res.status(201).json({
      success: true,
      message: 'Daily Scrum created successfully',
      data: populatedMeeting
    });
  } catch (error) {
    console.error('Error creating daily scrum:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create daily scrum',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// Generate daily scrums for entire sprint
const generateSprintDailyScrums = async (req, res) => {
  try {
    const { sprintId } = req.params;
    const { projectId, facilitatorId, meetingTime = '09:00', skipWeekends = true } = req.body;

    const sprint = await Sprint.findById(sprintId);
    if (!sprint) {
      return res.status(404).json({
        success: false,
        message: 'Sprint not found'
      });
    }

    // Check if meetings already exist
    const existingMeetings = await DailyScrum.find({ sprint: sprintId });
    if (existingMeetings.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Daily Scrums already exist for this sprint'
      });
    }

    const meetings = [];
    const startDate = new Date(sprint.startDate);
    const endDate = new Date(sprint.endDate);
    const currentDate = new Date(startDate);
    let sprintDay = 1;

    while (currentDate < endDate) {
      // Skip weekends if requested
      const isWeekend = currentDate.getDay() === 0 || currentDate.getDay() === 6;
      if (!skipWeekends || !isWeekend) {
        const remainingDays = Math.ceil((endDate - currentDate) / (1000 * 60 * 60 * 24));
        
        const meeting = new DailyScrum({
          sprint: sprintId,
          project: projectId,
          meetingSchedule: {
            scheduledDate: new Date(currentDate),
            scheduledTime: meetingTime,
            timeZone: 'UTC',
            duration: 15,
            location: 'virtual'
          },
          sprintContext: {
            sprintDay,
            remainingDays: Math.max(0, remainingDays - 1)
          },
          createdBy: req.user.id,
          facilitatedBy: facilitatorId || req.user.id,
          status: 'scheduled'
        });
        
        meetings.push(meeting);
        sprintDay++;
      }
      
      currentDate.setDate(currentDate.getDate() + 1);
    }

    const savedMeetings = await DailyScrum.insertMany(meetings);

    res.status(201).json({
      success: true,
      message: `Generated ${savedMeetings.length} Daily Scrum meetings for sprint`,
      data: {
        meetingsCreated: savedMeetings.length,
        sprintDuration: sprintDay - 1,
        meetings: savedMeetings
      }
    });
  } catch (error) {
    console.error('Error generating sprint daily scrums:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate sprint daily scrums',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// Start daily scrum meeting
const startMeeting = async (req, res) => {
  try {
    const { meetingId } = req.params;
    const { attendees } = req.body;

    const meeting = await DailyScrum.findById(meetingId);
    if (!meeting) {
      return res.status(404).json({
        success: false,
        message: 'Daily Scrum meeting not found'
      });
    }

    if (meeting.status !== 'scheduled') {
      return res.status(400).json({
        success: false,
        message: 'Meeting can only be started from scheduled status'
      });
    }

    // Update attendance
    if (attendees && attendees.length > 0) {
      meeting.developmentTeam.teamMembers.forEach(member => {
        const attendance = attendees.find(a => a.userId.toString() === member.userId.toString());
        if (attendance) {
          member.attendance = attendance.status;
          member.joinTime = new Date();
        }
      });
    }

    await meeting.startMeeting();

    const updatedMeeting = await DailyScrum.findById(meetingId)
      .populate('developmentTeam.teamMembers.userId', 'name email role');

    res.json({
      success: true,
      message: 'Daily Scrum meeting started',
      data: updatedMeeting
    });
  } catch (error) {
    console.error('Error starting meeting:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to start meeting',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// Add yesterday update
const addYesterdayUpdate = async (req, res) => {
  try {
    const { meetingId } = req.params;
    const { teamMemberId, accomplishments, challenges, learnings, speakingDuration } = req.body;

    const meeting = await DailyScrum.findById(meetingId);
    if (!meeting) {
      return res.status(404).json({
        success: false,
        message: 'Daily Scrum meeting not found'
      });
    }

    if (meeting.status !== 'in-progress') {
      return res.status(400).json({
        success: false,
        message: 'Can only add updates to meetings in progress'
      });
    }

    // Find existing update or create new one
    let existingUpdate = meeting.meetingStructure.yesterdayUpdates.find(
      update => update.teamMemberId.toString() === teamMemberId.toString()
    );

    if (existingUpdate) {
      existingUpdate.accomplishments = accomplishments;
      existingUpdate.challenges = challenges || [];
      existingUpdate.learnings = learnings || [];
      existingUpdate.speakingDuration = speakingDuration || 0;
    } else {
      meeting.meetingStructure.yesterdayUpdates.push({
        teamMemberId,
        accomplishments: accomplishments || [],
        challenges: challenges || [],
        learnings: learnings || [],
        speakingDuration: speakingDuration || 0
      });
    }

    // Update speaking time tracking
    if (speakingDuration) {
      await meeting.updateMemberSpeakingTime(teamMemberId, speakingDuration);
    }

    await meeting.save();

    res.json({
      success: true,
      message: 'Yesterday update added successfully',
      data: meeting.meetingStructure.yesterdayUpdates
    });
  } catch (error) {
    console.error('Error adding yesterday update:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add yesterday update',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// Add today plan
const addTodayPlan = async (req, res) => {
  try {
    const { meetingId } = req.params;
    const { teamMemberId, plannedTasks, goals, collaborationNeeds, speakingDuration } = req.body;

    const meeting = await DailyScrum.findById(meetingId);
    if (!meeting) {
      return res.status(404).json({
        success: false,
        message: 'Daily Scrum meeting not found'
      });
    }

    if (meeting.status !== 'in-progress') {
      return res.status(400).json({
        success: false,
        message: 'Can only add plans to meetings in progress'
      });
    }

    // Find existing plan or create new one
    let existingPlan = meeting.meetingStructure.todayPlans.find(
      plan => plan.teamMemberId.toString() === teamMemberId.toString()
    );

    if (existingPlan) {
      existingPlan.plannedTasks = plannedTasks;
      existingPlan.goals = goals || [];
      existingPlan.collaborationNeeds = collaborationNeeds || [];
      existingPlan.speakingDuration = speakingDuration || 0;
    } else {
      meeting.meetingStructure.todayPlans.push({
        teamMemberId,
        plannedTasks: plannedTasks || [],
        goals: goals || [],
        collaborationNeeds: collaborationNeeds || [],
        speakingDuration: speakingDuration || 0
      });
    }

    // Update speaking time tracking
    if (speakingDuration) {
      await meeting.updateMemberSpeakingTime(teamMemberId, speakingDuration);
    }

    await meeting.save();

    res.json({
      success: true,
      message: 'Today plan added successfully',
      data: meeting.meetingStructure.todayPlans
    });
  } catch (error) {
    console.error('Error adding today plan:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add today plan',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// Add impediment
const addImpediment = async (req, res) => {
  try {
    const { meetingId } = req.params;
    const impedimentData = req.body;

    const meeting = await DailyScrum.findById(meetingId);
    if (!meeting) {
      return res.status(404).json({
        success: false,
        message: 'Daily Scrum meeting not found'
      });
    }

    if (meeting.status !== 'in-progress') {
      return res.status(400).json({
        success: false,
        message: 'Can only add impediments to meetings in progress'
      });
    }

    impedimentData.raisedBy = req.user.id;
    await meeting.addImpediment(impedimentData);

    // Update member impediment count
    const member = meeting.developmentTeam.teamMembers.find(
      m => m.userId.toString() === req.user.id.toString()
    );
    if (member) {
      member.impedimentsRaised = (member.impedimentsRaised || 0) + 1;
      await meeting.save();
    }

    res.json({
      success: true,
      message: 'Impediment added successfully',
      data: meeting.meetingStructure.impediments[meeting.meetingStructure.impediments.length - 1]
    });
  } catch (error) {
    console.error('Error adding impediment:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add impediment',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// Timer intervention
const recordTimerIntervention = async (req, res) => {
  try {
    const { meetingId } = req.params;
    const { type, memberWarned, action, facilitatorNotes } = req.body;

    const meeting = await DailyScrum.findById(meetingId);
    if (!meeting) {
      return res.status(404).json({
        success: false,
        message: 'Daily Scrum meeting not found'
      });
    }

    if (meeting.status !== 'in-progress') {
      return res.status(400).json({
        success: false,
        message: 'Timer interventions can only be recorded during active meetings'
      });
    }

    await meeting.recordTimerIntervention({
      type,
      memberWarned,
      action,
      facilitatorNotes
    });

    res.json({
      success: true,
      message: 'Timer intervention recorded',
      data: meeting.timeboxing.timerInterventions[meeting.timeboxing.timerInterventions.length - 1]
    });
  } catch (error) {
    console.error('Error recording timer intervention:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to record timer intervention',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// End daily scrum meeting
const endMeeting = async (req, res) => {
  try {
    const { meetingId } = req.params;
    const { 
      meetingEffectiveness, 
      artifacts, 
      actionItems,
      overtimeReason 
    } = req.body;

    const meeting = await DailyScrum.findById(meetingId);
    if (!meeting) {
      return res.status(404).json({
        success: false,
        message: 'Daily Scrum meeting not found'
      });
    }

    if (meeting.status !== 'in-progress') {
      return res.status(400).json({
        success: false,
        message: 'Can only end meetings that are in progress'
      });
    }

    // Record overtime reason if applicable
    if (overtimeReason) {
      meeting.timeboxing.overtimeReason = overtimeReason;
    }

    // Update meeting effectiveness
    if (meetingEffectiveness) {
      meeting.meetingEffectiveness = {
        ...meeting.meetingEffectiveness,
        ...meetingEffectiveness
      };
    }

    // Add artifacts
    if (artifacts) {
      meeting.artifacts = {
        ...meeting.artifacts,
        ...artifacts
      };
    }

    // Add action items
    if (actionItems && actionItems.length > 0) {
      actionItems.forEach(item => {
        const actionId = `ACT-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        meeting.actionItems.push({
          id: actionId,
          ...item,
          status: 'open'
        });
      });
    }

    await meeting.endMeeting();

    const completedMeeting = await DailyScrum.findById(meetingId)
      .populate('developmentTeam.teamMembers.userId', 'name email role')
      .populate('actionItems.assignee', 'name email role');

    res.json({
      success: true,
      message: 'Daily Scrum meeting completed',
      data: {
        meeting: completedMeeting,
        effectivenessScore: completedMeeting.effectivenessScore,
        timeboxComplianceScore: completedMeeting.timeboxComplianceScore,
        participationScore: completedMeeting.participationScore
      }
    });
  } catch (error) {
    console.error('Error ending meeting:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to end meeting',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// Get team effectiveness metrics
const getTeamEffectivenessMetrics = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { timeframe = 30 } = req.query;

    const metrics = await DailyScrum.getTeamEffectivenessMetrics(projectId, parseInt(timeframe));

    // Get additional insights
    const recentMeetings = await DailyScrum.find({
      project: projectId,
      status: 'completed',
      createdAt: { $gte: new Date(Date.now() - timeframe * 24 * 60 * 60 * 1000) }
    }).sort({ createdAt: -1 });

    const impedimentTrends = recentMeetings.reduce((acc, meeting) => {
      const impediments = meeting.meetingStructure?.impediments || [];
      impediments.forEach(imp => {
        acc[imp.category] = (acc[imp.category] || 0) + 1;
      });
      return acc;
    }, {});

    const timeboxTrends = recentMeetings.map(meeting => ({
      date: meeting.meetingSchedule.scheduledDate,
      actualDuration: meeting.timeboxing?.actualDuration || 0,
      targetDuration: meeting.meetingSchedule.duration,
      compliance: meeting.timeboxing?.timeboxCompliance
    }));

    res.json({
      success: true,
      data: {
        ...metrics,
        impedimentTrends,
        timeboxTrends,
        analysisTimeframe: timeframe
      }
    });
  } catch (error) {
    console.error('Error getting team effectiveness metrics:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get team effectiveness metrics',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// Update action item status
const updateActionItemStatus = async (req, res) => {
  try {
    const { meetingId, actionId } = req.params;
    const { status, resolutionNotes } = req.body;

    const meeting = await DailyScrum.findById(meetingId);
    if (!meeting) {
      return res.status(404).json({
        success: false,
        message: 'Daily Scrum meeting not found'
      });
    }

    const actionItem = meeting.actionItems.find(item => item.id === actionId);
    if (!actionItem) {
      return res.status(404).json({
        success: false,
        message: 'Action item not found'
      });
    }

    actionItem.status = status;
    if (resolutionNotes) {
      actionItem.resolutionNotes = resolutionNotes;
    }
    
    if (status === 'completed') {
      actionItem.completedDate = new Date();
    }

    await meeting.save();

    res.json({
      success: true,
      message: 'Action item status updated',
      data: actionItem
    });
  } catch (error) {
    console.error('Error updating action item status:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update action item status',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// Update impediment status
const updateImpedimentStatus = async (req, res) => {
  try {
    const { meetingId, impedimentId } = req.params;
    const { status, resolutionNotes, assignedTo } = req.body;

    const meeting = await DailyScrum.findById(meetingId);
    if (!meeting) {
      return res.status(404).json({
        success: false,
        message: 'Daily Scrum meeting not found'
      });
    }

    const impediment = meeting.meetingStructure.impediments.find(
      imp => imp.impedimentId === impedimentId
    );
    
    if (!impediment) {
      return res.status(404).json({
        success: false,
        message: 'Impediment not found'
      });
    }

    impediment.status = status;
    if (resolutionNotes) {
      impediment.resolutionNotes = resolutionNotes;
    }
    if (assignedTo) {
      impediment.assignedTo = assignedTo;
    }
    
    if (status === 'resolved' || status === 'closed') {
      impediment.resolvedDate = new Date();
    }

    await meeting.save();

    res.json({
      success: true,
      message: 'Impediment status updated',
      data: impediment
    });
  } catch (error) {
    console.error('Error updating impediment status:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update impediment status',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

module.exports = {
  getDailyScrums,
  getTodaysMeetings,
  createDailyScrum,
  generateSprintDailyScrums,
  startMeeting,
  addYesterdayUpdate,
  addTodayPlan,
  addImpediment,
  recordTimerIntervention,
  endMeeting,
  getTeamEffectivenessMetrics,
  updateActionItemStatus,
  updateImpedimentStatus
};