const mongoose = require('mongoose');

const grnItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    sku: String,
    expectedQty: { type: Number, required: true },
    receivedQty: { type: Number, required: true },
    damagedQty: { type: Number, default: 0 },
    batchNumber: String,
    expiryDate: Date,
    binLocation: String,
  },
  { _id: false }
);

const warehouseSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    linkedStore: { type: mongoose.Schema.Types.ObjectId, ref: 'Store', default: null },
    city: { type: String, required: true },
    address: { type: String, required: true },
    manager: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    capacityUnits: { type: Number, default: 50000 },
    utilizedUnits: { type: Number, default: 0 },
    racks: [
      {
        rackCode: String,
        shelves: [String],
        bins: [String],
      },
    ],
    suppliers: [
      {
        name: String,
        phone: String,
        email: String,
        gstin: String,
        leadTimeDays: { type: Number, default: 2 },
      },
    ],
    purchaseOrders: [
      {
        poNumber: String,
        supplierName: String,
        status: { type: String, enum: ['DRAFT', 'ORDERED', 'RECEIVED', 'PARTIAL'], default: 'ORDERED' },
        items: [{ product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' }, sku: String, quantity: Number, unitCost: Number }],
        totalAmount: Number,
        createdAt: { type: Date, default: Date.now },
      },
    ],
    grns: [
      {
        grnNumber: String,
        poNumber: String,
        receivedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        items: [grnItemSchema],
        receivedAt: { type: Date, default: Date.now },
      },
    ],
    stockTransfers: [
      {
        transferCode: String,
        fromStore: { type: mongoose.Schema.Types.ObjectId, ref: 'Store' },
        toStore: { type: mongoose.Schema.Types.ObjectId, ref: 'Store' },
        product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
        quantity: Number,
        status: { type: String, enum: ['REQUESTED', 'IN_TRANSIT', 'COMPLETED'], default: 'COMPLETED' },
        createdAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

module.exports = mongoose.model('Warehouse', warehouseSchema);
