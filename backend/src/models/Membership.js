const mongoose = require('mongoose');

const membershipTransactionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    plan: { type: String, enum: ['FREE', 'PREMIUM_MONTHLY', 'PREMIUM_ANNUAL'], required: true },
    amountPaid: { type: Number, default: 0 },
    status: { type: String, enum: ['ACTIVE', 'EXPIRED', 'CANCELLED'], default: 'ACTIVE' },
    startsAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
    paymentId: { type: String, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Membership', membershipTransactionSchema);
