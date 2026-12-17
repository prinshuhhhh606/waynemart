const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema(
  {
    checkoutGroupId: { type: String, required: true, index: true },
    orderIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'QuickOrder' }],
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    idempotencyKey: { type: String, required: true, unique: true },
    gateway: { type: String, enum: ['RAZORPAY', 'COD', 'WALLET'], required: true },
    method: { type: String, default: 'UPI' },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR' },
    gatewayOrderId: { type: String, index: true },
    gatewayPaymentId: { type: String, sparse: true },
    gatewaySignature: { type: String, default: '' },
    signatureVerified: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ['CREATED', 'AUTHORIZED', 'CAPTURED', 'FAILED', 'COD_PENDING', 'COD_COLLECTED', 'PARTIALLY_REFUNDED', 'REFUNDED'],
      default: 'CREATED',
      index: true,
    },
    refunds: [
      {
        refundId: String,
        orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'QuickOrder' },
        amount: Number,
        reason: String,
        status: { type: String, enum: ['INITIATED', 'PROCESSED', 'FAILED'], default: 'PROCESSED' },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    webhookEvents: [{ event: String, payloadHash: String, receivedAt: { type: Date, default: Date.now } }],
  },
  { timestamps: true }
);

module.exports = mongoose.model('Payment', paymentSchema);
