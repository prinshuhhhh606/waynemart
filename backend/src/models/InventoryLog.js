const mongoose = require('mongoose');

const inventoryLogSchema = new mongoose.Schema(
  {
    store: { type: mongoose.Schema.Types.ObjectId, ref: 'Store', required: true, index: true },
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    inventory: { type: mongoose.Schema.Types.ObjectId, ref: 'Inventory' },
    actionType: {
      type: String,
      enum: [
        'RESTOCK',
        'MANUAL_ADJUSTMENT',
        'RESERVE',
        'RELEASE_RESERVATION',
        'DEDUCT_ORDER',
        'RESTORE_CANCEL',
        'DAMAGED',
        'EXPIRED',
        'TRANSFER_OUT',
        'TRANSFER_IN',
        'GRN_RECEIPT',
        'DISCREPANCY_REPORT',
        'CYCLE_COUNT',
      ],
      required: true,
    },
    quantityDelta: { type: Number, required: true },
    previousStock: { type: Number, required: true },
    newStock: { type: Number, required: true },
    reason: { type: String, default: '' },
    referenceOrderId: { type: mongoose.Schema.Types.ObjectId, ref: 'QuickOrder', default: null },
    batchNumber: { type: String, default: '' },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

inventoryLogSchema.index({ store: 1, createdAt: -1 });

module.exports = mongoose.model('InventoryLog', inventoryLogSchema);
