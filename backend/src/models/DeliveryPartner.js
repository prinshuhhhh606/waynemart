const mongoose = require('mongoose');

const deliveryPartnerSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    profilePhoto: { type: String, default: '' },

    documents: {
      governmentIdType: { type: String, enum: ['AADHAAR', 'PAN', 'PASSPORT', 'VOTER_ID'], default: 'AADHAAR' },
      governmentIdNumberMasked: { type: String, default: '' },
      governmentIdUrl: { type: String, default: '' },
      drivingLicenceNumber: { type: String, default: '' },
      drivingLicenceUrl: { type: String, default: '' },
      vehicleRegistrationUrl: { type: String, default: '' },
      vehicleInsuranceUrl: { type: String, default: '' },
      licenceExpiryDate: { type: Date, default: null },
      vehicleRegistrationExpiryDate: { type: Date, default: null },
      vehicleInsuranceExpiryDate: { type: Date, default: null },
      verificationStatus: { type: String, enum: ['NOT_SUBMITTED', 'PENDING', 'VERIFIED', 'REJECTED'], default: 'NOT_SUBMITTED' },
      rejectionReason: { type: String, default: '' },
      verified: { type: Boolean, default: false },
    },

    vehicleType: { type: String, enum: ['CYCLE', 'EV_SCOOTER', 'BIKE', 'MINI_VAN'], default: 'BIKE' },
    supportedVehicles: {
      type: [String],
      default: ['CYCLE', 'EV_SCOOTER', 'BIKE'],
    },
    vehicleNumber: { type: String, required: true, uppercase: true, trim: true },
    maxBatchCapacity: { type: Number, default: 2, min: 1, max: 5 },
    maxWeightKg: { type: Number, default: 20 },

    bankDetails: {
      accountHolder: { type: String, default: '', select: false },
      accountNumberMasked: { type: String, default: '' },
      ifscCode: { type: String, default: '', select: false },
      upiId: { type: String, default: '', select: false },
    },

    status: {
      type: String,
      enum: ['PENDING_VERIFICATION', 'ACTIVE', 'INACTIVE', 'SUSPENDED'],
      default: 'PENDING_VERIFICATION',
      index: true,
    },
    isOnline: { type: Boolean, default: false, index: true },
    gpsPermissionGranted: { type: Boolean, default: false },
    operatingZones: [{ type: mongoose.Schema.Types.ObjectId, ref: 'CityZone' }],

    currentLocation: {
      type: { type: String, enum: ['Point'], default: undefined },
      coordinates: { type: [Number], default: undefined }, // [lng, lat]
    },
    locationUpdatedAt: { type: Date, default: null },
    lastHeartbeatAt: { type: Date, default: null },
    lastLocationAccuracy: { type: Number, default: null, min: 0 },
    locationSource: {
      type: String,
      enum: ['BROWSER_WATCH', 'BROWSER_SYNC', 'SOCKET_PING', 'AVAILABILITY_TOGGLE', 'REGISTRATION', 'MANUAL_FALLBACK'],
      default: 'BROWSER_SYNC',
    },
    gpsConfidenceLevel: {
      type: String,
      enum: ['GOOD', 'MODERATE', 'WEAK', 'MANUAL', 'UNKNOWN'],
      default: 'UNKNOWN',
    },
    latestGpsReading: {
      coordinates: { type: [Number], default: undefined }, // [lng, lat]
      accuracy: { type: Number, default: null, min: 0 },
      confidence: { type: String, enum: ['GOOD', 'MODERATE', 'WEAK', 'MANUAL'], default: undefined },
      source: { type: String, default: undefined },
      capturedAt: { type: Date, default: null },
    },
    lastVerifiedLocation: {
      coordinates: { type: [Number], default: undefined }, // [lng, lat]
      accuracy: { type: Number, default: null, min: 0 },
      confidence: { type: String, enum: ['GOOD', 'MODERATE', 'WEAK'], default: undefined },
      source: { type: String, default: undefined },
      verifiedAt: { type: Date, default: null },
    },
    heading: { type: Number, default: 0 },
    speedKmh: { type: Number, default: 0 },

    activeOrderIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'QuickOrder' }],
    activeOrderCount: { type: Number, default: 0, min: 0 },

    shiftSchedule: {
      shiftName: { type: String, default: 'MORNING_PEAK' },
      startTime: { type: String, default: '08:00' },
      endTime: { type: String, default: '20:00' },
      days: { type: [String], default: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] },
    },

    metrics: {
      completedDeliveries: { type: Number, default: 0 },
      offeredCount: { type: Number, default: 0 },
      acceptedCount: { type: Number, default: 0 },
      rejectedCount: { type: Number, default: 0 },
      cancelledCount: { type: Number, default: 0 },
      avgPickupMinutes: { type: Number, default: 6 },
      avgDeliveryMinutes: { type: Number, default: 14 },
      ratingAverage: { type: Number, default: 0, min: 0, max: 5 },
      ratingCount: { type: Number, default: 0 },
      reliabilityScore: { type: Number, default: 0, min: 0, max: 100 },
    },

    walletBalance: { type: Number, default: 0 },
    codCollectedPending: { type: Number, default: 0 },
    totalEarnings: { type: Number, default: 0 },
  },
  { timestamps: true }
);

deliveryPartnerSchema.set('toJSON', {
  transform: (_doc, ret) => {
    if (ret.bankDetails && typeof ret.bankDetails === 'object') {
      ret.bankDetails = {
        accountNumberMasked: ret.bankDetails.accountNumberMasked || '',
      };
    }
    return ret;
  },
});

deliveryPartnerSchema.index({ currentLocation: '2dsphere' });
deliveryPartnerSchema.index({ status: 1, isOnline: 1, activeOrderCount: 1 });

module.exports = mongoose.model('DeliveryPartner', deliveryPartnerSchema);
