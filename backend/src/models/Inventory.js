const mongoose = require('mongoose');

const batchSchema = new mongoose.Schema(
  {
    batchNumber: { type: String, required: true },
    quantity: { type: Number, required: true, min: 0 },
    costPrice: { type: Number, default: 0 },
    receivedAt: { type: Date, default: Date.now },
    expiryDate: { type: Date, default: null },
    binLocation: { type: String, default: 'A1-S1' },
  },
  { _id: true }
);

const inventorySchema = new mongoose.Schema(
  {
    store: { type: mongoose.Schema.Types.ObjectId, ref: 'Store', required: true },
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    warehouse: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', default: null },
    sku: { type: String, required: true },
    quantityOnHand: { type: Number, required: true, default: 0, min: 0 },
    reservedQuantity: { type: Number, default: 0, min: 0 },
    damagedQuantity: { type: Number, default: 0, min: 0 },
    reorderLevel: { type: Number, default: 10, min: 0 },
    reorderQuantity: { type: Number, default: 30, min: 1 },
    costPrice: { type: Number, default: 0, min: 0 },
    pickingStrategy: { type: String, enum: ['FIFO', 'FEFO'], default: 'FEFO' },
    batches: [batchSchema],
    lastCountedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

inventorySchema.index({ store: 1, product: 1 }, { unique: true });
inventorySchema.index({ store: 1, quantityOnHand: 1 });

module.exports = mongoose.model('Inventory', inventorySchema);
