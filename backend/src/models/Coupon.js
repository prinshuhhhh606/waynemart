const mongoose = require('mongoose');

const couponSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    title: { type: String, required: true },
    description: { type: String, default: '' },
    discountType: { type: String, enum: ['PERCENTAGE', 'FLAT'], required: true },
    discountValue: { type: Number, required: true, min: 1 },
    maxDiscountAmount: { type: Number, default: 250 },
    minOrderValue: { type: Number, default: 199 },
    fundedBy: { type: String, enum: ['PLATFORM', 'SELLER', 'SHARED'], default: 'PLATFORM' },
    applicableStore: { type: mongoose.Schema.Types.ObjectId, ref: 'Store', default: null },
    applicableCategories: [{ type: String }],
    membershipOnly: { type: Boolean, default: false },
    stackable: { type: Boolean, default: false },
    usageLimit: { type: Number, default: 1000 },
    usedCount: { type: Number, default: 0 },
    perUserLimit: { type: Number, default: 3 },
    campaignBudget: { type: Number, default: 100000 },
    campaignSpent: { type: Number, default: 0 },
    validFrom: { type: Date, default: Date.now },
    validUntil: { type: Date, required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

couponSchema.index({ isActive: 1, validUntil: -1, discountValue: -1 });

module.exports = mongoose.model('Coupon', couponSchema);
