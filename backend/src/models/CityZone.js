const mongoose = require('mongoose');

const cityZoneSchema = new mongoose.Schema(
  {
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    zoneName: { type: String, required: true, trim: true },
    zoneCode: { type: String, required: true, unique: true, uppercase: true, trim: true },
    pincodes: [{ type: String, trim: true }],
    center: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: {
        type: [Number], required: true, // [lng, lat]
        validate: { validator: (coords) => Array.isArray(coords) && coords.length === 2 && Number.isFinite(coords[0]) && Number.isFinite(coords[1]) && coords[0] >= -180 && coords[0] <= 180 && coords[1] >= -90 && coords[1] <= 90 && !(coords[0] === 0 && coords[1] === 0), message: 'Zone center must be [longitude, latitude].' },
      },
    },
    radiusKm: { type: Number, default: 10, min: 1, max: 50 },
    geofencePolygon: {
      type: { type: String, enum: ['Polygon', 'MultiPolygon'] },
      coordinates: { type: mongoose.Schema.Types.Mixed },
    },
    isActive: { type: Boolean, default: true },
    pricingRules: {
      baseDeliveryFee: { type: Number, default: 29 },
      perKmFee: { type: Number, default: 5 },
      freeDeliveryMinOrder: { type: Number, default: 499 },
      handlingFee: { type: Number, default: 5 },
      platformFee: { type: Number, default: 9 },
      peakHourMultiplier: { type: Number, default: 1.0 },
      isPeakHourActive: { type: Boolean, default: false },
      expressDeliveryFee: { type: Number, default: 19 },
    },
  },
  { timestamps: true }
);

cityZoneSchema.index({ center: '2dsphere' });
cityZoneSchema.index({ geofencePolygon: '2dsphere' });
cityZoneSchema.index({ city: 1, isActive: 1 });
cityZoneSchema.index({ pincodes: 1 });

module.exports = mongoose.model('CityZone', cityZoneSchema);
