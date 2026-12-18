const mongoose = require('mongoose');

const settlementSchema = new mongoose.Schema(
  {
    settlementNumber: { type: String, required: true, unique: true },
    recipientType: { type: String, enum: ['SELLER', 'DELIVERY_PARTNER'], required: true, index: true },
    store: { type: mongoose.Schema.Types.ObjectId, ref: 'Store', default: null },
    deliveryPartner: { type: mongoose.Schema.Types.ObjectId, ref: 'DeliveryPartner', default: null },
    periodStart: { type: Date, required: true },
    periodEnd: { type: Date, required: true },
    orderIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'QuickOrder' }],
    grossAmount: { type: Number, required: true },
    commissionDeducted: { type: Number, default: 0 },
    refundsDeducted: { type: Number, default: 0 },
    codDeducted: { type: Number, default: 0 },
    incentivesAdded: { type: Number, default: 0 },
    adjustments: { type: Number, default: 0 },
    netPayable: { type: Number, required: true },
    status: {
      type: String,
      enum: ['PENDING_APPROVAL', 'APPROVED', 'PROCESSING', 'PAID', 'ON_HOLD'],
      default: 'PENDING_APPROVAL',
      index: true,
    },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    payoutReference: { type: String, default: '' },
    paidAt: { type: Date, default: null },
  },
  { timestamps: true }
);

settlementSchema.index({ store: 1, createdAt: -1 });
settlementSchema.index({ deliveryPartner: 1, createdAt: -1 });
settlementSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('Settlement', settlementSchema);
