const mongoose = require('mongoose');

const platformConfigSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'GLOBAL' },
    defaultCommissionPercent: { type: Number, default: 12 },
    categoryCommissions: {
      type: Map,
      of: Number,
      default: {
        Groceries: 10,
        'Fruits & Vegetables': 8,
        'Dairy & Bakery': 11,
        'Snacks & Beverages': 14,
        'Personal Care': 15,
        'Household Essentials': 12,
        Medicines: 10,
      },
    },
    platformFee: { type: Number, default: 9 },
    handlingFee: { type: Number, default: 5 },
    baseDeliveryFee: { type: Number, default: 29 },
    freeDeliveryThreshold: { type: Number, default: 499 },
    expressSurcharge: { type: Number, default: 15 },
    peakHourMultiplier: { type: Number, default: 1.25 },
    isPeakHourGlobal: { type: Boolean, default: false },
    featureFlags: {
      medicinesEnabled: { type: Boolean, default: true },
      multiStoreSplitCheckout: { type: Boolean, default: true },
      autoDispatchEnabled: { type: Boolean, default: true },
      batchDeliveryEnabled: { type: Boolean, default: true },
      aiRecommendationsEnabled: { type: Boolean, default: true },
      codEnabled: { type: Boolean, default: true },
    },
    slaMaxDeliveryMinutes: { type: Number, default: 25 },
    slaMaxPickupMinutes: { type: Number, default: 10 },
    dispatchRadiusKm: { type: Number, default: 10, min: 1, max: 25 },
    dispatchTimeoutSeconds: { type: Number, default: 25, min: 10, max: 120 },
    requireProductApproval: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('PlatformConfig', platformConfigSchema);
