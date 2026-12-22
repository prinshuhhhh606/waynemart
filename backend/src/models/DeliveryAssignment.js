const mongoose = require('mongoose');
const { MAX_GPS_ACCURACY_METERS } = require('../config/env');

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
    offerId: { type: String, default: '' },
    rejectionReason: { type: String, default: '' },
    offeredAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
    respondedAt: { type: Date, default: null },
    socketSendResult: { type: String, default: 'NOT_SENT' },
    socketRecipientCount: { type: Number, default: 0 },
    receivedViaSocket: { type: Boolean, default: false },
    receivedAt: { type: Date, default: null },
  },
  { _id: true }
);

const candidateCheckSchema = new mongoose.Schema(
  {
    partner: { type: mongoose.Schema.Types.ObjectId, ref: 'DeliveryPartner' },
    partnerName: { type: String, default: '' },
    partnerEmail: { type: String, default: '' },
    partnerLocation: {
      type: { type: String, enum: ['Point'] },
      coordinates: { type: [Number], default: undefined },
    },
    distanceToStoreKm: { type: Number, default: null },
    storeToCustomerKm: { type: Number, default: null },
    accuracyMeters: { type: Number, default: null },
    isOnline: { type: Boolean, default: false },
    partnerStatus: { type: String, default: '' },
    kycVerified: { type: Boolean, default: false },
    kycTestModeBypass: { type: Boolean, default: false },
    within10Km: { type: Boolean, default: false },
    eligible: { type: Boolean, default: false },
    rejectionReasons: [{ type: String }],
  },
  { _id: false }
);

const deliveryAssignmentSchema = new mongoose.Schema(
  {
    dispatchCode: { type: String, default: '', index: true },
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
    currentOfferId: { type: String, default: '' },
    currentOfferExpiresAt: { type: Date, default: null },
    searchRadiusKm: { type: Number, default: 10 },
    retryCount: { type: Number, default: 0 },
    dispatchRound: { type: Number, default: 1 },
    maxRetries: { type: Number, default: 5 },
    assignmentLock: { type: Boolean, default: false },
    assignmentLockAt: { type: Date, default: null },
    manualOverrideBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    batchGroupId: { type: String, default: '' },
    storeLocation: {
      type: { type: String, enum: ['Point'] },
      coordinates: { type: [Number], default: undefined },
    },
    customerLocation: {
      type: { type: String, enum: ['Point'] },
      coordinates: { type: [Number], default: undefined },
    },
    storeToCustomerKm: { type: Number, default: null },
    kycTestModeActive: { type: Boolean, default: false },
    gpsAccuracyThresholdMeters: { type: Number, default: MAX_GPS_ACCURACY_METERS },
    assignmentCreationResult: { type: String, default: 'PENDING' },
    socketSendResult: { type: String, default: 'NOT_SENT' },
    socketRecipientCount: { type: Number, default: 0 },
    requestReceivedResult: { type: String, default: 'PENDING' },
    requestReceivedAt: { type: Date, default: null },
    failureReason: { type: String, default: '' },
    lastEvaluatedAt: { type: Date, default: null },
    candidateChecks: [candidateCheckSchema],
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
