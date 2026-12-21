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
        'Fruits & Vegetables',
        'Dairy, Bread & Eggs',
        'Atta, Rice & Dal',
        'Masala & Cooking Essentials',
        'Snacks & Munchies',
        'Biscuits, Chocolates & Sweets',
        'Cold Drinks & Beverages',
        'Breakfast & Instant Food',
        'Personal Care',
        'Beauty & Cosmetics',
        'Baby Care & Kids',
        'Cleaning & Household',
        'Home & Kitchen',
        'Pooja & Religious',
        'Stationery & Office',
        'Electronics & Accessories',
        'Health & Wellness',
        'Pet Supplies',
        'Meat, Fish & Seafood',
        'Frozen Foods',
        'Clothing & Fashion',
        'Home Improvement & Hardware',
        'Sports & Fitness',
        'Toys & Games',
        'Automobile Essentials',
        'Groceries',
        'Dairy & Bakery',
        'Snacks & Beverages',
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
