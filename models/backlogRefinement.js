const mongoose = require('mongoose');

/**
 * Product Backlog Refinement Session Schema
 * Implements the SCRUM requirement for 5-10% Sprint capacity dedicated to backlog refinement
 * As per SCRUM Primer: "five or ten percent of each Sprint must be dedicated by the Team to refining the Product Backlog"
 */

const refinementItemSchema = new mongoose.Schema({
  backlogItem: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ProductBacklog',
    required: true
  },
  activityType: {
    type: String,
    enum: ['estimation', 'breakdown', 'clarification', 'acceptance-criteria', 'dependency-analysis', 'risk-assessment'],
    required: true
  },
  timeSpent: {
    type: Number, // minutes
    required: true,
    min: 1
  },
  participants: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: ['product-owner', 'scrum-master', 'developer', 'tester', 'analyst', 'designer'] },
    contribution: { type: String, maxlength: 500 }
  }],
  outcomes: {
    estimationChanged: { type: Boolean, default: false },
    newStoryPoints: { type: Number },
    splitIntoSmallerItems: { type: Boolean, default: false },
    acceptanceCriteriaUpdated: { type: Boolean, default: false },
    dependenciesIdentified: [{ 
      dependency: { type: mongoose.Schema.Types.ObjectId, ref: 'ProductBacklog' },
      type: { type: String, enum: ['blocks', 'blocked-by', 'related'] }
    }],
    risksIdentified: [{
      risk: { type: String, required: true },
      severity: { type: String, enum: ['low', 'medium', 'high', 'critical'] },
      mitigation: { type: String }
    }]
  },
  notes: { type: String, maxlength: 2000 }
}, { _id: false });

const BacklogRefinementSessionSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Refinement session title is required'],
    trim: true,
    maxlength: [200, 'Title cannot exceed 200 characters']
  },
  
  // Session context
  project: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Project',
    required: [true, 'Project is required'],
    index: true
  },
  sprint: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Sprint',
    required: [true, 'Current Sprint is required'],
    index: true
  },
  
  // Session timing - enforce 5-10% Sprint capacity rule
  scheduledStartTime: {
    type: Date,
    required: true
  },
  scheduledEndTime: {
    type: Date,
    required: true
  },
  actualStartTime: Date,
  actualEndTime: Date,
  
  // Sprint capacity allocation tracking
  sprintCapacityPercentage: {
    type: Number,
    required: true,
    min: 5,
    max: 10,
    validate: {
      validator: function(value) {
        return value >= 5 && value <= 10;
      },
      message: 'Refinement must use 5-10% of Sprint capacity as per SCRUM guidelines'
    }
  },
  allocatedHours: {
    type: Number,
    required: true,
    min: 0.5
  },
  
  // Facilitator and participants
  facilitator: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  attendees: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: ['product-owner', 'scrum-master', 'developer', 'tester', 'analyst', 'designer'] },
    attended: { type: Boolean, default: false },
    preparationLevel: { type: String, enum: ['well-prepared', 'somewhat-prepared', 'unprepared'] }
  }],
  
  // Session focus and goals
  sessionType: {
    type: String,
    enum: ['regular-grooming', 'estimation-session', 'story-splitting', 'epic-breakdown', 'dependency-mapping', 'risk-assessment'],
    default: 'regular-grooming'
  },
  focusArea: {
    type: String,
    enum: ['next-sprint', 'upcoming-sprints', 'epic-breakdown', 'technical-debt', 'dependencies'],
    default: 'next-sprint'
  },
  goals: [{
    goal: { type: String, required: true },
    achieved: { type: Boolean, default: false },
    notes: { type: String }
  }],
  
  // Items refined in this session
  refinedItems: [refinementItemSchema],
  
  // Session outcomes and metrics
  sessionSummary: {
    totalItemsRefined: { type: Number, default: 0 },
    itemsEstimated: { type: Number, default: 0 },
    itemsSplit: { type: Number, default: 0 },
    newItemsCreated: { type: Number, default: 0 },
    dependenciesIdentified: { type: Number, default: 0 },
    risksIdentified: { type: Number, default: 0 },
    averageItemComplexity: { type: String, enum: ['low', 'medium', 'high'] }
  },
  
  // Team feedback and effectiveness
  sessionEffectiveness: {
    productOwnerSatisfaction: { type: Number, min: 1, max: 5 },
    teamSatisfaction: { type: Number, min: 1, max: 5 },
    clarityImprovement: { type: Number, min: 1, max: 5 },
    estimationConfidence: { type: Number, min: 1, max: 5 },
    overallEffectiveness: { type: Number, min: 1, max: 5 }
  },
  
  // Follow-up actions
  actionItems: [{
    description: { type: String, required: true },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    dueDate: { type: Date, required: true },
    priority: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
    status: { type: String, enum: ['open', 'in-progress', 'completed'], default: 'open' },
    completedAt: Date
  }],
  
  // Next session planning
  nextSessionRecommendations: {
    suggestedFocus: { type: String },
    recommendedDuration: { type: Number }, // minutes
    keyItemsToRefine: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ProductBacklog' }],
    preparationRequired: [{ type: String }]
  },
  
  status: {
    type: String,
    enum: ['scheduled', 'in-progress', 'completed', 'cancelled'],
    default: 'scheduled'
  },
  
  // Compliance tracking
  complianceMetrics: {
    scrumGuidelinesMet: { type: Boolean, default: false },
    capacityAllocationCorrect: { type: Boolean, default: false },
    productOwnerParticipation: { type: Boolean, default: false },
    teamEngagement: { type: Number, min: 0, max: 100 } // percentage
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for efficient querying
BacklogRefinementSessionSchema.index({ project: 1, sprint: 1 });
BacklogRefinementSessionSchema.index({ scheduledStartTime: 1 });
BacklogRefinementSessionSchema.index({ status: 1 });
BacklogRefinementSessionSchema.index({ facilitator: 1 });

// Virtual for session duration in minutes
BacklogRefinementSessionSchema.virtual('actualDurationMinutes').get(function() {
  if (!this.actualStartTime || !this.actualEndTime) return 0;
  return Math.round((this.actualEndTime - this.actualStartTime) / (1000 * 60));
});

// Virtual for scheduled duration in minutes
BacklogRefinementSessionSchema.virtual('scheduledDurationMinutes').get(function() {
  if (!this.scheduledStartTime || !this.scheduledEndTime) return 0;
  return Math.round((this.scheduledEndTime - this.scheduledStartTime) / (1000 * 60));
});

// Virtual for capacity utilization percentage
BacklogRefinementSessionSchema.virtual('capacityUtilization').get(function() {
  const actual = this.actualDurationMinutes;
  const allocated = this.allocatedHours * 60;
  if (!allocated) return 0;
  return Math.round((actual / allocated) * 100);
});

// Instance method to start session
BacklogRefinementSessionSchema.methods.startSession = function() {
  if (this.status !== 'scheduled') {
    throw new Error('Only scheduled sessions can be started');
  }
  this.status = 'in-progress';
  this.actualStartTime = new Date();
  return this.save();
};

// Instance method to complete session
BacklogRefinementSessionSchema.methods.completeSession = function(sessionSummary, effectiveness, actionItems) {
  if (this.status !== 'in-progress') {
    throw new Error('Only active sessions can be completed');
  }
  
  this.status = 'completed';
  this.actualEndTime = new Date();
  
  if (sessionSummary) {
    this.sessionSummary = { ...this.sessionSummary, ...sessionSummary };
  }
  
  if (effectiveness) {
    this.sessionEffectiveness = { ...this.sessionEffectiveness, ...effectiveness };
  }
  
  if (actionItems) {
    this.actionItems = actionItems;
  }
  
  // Update compliance metrics
  this.updateComplianceMetrics();
  
  return this.save();
};

// Instance method to add refined item
BacklogRefinementSessionSchema.methods.addRefinedItem = function(itemData) {
  this.refinedItems.push(itemData);
  this.sessionSummary.totalItemsRefined = this.refinedItems.length;
  
  // Update specific counters
  if (itemData.activityType === 'estimation') {
    this.sessionSummary.itemsEstimated++;
  }
  if (itemData.outcomes.splitIntoSmallerItems) {
    this.sessionSummary.itemsSplit++;
  }
  if (itemData.outcomes.dependenciesIdentified?.length > 0) {
    this.sessionSummary.dependenciesIdentified += itemData.outcomes.dependenciesIdentified.length;
  }
  if (itemData.outcomes.risksIdentified?.length > 0) {
    this.sessionSummary.risksIdentified += itemData.outcomes.risksIdentified.length;
  }
  
  return this.save();
};

// Instance method to update compliance metrics
BacklogRefinementSessionSchema.methods.updateComplianceMetrics = function() {
  // Check SCRUM guidelines compliance
  const hasCorrectCapacity = this.sprintCapacityPercentage >= 5 && this.sprintCapacityPercentage <= 10;
  const hasProductOwner = this.attendees.some(a => a.role === 'product-owner' && a.attended);
  const hasTeamMembers = this.attendees.filter(a => a.attended).length >= 3;
  
  this.complianceMetrics = {
    scrumGuidelinesMet: hasCorrectCapacity && hasProductOwner && hasTeamMembers,
    capacityAllocationCorrect: hasCorrectCapacity,
    productOwnerParticipation: hasProductOwner,
    teamEngagement: Math.round((this.attendees.filter(a => a.attended).length / this.attendees.length) * 100)
  };
};

// Static method to get Sprint refinement allocation
BacklogRefinementSessionSchema.statics.getSprintRefinementAllocation = async function(sprintId) {
  const sessions = await this.find({ sprint: sprintId });
  const totalAllocatedHours = sessions.reduce((sum, session) => sum + (session.allocatedHours || 0), 0);
  const totalActualHours = sessions.reduce((sum, session) => sum + (session.actualDurationMinutes || 0) / 60, 0);
  
  return {
    totalSessions: sessions.length,
    totalAllocatedHours,
    totalActualHours,
    averageCapacityPercentage: sessions.length > 0 ? 
      sessions.reduce((sum, s) => sum + s.sprintCapacityPercentage, 0) / sessions.length : 0,
    complianceRate: sessions.filter(s => s.complianceMetrics?.scrumGuidelinesMet).length / sessions.length * 100
  };
};

// Static method to schedule regular refinement sessions for a Sprint
BacklogRefinementSessionSchema.statics.scheduleSprintRefinementSessions = async function(sprintId, sprintCapacityHours) {
  const Sprint = mongoose.model('Sprint');
  const sprint = await Sprint.findById(sprintId);
  
  if (!sprint) throw new Error('Sprint not found');
  
  // Calculate refinement allocation (7.5% of Sprint capacity as recommended middle ground)
  const refinementPercentage = 7.5;
  const totalRefinementHours = (sprintCapacityHours * refinementPercentage) / 100;
  
  // Schedule 2-3 sessions throughout the Sprint
  const sessionsCount = sprint.durationDays > 14 ? 3 : 2;
  const hoursPerSession = totalRefinementHours / sessionsCount;
  
  const sessions = [];
  for (let i = 0; i < sessionsCount; i++) {
    const sessionDate = new Date(sprint.startDate);
    sessionDate.setDate(sessionDate.getDate() + (i + 1) * Math.floor(sprint.durationDays / (sessionsCount + 1)));
    
    const startTime = new Date(sessionDate);
    startTime.setHours(14, 0, 0, 0); // 2 PM default
    
    const endTime = new Date(startTime);
    endTime.setTime(endTime.getTime() + (hoursPerSession * 60 * 60 * 1000));
    
    sessions.push({
      title: `Sprint ${sprint.sprintNumber} - Backlog Refinement #${i + 1}`,
      project: sprint.project,
      sprint: sprintId,
      scheduledStartTime: startTime,
      scheduledEndTime: endTime,
      sprintCapacityPercentage: refinementPercentage,
      allocatedHours: hoursPerSession,
      sessionType: 'regular-grooming',
      focusArea: i === 0 ? 'next-sprint' : 'upcoming-sprints',
      goals: [
        { goal: 'Refine and estimate upcoming backlog items', achieved: false },
        { goal: 'Clarify acceptance criteria and dependencies', achieved: false },
        { goal: 'Identify risks and technical considerations', achieved: false }
      ]
    });
  }
  
  return this.insertMany(sessions);
};

// Pre-save middleware for validation
BacklogRefinementSessionSchema.pre('save', function(next) {
  // Validate scheduled time makes sense
  if (this.scheduledStartTime && this.scheduledEndTime && this.scheduledStartTime >= this.scheduledEndTime) {
    return next(new Error('End time must be after start time'));
  }
  
  // Update total items refined count
  if (this.refinedItems) {
    this.sessionSummary.totalItemsRefined = this.refinedItems.length;
  }
  
  next();
});

module.exports = mongoose.model('BacklogRefinementSession', BacklogRefinementSessionSchema);