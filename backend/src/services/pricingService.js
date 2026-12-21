const Coupon = require('../models/Coupon');
const PlatformConfig = require('../models/PlatformConfig');
const CityZone = require('../models/CityZone');
const env = require('../config/env');
const { isValidCoordinatePair } = require('./addressValidationService');
const { cacheGet, cacheSet } = require('../config/redis');

async function getPlatformPricingConfig() {
  const cached = await cacheGet('platform_config:GLOBAL').catch(() => null);
  if (cached) return cached;
  let config = await PlatformConfig.findOne({ key: 'GLOBAL' }).lean();
  if (!config) {
    config = {
      defaultCommissionPercent: env.defaultCommissionPercent,
      platformFee: env.defaultPlatformFee,
      handlingFee: env.defaultHandlingFee,
      baseDeliveryFee: env.defaultDeliveryFee,
      freeDeliveryThreshold: env.freeDeliveryThreshold,
      expressSurcharge: 15,
      peakHourMultiplier: 1.25,
      isPeakHourGlobal: false,
      categoryCommissions: {},
    };
  }
  await cacheSet('platform_config:GLOBAL', config, 30).catch(() => {});
  return config;
}

function haversineDistanceKm(coordsA, coordsB) {
  if (!coordsA || !coordsB) return Infinity;
  const [lng1, lat1] = coordsA;
  const [lng2, lat2] = coordsB;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
}

async function validateAndCalculateCoupon({ couponCode, subtotal, user, storeId, categories = [] }) {
  if (!couponCode) return { discount: 0, coupon: null, error: null };
  const coupon = await Coupon.findOne({ code: couponCode.toUpperCase(), isActive: true });
  if (!coupon) return { discount: 0, coupon: null, error: 'Invalid or expired coupon code' };

  const now = new Date();
  if (coupon.validFrom > now || coupon.validUntil < now) {
    return { discount: 0, coupon: null, error: 'Coupon is outside its validity window' };
  }
  if (coupon.usedCount >= coupon.usageLimit || coupon.campaignSpent >= coupon.campaignBudget) {
    return { discount: 0, coupon: null, error: 'Coupon campaign budget exhausted' };
  }
  if (subtotal < coupon.minOrderValue) {
    return { discount: 0, coupon: null, error: `Minimum order ₹${coupon.minOrderValue} required for ${coupon.code}` };
  }
  if (coupon.membershipOnly && user?.membershipPlan === 'FREE') {
    return { discount: 0, coupon: null, error: `${coupon.code} is exclusive to WayneMart Premium members` };
  }
  if (coupon.applicableStore && String(coupon.applicableStore) !== String(storeId)) {
    return { discount: 0, coupon: null, error: `${coupon.code} is not valid for this store` };
  }
  if (coupon.applicableCategories?.length && !categories.some((c) => coupon.applicableCategories.includes(c))) {
    return { discount: 0, coupon: null, error: `${coupon.code} does not apply to items in this store` };
  }

  let discount = 0;
  if (coupon.discountType === 'PERCENTAGE') {
    discount = Math.round((subtotal * coupon.discountValue) / 100);
    if (coupon.maxDiscountAmount) {
      discount = Math.min(discount, coupon.maxDiscountAmount);
    }
  } else {
    discount = coupon.discountValue;
  }

  discount = Math.min(discount, subtotal);
  return { discount, coupon, error: null };
}

/**
 * Authoritative backend price breakdown per store sub-order.
 * Never trusts client-submitted prices, fees, or discounts.
 */
