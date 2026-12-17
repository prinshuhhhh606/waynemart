const Cart = require('../models/Cart');
const Product = require('../models/Product');
const Store = require('../models/Store');
const { sendSuccess, sendError } = require('../views/apiResponseView');
const { calculateStoreOrderPricing } = require('../services/pricingService');
const { isProductPubliclyVisible } = require('../services/productVisibilityService');
const { parseOptionalCoordinates, hasValidGeoPoint } = require('../services/addressValidationService');

async function buildEnrichedCart(user, lat, lng) {
  let cart = await Cart.findOne({ user: user._id });
  if (!cart) {
    cart = await Cart.create({ user: user._id, items: [] });
  }

  const queryCoords = parseOptionalCoordinates(lat, lng);
  const defaultAddr = user.addresses?.find((a) => a.isDefault) || null;
  const deliveryCoords = queryCoords || (hasValidGeoPoint(defaultAddr?.location) ? defaultAddr.location.coordinates : null);

  // Group items by store
  const storeGroupsMap = new Map();
  for (const item of cart.items) {
    const sid = String(item.store);
    if (!storeGroupsMap.has(sid)) storeGroupsMap.set(sid, []);
    storeGroupsMap.get(sid).push(item);
  }

  const storeBuckets = [];
  let combinedGrandTotal = 0;
  let combinedSavings = 0;
  let totalItemsCount = 0;
  let remainingWallet = cart.useWalletBalance ? Number(user.walletBalance || 0) : 0;

  for (const [storeId, items] of storeGroupsMap.entries()) {
    const store = await Store.findById(storeId).lean();
    if (!store || store.status !== 'ACTIVE' || store.isPaused) continue;

    const validItems = [];
    for (const ci of items) {
      const product = await Product.findById(ci.product).lean();
      if (!isProductPubliclyVisible(product, store)) continue;
      validItems.push({ cartItem: ci, product, quantity: ci.quantity, variantLabel: ci.variantLabel });
      totalItemsCount += ci.quantity;
    }
    if (!validItems.length) continue;

    const pricing = await calculateStoreOrderPricing({
      store,
      itemsWithProducts: validItems.map((v) => ({
        product: v.product,
        quantity: v.quantity,
        variantLabel: v.variantLabel,
      })),
      deliveryCoords,
      deliveryType: cart.deliveryType,
      couponCode: cart.couponCode,
      user,
      walletToUse: remainingWallet,
    });

    remainingWallet = Math.max(0, remainingWallet - pricing.priceSnapshot.walletUsed);
    combinedGrandTotal += pricing.priceSnapshot.grandTotal;
    combinedSavings += pricing.priceSnapshot.productSavings + pricing.priceSnapshot.couponDiscount;

    storeBuckets.push({
      store: {
        _id: store._id,
        name: store.name,
        slug: store.slug,
        address: store.address,
        minOrderValue: store.minOrderValue,
        deliveryTimeMinutes: store.deliveryTimeMinutes,
        isPaused: store.isPaused,
      },
      items: validItems.map((v, idx) => ({
        _id: v.cartItem._id,
        product: v.product,
        quantity: v.quantity,
        variantLabel: v.variantLabel,
        allowSubstitution: v.cartItem.allowSubstitution,
        priced: pricing.pricedItems[idx],
        inStock: v.product.availableStock >= v.quantity && v.product.isAvailable,
      })),
      meetsMinOrder: pricing.priceSnapshot.itemSubtotal >= (store.minOrderValue || 0),
      freeDeliveryEligible: pricing.freeDeliveryEligible,
      freeDeliveryRemaining: pricing.freeDeliveryRemaining,
      couponError: pricing.couponError,
      priceSnapshot: pricing.priceSnapshot,
    });
  }

  return {
    cartId: cart._id,
    totalItemsCount,
    storeCount: storeBuckets.length,
    couponCode: cart.couponCode,
    deliveryType: cart.deliveryType,
    scheduledSlot: cart.scheduledSlot,
    contactlessDelivery: cart.contactlessDelivery,
    deliveryInstructions: cart.deliveryInstructions,
    useWalletBalance: cart.useWalletBalance,
    combinedGrandTotal: Number(combinedGrandTotal.toFixed(2)),
    combinedSavings: Number(combinedSavings.toFixed(2)),
    storeBuckets,
  };
}

async function getCart(req, res, next) {
  try {
    const data = await buildEnrichedCart(req.user, req.query.lat, req.query.lng);
    return sendSuccess(res, { data });
  } catch (err) {
    return next(err);
  }
}

