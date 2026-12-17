const mongoose = require('mongoose');

const globalProductSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, unique: true, lowercase: true, trim: true },
    brand: { type: String, trim: true, default: 'WayneMart Fresh' },
    brandAuthorized: { type: Boolean, default: true },
    category: {
      type: String,
      enum: [
        'Groceries',
        'Fruits & Vegetables',
        'Dairy & Bakery',
        'Snacks & Beverages',
        'Personal Care',
        'Household Essentials',
        'Medicines',
      ],
      required: true,
      index: true,
    },
    subcategory: { type: String, trim: true, default: 'General' },
    description: { type: String, default: '' },
    images: [{ type: String }],
    attributes: {
      type: Map,
      of: String,
      default: {},
    },
    standardBarcode: { type: String, sparse: true, trim: true },
    taxRateGstPercent: { type: Number, default: 5, min: 0, max: 28 },
    requiresPrescription: { type: Boolean, default: false },
    qualityScore: { type: Number, default: 90, min: 0, max: 100 },
    moderationStatus: {
      type: String,
      enum: ['APPROVED', 'PENDING_REVIEW', 'REJECTED', 'SUSPENDED'],
      default: 'APPROVED',
    },
    revisions: [
      {
        updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        summary: String,
        updatedAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

globalProductSchema.index({ name: 'text', brand: 'text', category: 1, subcategory: 1 });

module.exports = mongoose.model('GlobalProduct', globalProductSchema);
