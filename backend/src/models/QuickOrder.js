const mongoose = require('mongoose');

const orderItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    name: { type: String, required: true },
    sku: { type: String, required: true },
    image: { type: String, default: '' },
    variantLabel: { type: String, default: '' },
    quantity: { type: Number, required: true, min: 1 },
    cancelledQuantity: { type: Number, default: 0, min: 0 },
    mrp: { type: Number, required: true },
    unitPrice: { type: Number, required: true },
    gstPercent: { type: Number, default: 5 },
    gstAmount: { type: Number, default: 0 },
    lineTotal: { type: Number, required: true },
    itemStatus: {
      type: String,
      enum: ['ACTIVE', 'CANCELLED', 'REPLACED', 'MISSING', 'DAMAGED'],
      default: 'ACTIVE',
    },
    substitution: {
      requested: { type: Boolean, default: false },
      substituteProduct: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
      substituteName: { type: String, default: '' },
      customerApproved: { type: Boolean, default: null },
    },
  },
  { _id: true }
);

const timelineEventSchema = new mongoose.Schema(
  {
    status: { type: String, required: true },
    note: { type: String, default: '' },
    actorRole: { type: String, default: 'SYSTEM' },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const quickOrderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true, index: true },
    checkoutGroupId: { type: String, required: true, index: true },
    idempotencyKey: { type: String, index: true, sparse: true },

    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    store: { type: mongoose.Schema.Types.ObjectId, ref: 'Store', required: true, index: true },
    cityLaunch: { type: mongoose.Schema.Types.ObjectId, ref: 'CityLaunch', default: null, index: true },
    serviceZone: { type: mongoose.Schema.Types.ObjectId, ref: 'CityZone', default: null },
    city: { type: String, trim: true, index: true },
    straightLineDistanceKm: { type: Number, min: 0, default: null },
    roadDistanceKm: { type: Number, min: 0, default: null },
    deliveryPartner: { type: mongoose.Schema.Types.ObjectId, ref: 'DeliveryPartner', default: null, index: true },

    items: [orderItemSchema],

    deliveryAddress: {
      recipientName: String,
      phone: String,
      houseNumber: String,
      street: String,
      area: String,
      line1: { type: String, required: true },
      line2: String,
      landmark: String,
      city: { type: String, required: true },
      state: String,
      pincode: { type: String, required: true },
      instructions: String,
      contactlessDelivery: { type: Boolean, default: false },
      location: {
        type: { type: String, enum: ['Point'] },
        coordinates: { type: [Number], default: undefined }, // [lng, lat]
      },
    },

    deliveryType: { type: String, enum: ['EXPRESS', 'SCHEDULED'], default: 'EXPRESS' },
    preferredVehicleType: { type: String, enum: ['ANY', 'CYCLE', 'EV_SCOOTER', 'BIKE', 'MINI_VAN'], default: 'ANY' },
    scheduledSlot: { type: String, default: '' },
    estimatedMinutes: { type: Number, default: 16 },
    estimatedDeliveryAt: { type: Date },

    trackingMeta: {
      trackingPhase: {
        type: String,
        enum: [
          'ORDER_PLACED',
          'SELLER_ACCEPTED',
          'PREPARING',
          'READY_FOR_PICKUP',
          'RIDER_SEARCH_PENDING',
          'RIDER_ASSIGNED',
          'RIDER_HEADING_TO_SELLER',
          'RIDER_ARRIVED_AT_SELLER',
          'PICKED_UP',
          'ON_THE_WAY',
          'NEAR_CUSTOMER',
          'ARRIVED_AT_CUSTOMER',
          'DELIVERED',
          'CANCELLED',
        ],
        default: 'ORDER_PLACED',
      },
      riderLocation: {
        type: { type: String, enum: ['Point'], default: 'Point' },
        coordinates: { type: [Number], default: [] }, // [lng, lat]
      },
      lastLocationUpdatedAt: { type: Date, default: null },
      riderToStoreKm: { type: Number, default: null },
      riderToStoreEtaMin: { type: Number, default: null },
      riderToCustomerKm: { type: Number, default: null },
      riderToCustomerEtaMin: { type: Number, default: null },
      distanceTravelledKm: { type: Number, default: 0 },
      routePolyline: { type: [[Number]], default: [] }, // [[lat, lng], ...]
      routeProvider: { type: String, enum: ['', 'MAPBOX', 'GOOGLE_MAPS', 'OSRM'], default: '' },
      expectedArrivalAt: { type: Date, default: null },
      isDelayed: { type: Boolean, default: false },
    },

    // Immutable backend-calculated checkout price snapshot
    priceSnapshot: {
      itemSubtotal: { type: Number, required: true },
      mrpTotal: { type: Number, required: true },
      productSavings: { type: Number, default: 0 },
      deliveryFee: { type: Number, default: 0 },
      platformFee: { type: Number, default: 0 },
      handlingFee: { type: Number, default: 0 },
      gstTotal: { type: Number, default: 0 },
      couponCode: { type: String, default: '' },
      couponDiscount: { type: Number, default: 0 },
      walletUsed: { type: Number, default: 0 },
      grandTotal: { type: Number, required: true },
      commissionAmount: { type: Number, default: 0 },
      sellerPayable: { type: Number, default: 0 },
      deliveryFeeEarning: { type: Number, default: 0 },
    },

    paymentMethod: { type: String, enum: ['RAZORPAY', 'UPI', 'CARD', 'NETBANKING', 'COD', 'WALLET'], required: true },
    paymentStatus: {
      type: String,
      enum: ['PENDING', 'PAID', 'FAILED', 'COD_PENDING', 'COD_COLLECTED', 'PARTIALLY_REFUNDED', 'REFUNDED'],
      default: 'PENDING',
    },
    paymentRef: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', default: null },
    refundAmount: { type: Number, default: 0 },

    status: {
      type: String,
      enum: [
        'PLACED',
        'ACCEPTED',
        'REJECTED',
        'PREPARING',
        'PACKED',
        'READY_FOR_PICKUP',
        'PICKED_UP',
        'OUT_FOR_DELIVERY',
        'DELIVERED',
        'CANCELLED',
        'REFUND_INITIATED',
        'REFUNDED',
      ],
      default: 'PLACED',
      index: true,
    },

    fulfilmentStage: {
      type: String,
      enum: ['ORDER_RECEIVED', 'PICKING', 'PRODUCT_VERIFICATION', 'PACKING', 'STAGING', 'HANDOVER_DONE'],
      default: 'ORDER_RECEIVED',
    },
    assignedPicker: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },

    dispatchStatus: {
      type: String,
      enum: ['NOT_STARTED', 'SEARCHING', 'OFFERED', 'ASSIGNED', 'UNASSIGNED_QUEUE', 'FAILED_RETURN_TO_STORE'],
      default: 'NOT_STARTED',
      index: true,
    },

    pickupOtp: { type: String, default: '' },
    pickupOtpHash: { type: String, default: '' },
    deliveryOtp: { type: String, default: '' },
    deliveryOtpHash: { type: String, default: '' },
    deliveryOtpExpiresAt: { type: Date, default: null },
    deliveryOtpAttempts: { type: Number, default: 0 },
    lastOtpResendAt: { type: Date, default: null },
    pickupVerifiedAt: { type: Date, default: null },
    deliveredAt: { type: Date, default: null },
    deliveryProofImage: { type: String, default: '' },
    cancellationReason: { type: String, default: '' },
    rejectionReason: { type: String, default: '' },

    subscription: {
      isRecurring: { type: Boolean, default: false },
      frequency: { type: String, enum: ['NONE', 'DAILY', 'WEEKLY', 'MONTHLY'], default: 'NONE' },
      nextRunAt: { type: Date, default: null },
    },

    storeRating: {
      rating: { type: Number, min: 1, max: 5 },
      comment: String,
      ratedAt: Date,
    },
    deliveryRating: {
      rating: { type: Number, min: 1, max: 5 },
      comment: String,
      ratedAt: Date,
    },

    slaBreached: { type: Boolean, default: false },
    timeline: [timelineEventSchema],
  },
  { timestamps: true }
);

quickOrderSchema.index({ customer: 1, createdAt: -1 });
quickOrderSchema.index({ store: 1, status: 1, createdAt: -1 });
quickOrderSchema.index({ deliveryPartner: 1, status: 1 });
quickOrderSchema.index({ checkoutGroupId: 1, store: 1 });
quickOrderSchema.index({ idempotencyKey: 1, customer: 1 });
quickOrderSchema.index({ status: 1, createdAt: -1 });
quickOrderSchema.index({ createdAt: -1 });

module.exports = mongoose.model('QuickOrder', quickOrderSchema);
