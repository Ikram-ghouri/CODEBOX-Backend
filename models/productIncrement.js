const mongoose = require('mongoose');

/**
 * Product Increment Schema
 * Represents a potentially shippable product increment from a Sprint
 * Following SCRUM and Jira methodology
 */

const incrementItemSchema = new mongoose.Schema({
  productBacklogItem: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ProductBacklog',
    required: true
  },
  completedFeatures: [{
    feature: { type: String, required: true },
    description: { type: String },
    completedAt: { type: Date, default: Date.now },
    completedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
  }],
  defintionOfDoneCriteria: [{
    criteria: { type: String, required: true },
    isMet: { type: Boolean, default: false },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    verifiedAt: { type: Date },
    evidence: { type: String }, // Link to test results, demo, etc.
    notes: { type: String }
  }]
}, { _id: false });

const stakeholderFeedbackSchema = new mongoose.Schema({
  stakeholder: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  feedback: {
    type: String,
    required: true,
    maxlength: [2000, 'Feedback cannot exceed 2000 characters']
  },
  rating: {
    type: Number,
    min: 1,
    max: 5,
    required: true
  },
  category: {
    type: String,
    enum: ['functionality', 'usability', 'performance', 'design', 'value', 'other'],
    default: 'functionality'
  },
  actionRequired: {
    type: Boolean,
    default: false
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'critical'],
    default: 'medium'
  },
  providedAt: {
    type: Date,
    default: Date.now
  }
}, { _id: false });

const ProductIncrementSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Product Increment title is required'],
    trim: true,
    maxlength: [200, 'Title cannot exceed 200 characters']
  },
  description: {
    type: String,
    required: [true, 'Product Increment description is required'],
    trim: true,
    maxlength: [2000, 'Description cannot exceed 2000 characters']
  },
  
  // Core SCRUM relationships
  sprint: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Sprint',
    required: [true, 'Sprint is required'],
    index: true
  },
  project: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Project', 
    required: [true, 'Project is required'],
    index: true
  },
  productGoal: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ProductGoal',
    required: [true, 'Product Goal is required']
  },

  // Increment content
  incrementItems: [incrementItemSchema],
  
  // Working software characteristics
  isPotentiallyShippable: {
    type: Boolean,
    default: false,
    index: true
  },
  shippingReadiness: {
    type: String,
    enum: ['not-ready', 'needs-review', 'ready-to-ship', 'shipped'],
    default: 'not-ready',
    index: true
  },
  
  // Definition of Done compliance
  definitionOfDoneMet: {
    type: Boolean,
    default: false,
    index: true
  },
  dodCompletionPercentage: {
    type: Number,
    min: 0,
    max: 100,
    default: 0
  },
  
  // Business value
  businessValue: {
    type: Number,
    min: [0, 'Business value cannot be negative'],
    max: [100, 'Business value cannot exceed 100'],
    default: 0
  },
  valueRealization: {
    measuredValue: { type: Number, default: 0 },
    metrics: [{ 
      name: String, 
      value: Number, 
      unit: String,
      measuredAt: { type: Date, default: Date.now }
    }],
    roi: { type: Number, default: 0 }
  },
  
  // Demonstration and validation
  demoDetails: {
    conductedAt: { type: Date },
    conductedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    attendees: [{ 
      user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      role: { type: String, enum: ['stakeholder', 'team-member', 'product-owner', 'scrum-master'] }
    }],
    demoNotes: { type: String, maxlength: 2000 },
    videoRecording: { type: String }, // URL to demo recording
    screenshots: [{ type: String }], // URLs to screenshots
    feedback: [stakeholderFeedbackSchema]
  },
  
  // Quality assurance
  qualityMetrics: {
    testCoverage: { type: Number, min: 0, max: 100, default: 0 },
    bugCount: { type: Number, min: 0, default: 0 },
    criticalBugs: { type: Number, min: 0, default: 0 },
    performanceScore: { type: Number, min: 0, max: 100, default: 0 },
    securityScanPassed: { type: Boolean, default: false },
    accessibilityScore: { type: Number, min: 0, max: 100, default: 0 }
  },
  
  // Release information
  releaseInfo: {
    version: { type: String, trim: true },
    releaseNotes: { type: String, maxlength: 5000 },
    deploymentEnvironment: { 
      type: String, 
      enum: ['development', 'staging', 'production'],
      default: 'development'
    },
    deployedAt: { type: Date },
    deployedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    rollbackPlan: { type: String, maxlength: 1000 }
  },
  
  // Tracking
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  lastUpdatedAt: {
    type: Date,
    default: Date.now
  },
  
  // Status tracking
  status: {
    type: String,
    enum: ['in-progress', 'ready-for-review', 'reviewed', 'accepted', 'rejected', 'shipped'],
    default: 'in-progress',
    index: true
  },
  acceptedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  acceptedAt: {
    type: Date
  },
  rejectionReason: {
    type: String,
    maxlength: 1000
  }
});

