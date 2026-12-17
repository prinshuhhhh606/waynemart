const mongoose = require('mongoose');

const cartItemSchema = new mongoose.Schema(
  {
    store: { type: mongoose.Schema.Types.ObjectId, ref: 'Store', required: true },
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    variantLabel: { type: String, default: '' },
    quantity: { type: Number, required: true, min: 1, max: 50 },
    allowSubstitution: { type: Boolean, default: true },
    substituteProduct: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
  },
  { _id: true }
);

const cartSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    items: [cartItemSchema],
    couponCode: { type: String, uppercase: true, trim: true, default: '' },
    deliveryType: { type: String, enum: ['EXPRESS', 'SCHEDULED'], default: 'EXPRESS' },
    scheduledSlot: { type: String, default: '' },
    contactlessDelivery: { type: Boolean, default: false },
    deliveryInstructions: { type: String, default: '' },
    useWalletBalance: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Cart', cartSchema);