async function addToCart(req, res, next) {
  try {
    const { productId, quantity = 1, variantLabel = '', allowSubstitution = true } = req.body;
    const product = await Product.findById(productId).populate('store', 'status isPaused');
    if (!isProductPubliclyVisible(product, product?.store)) {
      return sendError(res, { status: 404, message: 'Product not available', code: 'PRODUCT_UNAVAILABLE' });
    }
    if (product.availableStock < quantity) {
      return sendError(res, {
        status: 409,
        message: `Only ${product.availableStock} unit(s) available in stock`,
        code: 'INSUFFICIENT_STOCK',
      });
    }

    let cart = await Cart.findOne({ user: req.user._id });
    if (!cart) cart = new Cart({ user: req.user._id, items: [] });

    const existing = cart.items.find(
      (i) => String(i.product) === String(productId) && (i.variantLabel || '') === (variantLabel || '')
    );

    if (existing) {
      const nextQty = existing.quantity + Number(quantity);
      if (nextQty > product.availableStock) {
        return sendError(res, {
          status: 409,
          message: `Cannot add more; max ${product.availableStock} unit(s) in stock`,
          code: 'INSUFFICIENT_STOCK',
        });
      }
      existing.quantity = nextQty;
      existing.allowSubstitution = Boolean(allowSubstitution);
    } else {
      cart.items.push({
        store: product.store,
        product: product._id,
        variantLabel,
        quantity: Number(quantity),
        allowSubstitution: Boolean(allowSubstitution),
      });
    }

    await cart.save();
    const data = await buildEnrichedCart(req.user);
    return sendSuccess(res, { message: 'Cart updated', data });
  } catch (err) {
    return next(err);
  }
}

async function updateCartItemQuantity(req, res, next) {
  try {
    const { productId, quantity, variantLabel = '' } = req.body;
    const cart = await Cart.findOne({ user: req.user._id });
    if (!cart) {
      return sendError(res, { status: 404, message: 'Cart not found', code: 'CART_NOT_FOUND' });
    }

    const idx = cart.items.findIndex(
      (i) => String(i.product) === String(productId) && (i.variantLabel || '') === (variantLabel || '')
    );
    if (idx === -1) {
      return sendError(res, { status: 404, message: 'Item not in cart', code: 'ITEM_NOT_FOUND' });
    }

    if (Number(quantity) <= 0) {
      cart.items.splice(idx, 1);
    } else {
      const product = await Product.findById(productId).populate('store', 'status isPaused');
      if (!isProductPubliclyVisible(product, product?.store) || product.availableStock < Number(quantity)) {
        return sendError(res, {
          status: 409,
          message: `Only ${product?.availableStock || 0} available in stock`,
          code: 'INSUFFICIENT_STOCK',
        });
      }
      cart.items[idx].quantity = Number(quantity);
    }

    await cart.save();
    const data = await buildEnrichedCart(req.user);
    return sendSuccess(res, { message: 'Quantity updated', data });
  } catch (err) {
    return next(err);
  }
}

async function updateCartPreferences(req, res, next) {
  try {
    const { couponCode, deliveryType, scheduledSlot, contactlessDelivery, deliveryInstructions, useWalletBalance } = req.body;
    let cart = await Cart.findOne({ user: req.user._id });
    if (!cart) cart = new Cart({ user: req.user._id, items: [] });

    if (couponCode !== undefined) cart.couponCode = couponCode.toUpperCase().trim();
    if (deliveryType !== undefined) cart.deliveryType = deliveryType;
    if (scheduledSlot !== undefined) cart.scheduledSlot = scheduledSlot;
    if (contactlessDelivery !== undefined) cart.contactlessDelivery = Boolean(contactlessDelivery);
    if (deliveryInstructions !== undefined) cart.deliveryInstructions = deliveryInstructions;
    if (useWalletBalance !== undefined) cart.useWalletBalance = Boolean(useWalletBalance);

    await cart.save();
    const data = await buildEnrichedCart(req.user);
    return sendSuccess(res, { message: 'Cart preferences saved', data });
  } catch (err) {
    return next(err);
  }
}

async function clearCart(req, res, next) {
  try {
    await Cart.findOneAndUpdate({ user: req.user._id }, { $set: { items: [], couponCode: '' } });
    const data = await buildEnrichedCart(req.user);
    return sendSuccess(res, { message: 'Cart cleared', data });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getCart,
  addToCart,
  updateCartItemQuantity,
  updateCartPreferences,
  clearCart,
};