async function calculateStoreOrderPricing({
  store,
  cityLaunch = null,
  itemsWithProducts, // [{ product, quantity, variantLabel }]
  deliveryCoords,
  deliveryType = 'EXPRESS',
  couponCode = '',
  user = null,
  walletToUse = 0,
  allowMissingDeliveryCoords = false,
}) {
  const [config, zone] = await Promise.all([
    getPlatformPricingConfig(),
    (async () => {
      if (!store.cityZone) return null;
      const zKey = `zone:${store.cityZone}`;
      const cachedZone = await cacheGet(zKey).catch(() => null);
      if (cachedZone) return cachedZone;
      const doc = await CityZone.findById(store.cityZone).lean();
      if (doc) await cacheSet(zKey, doc, 60).catch(() => {});
      return doc;
    })(),
  ]);

  let itemSubtotal = 0;
  let mrpTotal = 0;
  let gstTotal = 0;
  const categories = new Set();

  const pricedItems = itemsWithProducts.map(({ product, quantity, variantLabel }) => {
    let unitPrice = product.sellingPrice;
    let mrp = product.mrp;
    let sku = product.sku;

    if (variantLabel && product.variants?.length) {
      const matched = product.variants.find((v) => v.label === variantLabel);
      if (matched) {
        unitPrice = matched.sellingPrice;
        mrp = matched.mrp;
        sku = matched.sku;
      }
    }

    const lineTotal = Number((unitPrice * quantity).toFixed(2));
    const gstPercent = product.gstPercent ?? 5;
    // Extract inclusive GST or compute standard tax component cleanly
    const gstAmount = Number(((lineTotal * gstPercent) / (100 + gstPercent)).toFixed(2));

    itemSubtotal += lineTotal;
    mrpTotal += Number((mrp * quantity).toFixed(2));
    gstTotal += gstAmount;
    categories.add(product.category);

    return {
      product: product._id,
      name: product.name,
      sku,
      image: product.images?.[0] || '',
      variantLabel: variantLabel || product.unitLabel || '',
      quantity,
      mrp,
      unitPrice,
      gstPercent,
      gstAmount,
      lineTotal,
    };
  });

  itemSubtotal = Number(itemSubtotal.toFixed(2));
  mrpTotal = Number(mrpTotal.toFixed(2));
  gstTotal = Number(gstTotal.toFixed(2));
  const productSavings = Math.max(0, Number((mrpTotal - itemSubtotal).toFixed(2)));

  const hasStoreCoordinates =
    Array.isArray(store.location?.coordinates) &&
    store.location.coordinates.length === 2 &&
    isValidCoordinatePair(store.location.coordinates[1], store.location.coordinates[0]);
  const hasCustomerCoordinates =
    Array.isArray(deliveryCoords) &&
    deliveryCoords.length === 2 &&
    isValidCoordinatePair(deliveryCoords[1], deliveryCoords[0]);
  if (!hasStoreCoordinates || (!hasCustomerCoordinates && !allowMissingDeliveryCoords)) {
    const err = new Error('Validated store and customer GPS coordinates are required to calculate delivery pricing.');
    err.status = 400;
    err.code = 'DELIVERY_GPS_REQUIRED';
    throw err;
  }
  const distanceKm = hasCustomerCoordinates
    ? haversineDistanceKm(store.location.coordinates, deliveryCoords)
    : null;
  const rules = cityLaunch?.pricingRules || zone?.pricingRules || {};
  const freeThreshold = rules.freeDeliveryMinOrder ?? config.freeDeliveryThreshold ?? 499;
  const isPremiumMember = user && user.membershipPlan && user.membershipPlan !== 'FREE';

  let deliveryFee = 0;
  if (!isPremiumMember && itemSubtotal < freeThreshold) {
    const baseFee = rules.baseDeliveryFee ?? config.baseDeliveryFee ?? 29;
    const perKm = rules.perKmFee ?? 4;
    const extraDistance = distanceKm === null ? 0 : Math.max(0, Math.ceil(distanceKm - 2));
    deliveryFee = baseFee + extraDistance * perKm;
    if (deliveryType === 'EXPRESS') {
      deliveryFee += 0;
    }
    if (rules.isPeakHourActive || config.isPeakHourGlobal) {
      deliveryFee = Math.round(deliveryFee * (rules.peakHourMultiplier || config.peakHourMultiplier || 1.25));
    }
  }

  const platformFee = isPremiumMember ? 0 : rules.platformFee ?? config.platformFee ?? 9;
  const handlingFee = rules.handlingFee ?? config.handlingFee ?? 5;

  const couponResult = await validateAndCalculateCoupon({
    couponCode,
    subtotal: itemSubtotal,
    user,
    storeId: store._id,
    categories: Array.from(categories),
  });
  const couponDiscount = couponResult.discount || 0;

  const preWalletTotal = Math.max(0, Number((itemSubtotal + deliveryFee + platformFee + handlingFee - couponDiscount).toFixed(2)));
  const walletUsed = Math.min(preWalletTotal, Math.max(0, Number(walletToUse || 0)));
  const grandTotal = Number((preWalletTotal - walletUsed).toFixed(2));

  // Commission & Seller Payable calculation
  const commissionPct = store.commissionConfig?.percentage ?? config.defaultCommissionPercent ?? 12;
  const commissionAmount = Number(((itemSubtotal * commissionPct) / 100).toFixed(2));
  const sellerCouponShare = couponResult.coupon?.fundedBy === 'SELLER' ? couponDiscount : 0;
  const sellerPayable = Math.max(0, Number((itemSubtotal - commissionAmount - sellerCouponShare).toFixed(2)));
  const deliveryFeeEarning = Math.max(25, Math.round(25 + (distanceKm || 0) * 6));

  return {
    pricedItems,
    distanceKm,
    freeDeliveryEligible: isPremiumMember || itemSubtotal >= freeThreshold,
    freeDeliveryRemaining: Math.max(0, freeThreshold - itemSubtotal),
    couponError: couponResult.error,
    couponApplied: couponResult.coupon,
    priceSnapshot: {
      itemSubtotal,
      mrpTotal,
      productSavings,
      deliveryFee,
      platformFee,
      handlingFee,
      gstTotal,
      couponCode: couponResult.coupon ? couponResult.coupon.code : '',
      couponDiscount,
      walletUsed,
      grandTotal,
      commissionAmount,
      sellerPayable,
      deliveryFeeEarning,
    },
  };
}

module.exports = {
  getPlatformPricingConfig,
  haversineDistanceKm,
  validateAndCalculateCoupon,
  calculateStoreOrderPricing,
};
