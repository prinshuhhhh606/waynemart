const mongoose = require('mongoose');

const operatingHourSchema = new mongoose.Schema(
  {
    day: {
      type: String,
      enum: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
      required: true,
    },
    openTime: { type: String, default: '07:00' },
    closeTime: { type: String, default: '23:00' },
    isClosed: { type: Boolean, default: false },
  },
  { _id: false }
);

const storeStaffSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: ['MANAGER', 'PICKER', 'PACKER', 'INVENTORY_CLERK'], default: 'PICKER' },
    permissions: [{ type: String }],
    isActive: { type: Boolean, default: true },
  },
  { _id: true }
);

const storeSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    parentStore: { type: mongoose.Schema.Types.ObjectId, ref: 'Store', default: null },
    branchCode: { type: String, trim: true },
    storeType: { type: String, enum: ['SELLER_STORE', 'DARK_STORE', 'FULFILMENT_CENTRE'], default: 'SELLER_STORE' },
    name: { type: String, required: true, trim: true },
    slug: { type: String, unique: true, lowercase: true, trim: true },
    description: { type: String, default: '' },
    logo: { type: String, default: '' },
    bannerImage: { type: String, default: '' },
    storeCategory: {
      type: String,
      enum: [
        'Multi-Category',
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
      default: 'Multi-Category',
    },
    supportsMedicines: { type: Boolean, default: false },
    drugLicenseNumber: { type: String, default: '' },

    ownerDetails: {
      fullName: { type: String, required: true },
      phone: { type: String, required: true },
      email: { type: String, required: true },
      mobileVerified: { type: Boolean, default: false },
      emailVerified: { type: Boolean, default: false },
    },

    address: {
      shopNumber: { type: String, trim: true, default: '' },
      street: { type: String, trim: true, default: '' },
      area: { type: String, trim: true, default: '' },
      line1: { type: String, required: true, trim: true },
      line2: { type: String, default: '', trim: true },
      landmark: { type: String, default: '', trim: true },
      city: { type: String, required: true, trim: true },
      state: { type: String, default: '', trim: true },
      pincode: { type: String, required: true, trim: true },
    },
    addressVerified: { type: Boolean, default: false },
    addressVerifiedAt: { type: Date, default: null },
    cityZone: { type: mongoose.Schema.Types.ObjectId, ref: 'CityZone' },
    location: {
      type: { type: String, enum: ['Point'] },
      coordinates: {
        type: [Number], default: undefined, // [lng, lat]
        validate: { validator: (coords) => !coords || (coords.length === 2 && Number.isFinite(coords[0]) && Number.isFinite(coords[1]) && coords[0] >= -180 && coords[0] <= 180 && coords[1] >= -90 && coords[1] <= 90 && !(coords[0] === 0 && coords[1] === 0)), message: 'Store GPS must be [longitude, latitude] within valid ranges.' },
      },
    },
    serviceRadiusKm: { type: Number, default: 10, min: 1, max: 50 },

    documents: {
      gstNumber: { type: String, default: '' },
      panNumber: { type: String, default: '' },
      fssaiLicense: { type: String, default: '' },
      documentUrls: [{ name: String, url: String, verified: { type: Boolean, default: false } }],
    },
    bankDetails: {
      accountHolder: { type: String, default: '', select: false },
      accountNumberMasked: { type: String, default: '' },
      accountNumberEncrypted: { type: String, default: '', select: false },
      ifscCode: { type: String, default: '', select: false },
      upiId: { type: String, default: '', select: false },
    },

    status: {
      type: String,
      enum: ['PENDING_APPROVAL', 'ACTIVE', 'REJECTED', 'SUSPENDED'],
      default: 'PENDING_APPROVAL',
      index: true,
    },
    rejectionReason: { type: String, default: '' },
    isPaused: { type: Boolean, default: false },
    pauseReason: { type: String, default: '' },
    operatingHours: {
      type: [operatingHourSchema],
      default: () => [
        { day: 'MON' },
        { day: 'TUE' },
        { day: 'WED' },
        { day: 'THU' },
        { day: 'FRI' },
        { day: 'SAT' },
        { day: 'SUN' },
      ],
    },
    prepTimeMinutes: { type: Number, default: 8, min: 2, max: 60 },
    deliveryTimeMinutes: { type: Number, default: 14, min: 5, max: 120 },
    minOrderValue: { type: Number, default: 99, min: 0 },
    maxConcurrentOrders: { type: Number, default: 40, min: 1 },
    currentActiveOrders: { type: Number, default: 0, min: 0 },

    commissionConfig: {
      type: { type: String, enum: ['PERCENTAGE', 'FIXED', 'HYBRID'], default: 'PERCENTAGE' },
      percentage: { type: Number, default: 12 },
      fixedFee: { type: Number, default: 0 },
    },

    staff: [storeStaffSchema],
    ratingAverage: { type: Number, default: 4.6, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0 },
    totalOrdersCompleted: { type: Number, default: 0 },
  },
  { timestamps: true }
);

storeSchema.set('toJSON', {
  transform: (_doc, ret) => {
    if (ret.bankDetails && typeof ret.bankDetails === 'object') {
      ret.bankDetails = {
        accountNumberMasked: ret.bankDetails.accountNumberMasked || '',
      };
    }
    return ret;
  },
});

storeSchema.index({ location: '2dsphere' });
storeSchema.index({ status: 1, isPaused: 1 });
storeSchema.index({ status: 1, 'address.city': 1, storeCategory: 1 });
storeSchema.index({ 'staff.user': 1 });
storeSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Store', storeSchema);
