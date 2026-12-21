const mongoose = require('mongoose');

const cityLaunchSchema = new mongoose.Schema(
  {
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    cityKey: { type: String, required: true, unique: true, index: true },
    isQuickCommerceActive: { type: Boolean, default: false, index: true },
    maxDeliveryRadiusKm: { type: Number, default: 10, min: 1, max: 50 },
    minOrderValue: { type: Number, default: 99, min: 0 },
    pricingRules: {
      baseDeliveryFee: { type: Number, default: 29, min: 0 },
      perKmFee: { type: Number, default: 5, min: 0 },
      freeDeliveryMinOrder: { type: Number, default: 499, min: 0 },
      handlingFee: { type: Number, default: 5, min: 0 },
      platformFee: { type: Number, default: 9, min: 0 },
      peakHourMultiplier: { type: Number, default: 1, min: 1 },
      isPeakHourActive: { type: Boolean, default: false },
    },
    boundary: {
      type: { type: String, enum: ['Polygon', 'MultiPolygon'] },
      coordinates: { type: mongoose.Schema.Types.Mixed },
    },
  },
  { timestamps: true }
);

cityLaunchSchema.index({ boundary: '2dsphere' });
cityLaunchSchema.index({ city: 1, state: 1, isQuickCommerceActive: 1 });

module.exports = mongoose.model('CityLaunch', cityLaunchSchema);
