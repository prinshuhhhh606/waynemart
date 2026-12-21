const Cart = require('../models/Cart');
const Product = require('../models/Product');
const Store = require('../models/Store');
const { sendSuccess, sendError } = require('../views/apiResponseView');
const { calculateStoreOrderPricing, haversineDistanceKm } = require('../services/pricingService');
const { isProductPubliclyVisible } = require('../services/productVisibilityService');
const { getCustomerDeliveryCoverage, getStoreDeliveryCoverage } = require('../services/cityLaunchService');
const { parseOptionalCoordinates, hasValidGeoPoint } = require('../services/addressValidationService');

function resolveDeliveryCoordinates({ queryCoordinates, selectedCity, defaultAddress }) {
  if (queryCoordinates) return queryCoordinates;

  // When the customer selected a specific address, never borrow GPS from the
  // default address. The two addresses may be in different cities.
  if (String(selectedCity || '').trim()) return null;

  return hasValidGeoPoint(defaultAddress?.location) ? defaultAddress.location.coordinates : null;
}

async function buildEnrichedCart(user, lat, lng, selectedCity = '', selectedState = '', selectedPincode = '') {
  let cart = await Cart.findOne({ user: user._id });
  if (!cart) {
    cart = await Cart.create({ user: user._id, items: [] });
  }

  const queryCoords = parseOptionalCoordinates(lat, lng);
  const defaultAddr = user.addresses?.find((a) => a.isDefault) || null;
  const deliveryCoords = resolveDeliveryCoordinates({ queryCoordinates: queryCoords, selectedCity, defaultAddress: defaultAddr });
  let customerCoverage = null;
  let customerCoverageError = null;
  const coverageCity = selectedCity || defaultAddr?.city || '';
  const coverageState = selectedState || (!selectedCity ? defaultAddr?.state : '') || '';
  const coveragePincode = selectedPincode || (!selectedCity ? defaultAddr?.pincode : '') || '';
  if (deliveryCoords || (coverageCity && coveragePincode)) {
    try {
      customerCoverage = await getCustomerDeliveryCoverage({
        coordinates: deliveryCoords,
        city: coverageCity,
        state: coverageState,
        pincode: coveragePincode,
      });
    } catch (err) { customerCoverageError = err; }
  }

  // Group items by store
  const storeGroupsMap = new Map();
  const storeIdSet = new Set();
  const productIdSet = new Set();
  for (const item of cart.items) {
    const sid = String(item.store);
    storeIdSet.add(sid);
    productIdSet.add(String(item.product));
    if (!storeGroupsMap.has(sid)) storeGroupsMap.set(sid, []);
    storeGroupsMap.get(sid).push(item);
  }

  const [storeDocs, productDocs] =
    storeIdSet.size > 0
      ? await Promise.all([
          Store.find({ _id: { $in: Array.from(storeIdSet) } }).populate('owner', 'sellerApprovalStatus isActive').lean(),
          Product.find({ _id: { $in: Array.from(productIdSet) } })
            .select(
              'name brand sku slug category unitLabel images sellingPrice mrp discountPercent gstPercent availableStock minStockAlert isAvailable isOutOfStock store variants approvalStatus publicationStatus isPublished isDeleted deletedAt'
            )
            .lean(),
        ])
      : [[], []];
  const storeMap = new Map(storeDocs.map((s) => [String(s._id), s]));
  const productMap = new Map(productDocs.map((p) => [String(p._id), p]));

  const storeBuckets = [];
  let combinedGrandTotal = 0;
  let combinedSavings = 0;
  let totalItemsCount = 0;
  let remainingWallet = cart.useWalletBalance ? Number(user.walletBalance || 0) : 0;

  for (const [storeId, items] of storeGroupsMap.entries()) {
    const store = storeMap.get(storeId);
    if (!store || !isProductPubliclyVisible({ approvalStatus: 'APPROVED', publicationStatus: 'PUBLISHED', isPublished: true }, store)) continue;
    let storeCoverage = null;
    if (customerCoverage) {
      try { storeCoverage = await getStoreDeliveryCoverage(store); } catch { storeCoverage = null; }
    }
    const sameCity = Boolean(customerCoverage && storeCoverage && String(customerCoverage.launch._id) === String(storeCoverage.launch._id));
    const sameServiceZone = Boolean(customerCoverage?.zone && storeCoverage?.zone && String(customerCoverage.zone._id) === String(storeCoverage.zone._id));
    const maxDistanceKm = sameCity ? Math.min(Number(customerCoverage.launch.maxDeliveryRadiusKm || 10), Number(store.serviceRadiusKm || 10)) : 0;
    const distanceKm = deliveryCoords && Array.isArray(store.location?.coordinates) && store.location.coordinates.length === 2
      ? Number(haversineDistanceKm(store.location.coordinates, deliveryCoords).toFixed(2))
      : null;
    const withinRadius = deliveryCoords
      ? Number.isFinite(distanceKm) && distanceKm <= maxDistanceKm
      : Boolean(customerCoverage?.locationSource === 'PINCODE' && sameCity && sameServiceZone);
    const effectiveMinOrderValue = Math.max(Number(store.minOrderValue || 0), Number(customerCoverage?.launch?.minOrderValue || 0));

    const validItems = [];
    for (const ci of items) {
      const product = productMap.get(String(ci.product));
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
      cityLaunch: customerCoverage?.launch,
      allowMissingDeliveryCoords: !deliveryCoords,
    });

    remainingWallet = Math.max(0, remainingWallet - pricing.priceSnapshot.walletUsed);
    combinedGrandTotal += pricing.priceSnapshot.grandTotal;
    combinedSavings += pricing.priceSnapshot.productSavings + pricing.priceSnapshot.couponDiscount;

    storeBuckets.push({
      store: {
        _id: store._id,
        name: store.name,
        slug: store.slug,
        status: store.status,
        address: store.address,
        minOrderValue: effectiveMinOrderValue,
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
        inStock: v.product.availableStock >= v.quantity,
        productAvailable: v.product.isAvailable === true,
        canPurchase: sameCity && withinRadius && store.status === 'ACTIVE' && !store.isPaused && v.product.availableStock >= v.quantity && v.product.isAvailable === true,
      })),
      meetsMinOrder: pricing.priceSnapshot.itemSubtotal >= effectiveMinOrderValue,
      ...(() => {
        const isServiceable = sameCity && withinRadius;
        let serviceabilityReason = '';
        if (customerCoverageError) serviceabilityReason = customerCoverageError.message;
        else if (!deliveryCoords && customerCoverage?.locationSource !== 'PINCODE') serviceabilityReason = 'Choose a delivery location with GPS or enter an in-service pincode to check Quick Commerce coverage.';
        else if (!sameCity) serviceabilityReason = 'Store and delivery location are not in the same launched Quick Commerce city.';
        else if (customerCoverage?.locationSource === 'PINCODE' && !sameServiceZone) serviceabilityReason = 'This pincode is not covered by this store service zone.';
        else if (!withinRadius) serviceabilityReason = `${store.name} is ${distanceKm} km away; city limit is ${maxDistanceKm} km.`;
        return {
          distanceKm,
          isServiceable,
          serviceabilityReason,
          // Seller online state is independent of whether this address is
          // serviceable. A different city should show a coverage blocker,
          // not incorrectly label an active seller as offline.
          sellerAcceptingOrders: store.status === 'ACTIVE' && store.isPaused !== true,
          allItemsInStock: validItems.every((v) => (v.product.availableStock ?? 0) >= v.quantity),
          allProductsAvailable: validItems.every((v) => v.product.isAvailable === true),
        };
      })(),
      freeDeliveryEligible: pricing.freeDeliveryEligible,
      freeDeliveryRemaining: pricing.freeDeliveryRemaining,
      couponError: pricing.couponError,
      priceSnapshot: pricing.priceSnapshot,
    });
  }

  const checkoutBlockers = [];
  if (!customerCoverage && storeBuckets.length) {
    checkoutBlockers.push({ type: customerCoverageError?.code || 'CUSTOMER_GPS_REQUIRED', message: customerCoverageError?.message || 'Choose a delivery location with GPS to check Quick Commerce coverage.' });
  }
  for (const bucket of storeBuckets) {
    if (!bucket.sellerAcceptingOrders) {
      checkoutBlockers.push({
        type: 'STORE_UNAVAILABLE',
        storeId: bucket.store._id,
        storeName: bucket.store.name,
        message: `${bucket.store.name} is currently offline and cannot accept orders.`,
      });
    }
    if (!bucket.meetsMinOrder) {
      const shortBy = Math.max(0, (bucket.store.minOrderValue || 0) - (bucket.priceSnapshot?.itemSubtotal || 0));
      checkoutBlockers.push({
        type: 'MIN_ORDER_NOT_MET',
        storeId: bucket.store._id,
        storeName: bucket.store.name,
        message: `${bucket.store.name} requires a minimum order of ₹${bucket.store.minOrderValue} (add ₹${shortBy} more).`,
      });
    }
    if (bucket.isServiceable === false) {
      checkoutBlockers.push({
        type: bucket.serviceabilityReason?.includes('currently offline') ? 'STORE_UNAVAILABLE' : 'OUT_OF_SERVICE_AREA',
        storeId: bucket.store._id,
        storeName: bucket.store.name,
        message: bucket.serviceabilityReason,
      });
    }
    if (bucket.allItemsInStock === false) {
      checkoutBlockers.push({
        type: 'INSUFFICIENT_STOCK',
        storeId: bucket.store._id,
        storeName: bucket.store.name,
        message: `Some items in ${bucket.store.name} exceed currently available stock.`,
      });
    }
    if (bucket.allProductsAvailable === false) {
      checkoutBlockers.push({
        type: 'PRODUCT_UNAVAILABLE',
        storeId: bucket.store._id,
        storeName: bucket.store.name,
        message: `Some products from ${bucket.store.name} are currently unavailable.`,
      });
    }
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
    priceEstimateOnly: !deliveryCoords,
    manualPincodeDelivery: customerCoverage?.locationSource === 'PINCODE',
    combinedGrandTotal: Number(combinedGrandTotal.toFixed(2)),
    combinedSavings: Number(combinedSavings.toFixed(2)),
    allStoresMeetMinOrder: storeBuckets.every((b) => b.meetsMinOrder),
    allStoresServiceable: storeBuckets.every((b) => b.isServiceable !== false),
    allItemsInStock: storeBuckets.every((b) => b.allItemsInStock !== false),
    canCheckout: storeBuckets.length > 0 && checkoutBlockers.length === 0,
    checkoutBlockers,
    storeBuckets,
  };
}

async function getCart(req, res, next) {
  try {
    const data = await buildEnrichedCart(req.user, req.query.lat, req.query.lng, req.query.city, req.query.state, req.query.pincode);
    return sendSuccess(res, { data });
  } catch (err) {
    return next(err);
  }
}

async function addToCart(req, res, next) {
  try {
    const { productId, quantity = 1, variantLabel = '', allowSubstitution = true } = req.body;
    const product = await Product.findById(productId).populate({ path: 'store', select: 'status isPaused owner', populate: { path: 'owner', select: 'sellerApprovalStatus isActive' } });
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
    if (product.isAvailable !== true) {
      return sendError(res, { status: 409, message: 'This product is currently unavailable', code: 'PRODUCT_UNAVAILABLE' });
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
      const product = await Product.findById(productId).populate({ path: 'store', select: 'status isPaused owner', populate: { path: 'owner', select: 'sellerApprovalStatus isActive' } });
      if (!isProductPubliclyVisible(product, product?.store) || product.isAvailable !== true || product.availableStock < Number(quantity)) {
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
  resolveDeliveryCoordinates,
};
