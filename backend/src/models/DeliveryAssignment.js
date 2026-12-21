const mongoose = require('mongoose');

const candidateAttemptSchema = new mongoose.Schema(
  {
    partner: { type: mongoose.Schema.Types.ObjectId, ref: 'DeliveryPartner', required: true },
    distanceKm: { type: Number, required: true },
    roadDistanceKm: { type: Number, default: null },
    deliveryDistanceKm: { type: Number, default: null },
    score: { type: Number, required: true },
    estimatedPickupMin: { type: Number, default: null },
    status: {
      type: String,
      enum: ['OFFERED', 'ACCEPTED', 'REJECTED', 'TIMED_OUT', 'CANCELLED'],
      default: 'OFFERED',
    },
    round: { type: Number, default: 1 },
    rejectionReason: { type: String, default: '' },
    offeredAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
    respondedAt: { type: Date, default: null },
  },
  { _id: true }
);

const deliveryAssignmentSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'QuickOrder', required: true, unique: true },
    store: { type: mongoose.Schema.Types.ObjectId, ref: 'Store', required: true },
    assignedPartner: { type: mongoose.Schema.Types.ObjectId, ref: 'DeliveryPartner', default: null },
    status: {
      type: String,
      enum: ['SEARCHING', 'OFFERED', 'ASSIGNED', 'UNASSIGNED_QUEUE', 'COMPLETED', 'FAILED', 'RETURN_TO_STORE'],
      default: 'SEARCHING',
      index: true,
    },
    currentCandidate: { type: mongoose.Schema.Types.ObjectId, ref: 'DeliveryPartner', default: null },
    currentOfferExpiresAt: { type: Date, default: null },
    searchRadiusKm: { type: Number, default: 10 },
    retryCount: { type: Number, default: 0 },
    dispatchRound: { type: Number, default: 1 },
    maxRetries: { type: Number, default: 5 },
    assignmentLock: { type: Boolean, default: false },
    assignmentLockAt: { type: Date, default: null },
    manualOverrideBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    batchGroupId: { type: String, default: '' },
    attempts: [candidateAttemptSchema],
    issueReport: {
      reported: { type: Boolean, default: false },
      reason: String,
      notes: String,
      reportedAt: Date,
    },
  },
  { timestamps: true }
);

deliveryAssignmentSchema.index({ status: 1, currentOfferExpiresAt: 1 });
deliveryAssignmentSchema.index({ currentCandidate: 1, status: 1, currentOfferExpiresAt: 1 });
deliveryAssignmentSchema.index({ store: 1, status: 1, updatedAt: -1 });

module.exports = mongoose.model('DeliveryAssignment', deliveryAssignmentSchema);