// Indexes for performance
ProductIncrementSchema.index({ sprint: 1, project: 1 });
ProductIncrementSchema.index({ createdAt: -1 });
ProductIncrementSchema.index({ status: 1, shippingReadiness: 1 });
ProductIncrementSchema.index({ isPotentiallyShippable: 1, definitionOfDoneMet: 1 });

// Virtual for completion status
ProductIncrementSchema.virtual('completionStatus').get(function() {
  return {
    dodMet: this.definitionOfDoneMet,
    dodPercentage: this.dodCompletionPercentage,
    potentiallyShippable: this.isPotentiallyShippable,
    businessValueRealized: this.valueRealization.measuredValue,
    qualityScore: (this.qualityMetrics.testCoverage + this.qualityMetrics.performanceScore + this.qualityMetrics.accessibilityScore) / 3
  };
});

// Instance method to mark as potentially shippable
ProductIncrementSchema.methods.markAsPotentiallyShippable = function() {
  if (this.definitionOfDoneMet && this.dodCompletionPercentage >= 100) {
    this.isPotentiallyShippable = true;
    this.shippingReadiness = 'ready-to-ship';
    this.lastUpdatedAt = new Date();
    return this.save();
  }
  throw new Error('Cannot mark as potentially shippable: Definition of Done not met');
};

// Instance method to add stakeholder feedback
ProductIncrementSchema.methods.addStakeholderFeedback = function(stakeholderId, feedback, rating, category = 'functionality') {
  this.demoDetails.feedback.push({
    stakeholder: stakeholderId,
    feedback,
    rating,
    category,
    providedAt: new Date()
  });
  this.lastUpdatedAt = new Date();
  return this.save();
};

// Instance method to update DoD criteria
ProductIncrementSchema.methods.updateDoDCriteria = function(criteriaId, isMet, verifiedBy, evidence, notes) {
  const criteria = this.incrementItems.id(criteriaId);
  if (criteria) {
    const dodCriteria = criteria.defintionOfDoneCriteria.find(c => c._id.toString() === criteriaId);
    if (dodCriteria) {
      dodCriteria.isMet = isMet;
      dodCriteria.verifiedBy = verifiedBy;
      dodCriteria.verifiedAt = new Date();
      dodCriteria.evidence = evidence;
      dodCriteria.notes = notes;
      
      // Recalculate DoD completion percentage
      this.calculateDoDCompletion();
      this.lastUpdatedAt = new Date();
      return this.save();
    }
  }
  throw new Error('DoD criteria not found');
};

// Instance method to calculate DoD completion
ProductIncrementSchema.methods.calculateDoDCompletion = function() {
  let totalCriteria = 0;
  let metCriteria = 0;
  
  this.incrementItems.forEach(item => {
    item.defintionOfDoneCriteria.forEach(criteria => {
      totalCriteria++;
      if (criteria.isMet) {
        metCriteria++;
      }
    });
  });
  
  this.dodCompletionPercentage = totalCriteria > 0 ? Math.round((metCriteria / totalCriteria) * 100) : 0;
  this.definitionOfDoneMet = this.dodCompletionPercentage >= 100;
  
  return this.dodCompletionPercentage;
};

// Static method to get increments by sprint
ProductIncrementSchema.statics.getIncrementsBySprint = function(sprintId) {
  return this.find({ sprint: sprintId })
    .populate('productGoal', 'title description')
    .populate('createdBy', 'name email')
    .populate('acceptedBy', 'name email')
    .populate('incrementItems.productBacklogItem', 'title userStory priority')
    .sort({ createdAt: -1 });
};

// Static method to get shippable increments
ProductIncrementSchema.statics.getShippableIncrements = function(projectId) {
  return this.find({
    project: projectId,
    isPotentiallyShippable: true,
    definitionOfDoneMet: true,
    status: { $in: ['reviewed', 'accepted'] }
  })
    .populate('sprint', 'title startDate endDate')
    .populate('productGoal', 'title')
    .sort({ createdAt: -1 });
};

// Pre-save middleware
ProductIncrementSchema.pre('save', function(next) {
  this.lastUpdatedAt = new Date();
  
  // Recalculate DoD completion if incrementItems changed
  if (this.isModified('incrementItems')) {
    this.calculateDoDCompletion();
  }
  
  next();
});

module.exports = mongoose.model('ProductIncrement', ProductIncrementSchema);