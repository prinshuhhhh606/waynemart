const mongoose = require('mongoose');

const financialLedgerSchema = new mongoose.Schema(
  {
    entryId: { type: String, required: true, unique: true },
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'QuickOrder', index: true },
    store: { type: mongoose.Schema.Types.ObjectId, ref: 'Store', index: true },
    deliveryPartner: { type: mongoose.Schema.Types.ObjectId, ref: 'DeliveryPartner', index: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    entryType: {
      type: String,
      enum: [
        'CUSTOMER_PAYMENT',
        'PLATFORM_FEE',
        'PLATFORM_COMMISSION',
        'SELLER_PAYABLE',
        'DELIVERY_EARNING',
        'DELIVERY_INCENTIVE',
        'REFUND',
        'COD_COLLECTION',
        'ADJUSTMENT',
        'SELLER_PAYOUT',
        'DELIVERY_PAYOUT',
        'WALLET_CREDIT',
        'WALLET_DEBIT',
      ],
      required: true,
      index: true,
    },
    direction: { type: String, enum: ['CREDIT', 'DEBIT'], required: true },
    amount: { type: Number, required: true, min: 0 },
    description: { type: String, default: '' },
    referenceId: { type: String, default: '' },
    immutable: { type: Boolean, default: true },
  },
  { timestamps: true }
);

financialLedgerSchema.index({ createdAt: -1 });
financialLedgerSchema.index({ entryType: 1, createdAt: -1 });
financialLedgerSchema.index({ store: 1, createdAt: -1 });

module.exports = mongoose.model('FinancialLedger', financialLedgerSchema);
