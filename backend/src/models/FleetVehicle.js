const mongoose = require('mongoose');

const fleetVehicleSchema = new mongoose.Schema(
  {
    vehicleNumber: { type: String, required: true, unique: true, uppercase: true, trim: true },
    vehicleType: { type: String, enum: ['CYCLE', 'EV_SCOOTER', 'BIKE', 'MINI_VAN'], required: true },
    ownershipType: { type: String, enum: ['COMPANY_FLEET', 'PARTNER_OWNED', 'LEASED'], default: 'PARTNER_OWNED' },
    assignedPartner: { type: mongoose.Schema.Types.ObjectId, ref: 'DeliveryPartner', default: null },
    verificationStatus: { type: String, enum: ['PENDING', 'VERIFIED', 'EXPIRED'], default: 'VERIFIED' },
    capacityKg: { type: Number, default: 25 },
    insuranceExpiry: { type: Date },
    nextServiceDate: { type: Date },
    maintenanceLogs: [
      {
        description: String,
        cost: Number,
        date: { type: Date, default: Date.now },
      },
    ],
    fuelLogs: [
      {
        amount: Number,
        litersOrKwh: Number,
        date: { type: Date, default: Date.now },
      },
    ],
    isAvailable: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('FleetVehicle', fleetVehicleSchema);
