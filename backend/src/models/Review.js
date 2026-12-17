const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema(
  {
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'QuickOrder', required: true },
    targetType: { type: String, enum: ['PRODUCT', 'STORE', 'DELIVERY_PARTNER'], required: true },
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
    store: { type: mongoose.Schema.Types.ObjectId, ref: 'Store', default: null },
    deliveryPartner: { type: mongoose.Schema.Types.ObjectId, ref: 'DeliveryPartner', default: null },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, trim: true, default: '' },
    images: [{ type: String }],
  },
  { timestamps: true }
);

reviewSchema.index({ product: 1, createdAt: -1 });
reviewSchema.index({ store: 1, createdAt: -1 });

module.exports = mongoose.model('Review', reviewSchema);
