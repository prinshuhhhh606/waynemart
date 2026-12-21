const mongoose = require('mongoose');

const variantSchema = new mongoose.Schema(
  {
    label: { type: String, required: true }, // e.g., "500 ml", "1 kg"
    weightGrams: { type: Number, default: 500 },
    sku: { type: String, required: true },
    barcode: { type: String, default: '' },
    mrp: { type: Number, required: true, min: 0 },
    sellingPrice: { type: Number, required: true, min: 0 },
    stock: { type: Number, default: 0, min: 0 },
  },
  { _id: true }
);

const productSchema = new mongoose.Schema(
  {
    store: { type: mongoose.Schema.Types.ObjectId, ref: 'Store', required: true, index: true },
    globalProduct: { type: mongoose.Schema.Types.ObjectId, ref: 'GlobalProduct', default: null },
    name: { type: String, required: true, trim: true },
    brand: { type: String, trim: true, default: 'Local Fresh' },
    description: { type: String, default: '' },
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
        'Mobiles',
        'Laptops',
        'Electronics',
        'Fashion',
        'Furniture',
        'Cars',
        'Bikes',
      ],
      required: true,
      index: true,
    },
    subcategory: { type: String, trim: true, default: 'General' },
    modelName: { type: String, trim: true, default: '' },
    condition: {
      type: String,
      enum: ['BRAND_NEW', 'LIKE_NEW', 'EXCELLENT', 'GOOD', 'FAIR', 'FOR_PARTS'],
      default: 'BRAND_NEW',
    },
    productType: { type: String, enum: ['NEW', 'USED', 'REFURBISHED'], default: 'NEW' },
    defectNotes: { type: String, default: '' },
    specifications: { type: Map, of: String, default: {} },
    videoUrl: { type: String, default: '' },
    images: [{ type: String }],
    sellingPrice: { type: Number, required: true, min: 0 },
    mrp: { type: Number, required: true, min: 0 },
    minNegotiablePrice: { type: Number, default: 0, min: 0 },
    acceptOffers: { type: Boolean, default: false },
    discountPercent: { type: Number, default: 0, min: 0, max: 95 },
    gstPercent: { type: Number, default: 5, min: 0, max: 28 },
    sku: { type: String, required: true, trim: true },
    barcode: { type: String, trim: true, default: '' },
    unitLabel: { type: String, default: '1 unit' },
    weightGrams: { type: Number, default: 500 },
    variants: [variantSchema],

    availableStock: { type: Number, required: true, default: 0, min: 0 },
    reservedStock: { type: Number, default: 0, min: 0 },
    minStockAlert: { type: Number, default: 10, min: 0 },
    isAvailable: { type: Boolean, default: true },
    isOutOfStock: { type: Boolean, default: false },
    approvalStatus: {
      type: String,
      enum: ['DRAFT', 'PENDING', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'PAUSED', 'SUSPENDED'],
      default: 'PENDING',
      index: true,
    },
    publicationStatus: {
      type: String,
      enum: ['UNPUBLISHED', 'PUBLISHED'],
      default: 'UNPUBLISHED',
      index: true,
    },
    isPublished: { type: Boolean, default: false, index: true },
    submittedAt: { type: Date, default: null },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    rejectedAt: { type: Date, default: null },
    moderationReason: { type: String, default: '' },
    moderationHistory: [
      {
        status: { type: String, required: true },
        reason: { type: String, default: '' },
        actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        actorRole: { type: String, default: '' },
        at: { type: Date, default: Date.now },
      },
    ],
    pickupLocation: {
      state: { type: String, default: '' },
      city: { type: String, default: '' },
      area: { type: String, default: '' },
      pincode: { type: String, default: '' },
      address: { type: String, default: '' },
    },
    deliveryPreferences: {
      sellerPickupAvailable: { type: Boolean, default: true },
      customerPickupAvailable: { type: Boolean, default: false },
      platformDeliveryAvailable: { type: Boolean, default: true },
      dimensions: { type: String, default: '' },
      fragile: { type: Boolean, default: false },
    },
    viewsCount: { type: Number, default: 0 },
    expiryDate: { type: Date, default: null },
    batchNumber: { type: String, default: '' },
    tags: [{ type: String }],
    frequentlyBoughtWith: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
    ratingAverage: { type: Number, default: 4.5, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0 },
    totalSold: { type: Number, default: 0 },
  },
  { timestamps: true }
);

productSchema.index({ store: 1, sku: 1 }, { unique: true });
productSchema.index({ store: 1, category: 1, isAvailable: 1 });
productSchema.index({ store: 1, availableStock: 1 });
productSchema.index({ store: 1, approvalStatus: 1, createdAt: -1 });
productSchema.index({ approvalStatus: 1, publicationStatus: 1, isPublished: 1, isAvailable: 1 });
productSchema.index({ approvalStatus: 1, publicationStatus: 1, isPublished: 1, isAvailable: 1, category: 1, availableStock: -1 });
productSchema.index({ approvalStatus: 1, publicationStatus: 1, isPublished: 1, isAvailable: 1, isFeatured: -1, totalSold: -1, ratingAverage: -1 });
productSchema.index({ approvalStatus: 1, publicationStatus: 1, isPublished: 1, isAvailable: 1, totalSold: -1, ratingAverage: -1 });
productSchema.index({ approvalStatus: 1, publicationStatus: 1, isPublished: 1, isAvailable: 1, sellingPrice: 1 });
productSchema.index({ approvalStatus: 1, publicationStatus: 1, isPublished: 1, isAvailable: 1, createdAt: -1 });
productSchema.index({ name: 'text', description: 'text', brand: 'text', tags: 'text' });

productSchema.pre('save', function syncDerivedFields(next) {
  if (this.mrp > 0 && this.sellingPrice <= this.mrp) {
    this.discountPercent = Math.round(((this.mrp - this.sellingPrice) / this.mrp) * 100);
  }
  this.isOutOfStock = this.availableStock <= 0;
  return next();
});

module.exports = mongoose.model('Product', productSchema);
