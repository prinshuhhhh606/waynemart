const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const addressSchema = new mongoose.Schema(
  {
    label: { type: String, enum: ['HOME', 'WORK', 'OTHER'], default: 'HOME' },
    recipientName: { type: String, trim: true },
    phone: { type: String, trim: true },
    houseNumber: { type: String, trim: true, default: '' },
    street: { type: String, trim: true, default: '' },
    area: { type: String, trim: true, default: '' },
    line1: { type: String, required: true, trim: true },
    line2: { type: String, trim: true, default: '' },
    landmark: { type: String, trim: true, default: '' },
    city: { type: String, required: true, trim: true },
    state: { type: String, trim: true, default: '' },
    pincode: { type: String, required: true, trim: true },
    deliveryInstructions: { type: String, trim: true },
    contactlessPreferred: { type: Boolean, default: false },
    location: {
      type: { type: String, enum: ['Point'] },
      coordinates: { type: [Number], default: undefined }, // [lng, lat] when pinned/detected
    },
    isDefault: { type: Boolean, default: false },
  },
  { _id: true, timestamps: true }
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, unique: true, sparse: true, trim: true },
    password: { type: String, required: true, select: false },
    avatar: { type: String, default: '' },
    role: {
      type: String,
      enum: [
        'CUSTOMER',
        'SELLER',
        'SELLER_STAFF',
        'DELIVERY_PARTNER',
        'ADMIN',
        'SUPER_ADMIN',
        'OPS_ADMIN',
        'SELLER_ADMIN',
        'DELIVERY_ADMIN',
        'FINANCE_ADMIN',
        'SUPPORT_ADMIN',
        'CATALOGUE_MANAGER',
      ],
      default: 'CUSTOMER',
    },
    sellerApprovalStatus: { type: String, enum: ['PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'CORRECTION_REQUESTED', 'SUSPENDED'], default: undefined, index: true },
    sellerApprovalReason: { type: String, default: '' },
    sellerReviewedAt: { type: Date, default: null },
    sellerReviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    customPermissions: [{ type: String }],
    isActive: { type: Boolean, default: true },
    isEmailVerified: { type: Boolean, default: false },
    isPhoneVerified: { type: Boolean, default: false },
    twoFactorEnabled: { type: Boolean, default: false },
    twoFactorSecret: { type: String, select: false },

    // Customer Quick Commerce features
    addresses: [addressSchema],
    wishlist: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
    walletBalance: { type: Number, default: 0, min: 0 },
    loyaltyPoints: { type: Number, default: 0, min: 0 },
    loyaltyTier: { type: String, enum: ['BRONZE', 'SILVER', 'GOLD', 'PLATINUM'], default: 'BRONZE' },
    referralCode: { type: String, unique: true, sparse: true },
    referredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    membershipPlan: { type: String, enum: ['FREE', 'PREMIUM_MONTHLY', 'PREMIUM_ANNUAL'], default: 'FREE' },
    membershipExpiresAt: { type: Date },

    // Privacy, preferences & notifications
    fcmTokens: [{ type: String }],
    notificationPreferences: {
      inApp: { type: Boolean, default: true },
      push: { type: Boolean, default: true },
      email: { type: Boolean, default: true },
      sms: { type: Boolean, default: true },
      whatsapp: { type: Boolean, default: false },
    },
    consent: {
      privacyAccepted: { type: Boolean, default: true },
      termsVersion: { type: String, default: '2026.1' },
      acceptedAt: { type: Date, default: Date.now },
      marketingOptIn: { type: Boolean, default: false },
    },
    deletionRequestedAt: { type: Date },
    fraudRiskScore: { type: Number, default: 0, min: 0, max: 100 },
    lastLoginAt: { type: Date },
  },
  { timestamps: true }
);

userSchema.index({ role: 1, isActive: 1 });
userSchema.index({ 'addresses.location': '2dsphere' });

userSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  if (!this.referralCode) {
    this.referralCode = `SWY${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
  }
  return next();
});

userSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

module.exports = mongoose.model('User', userSchema);
