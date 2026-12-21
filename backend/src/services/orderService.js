const crypto = require('crypto');
const { runWithTransaction } = require('../config/db');
const Cart = require('../models/Cart');
const Store = require('../models/Store');
const Product = require('../models/Product');
const QuickOrder = require('../models/QuickOrder');
const Coupon = require('../models/Coupon');
const Payment = require('../models/Payment');
const User = require('../models/User');
const { calculateStoreOrderPricing, haversineDistanceKm } = require('./pricingService');
const { reserveStockAtomic, restoreStockAtomic } = require('./inventoryService');
const { createGatewayOrder, captureOrderPayment, processOrderRefund, createLedgerEntry } = require('./paymentService');
const { sendNotification } = require('./notificationService');
const { emitDomainEvent } = require('./auditService');
const { isProductPubliclyVisible, isProductOrderable } = require('./productVisibilityService');
const { invalidateAdminCaches } = require('../config/redis');
const { getCustomerDeliveryCoverage, getStoreDeliveryCoverage } = require('./cityLaunchService');
const { computeRouteStats } = require('./trackingService');
const {
  buildStructuredAddress,
  parseOptionalCoordinates,
  hasValidGeoPoint,
  normalizePhoneNumber,
} = require('./addressValidationService');

function generateOtp() {
  return String(crypto.randomInt(1000, 9999));
}

function hashOtp(otp) {
  return crypto.createHash('sha256').update(String(otp)).digest('hex');
}

function generateOrderNumber() {
  return `SWY-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

/**
 * Multi-store checkout: splits cart by store, validates serviceability & min order value,
 * atomically reserves stock, prevents duplicate submission via idempotencyKey,
 * and creates Payment + Ledger + Notifications.
 */
async function checkoutMultiStoreCart({
  user,
  addressId,
  customAddress,
  checkoutGps,
  paymentMethod = 'RAZORPAY',
  idempotencyKey,
  deliveryType = 'EXPRESS',
  preferredVehicleType = 'ANY',
  scheduledSlot = '',
  contactlessDelivery = false,
  deliveryInstructions = '',
  couponCode = '',
  useWalletBalance = false,
  subscriptionFrequency = 'NONE',
}) {
  const effectiveKey = idempotencyKey || `IDEM-${user._id}-${Date.now()}`;

  // Idempotency check: prevent duplicate order creation / double charging
  const existingOrders = await QuickOrder.find({ idempotencyKey: effectiveKey, customer: user._id });
  if (existingOrders.length > 0) {
    const existingPayment = await Payment.findOne({ idempotencyKey: effectiveKey });
    return {
      checkoutGroupId: existingOrders[0].checkoutGroupId,
      orders: existingOrders,
      payment: existingPayment,
      duplicatePrevented: true,
    };
  }

  const cart = await Cart.findOne({ user: user._id });
  if (!cart || !cart.items.length) {
    const err = new Error('Your cart is empty');
    err.status = 400;
    err.code = 'EMPTY_CART';
    throw err;
  }

  let deliveryAddress = null;
  if (addressId) {
    deliveryAddress = (user.addresses || []).find((a) => String(a._id) === String(addressId)) || null;
    if (!deliveryAddress) {
      const err = new Error('Selected delivery address was not found. Please select or add a delivery address.');
      err.status = 400;
      err.code = 'ADDRESS_NOT_FOUND';
      throw err;
    }
  } else if (customAddress) {
    const validatedCustom = buildStructuredAddress(customAddress, { isStore: false });
    const rawCoords = customAddress.location?.coordinates;
    const customCoords =
      Array.isArray(rawCoords) && rawCoords.length === 2
        ? parseOptionalCoordinates(rawCoords[1], rawCoords[0])
        : parseOptionalCoordinates(customAddress.lat, customAddress.lng);
    deliveryAddress = {
      ...customAddress,
      ...validatedCustom,
      ...(customCoords ? { location: { type: 'Point', coordinates: customCoords } } : { location: undefined }),
    };
  } else if (!user.addresses || user.addresses.length === 0) {
    const err = new Error('Please add your delivery address');
    err.status = 400;
    err.code = 'ADDRESS_REQUIRED';
    throw err;
  } else {
    deliveryAddress = user.addresses.find((a) => a.isDefault) || null;
    if (!deliveryAddress) {
      const err = new Error('Please select a delivery address before checkout');
      err.status = 400;
      err.code = 'ADDRESS_SELECTION_REQUIRED';
      throw err;
    }
  }

  const orderTimeGpsCoords = checkoutGps
    ? parseOptionalCoordinates(checkoutGps.lat, checkoutGps.lng)
    : null;
  const deliveryCoords =
    (hasValidGeoPoint(deliveryAddress.location) ? deliveryAddress.location.coordinates : null) || orderTimeGpsCoords;
  const customerCoverage = await getCustomerDeliveryCoverage({
    coordinates: deliveryCoords,
    city: deliveryAddress.city,
    state: deliveryAddress.state || '',
    pincode: deliveryAddress.pincode || '',
  });
  deliveryAddress.city = customerCoverage.launch.city;
  deliveryAddress.state = customerCoverage.launch.state;

  // Group cart items by store
  const storeGroups = new Map();
  for (const item of cart.items) {
    const key = String(item.store);
    if (!storeGroups.has(key)) storeGroups.set(key, []);
    storeGroups.get(key).push(item);
  }

  // Road distance/ETA comes from a routing provider. If routing is unavailable,
  // preserve null and let live tracking supply an ETA when a rider is assigned.
  const roadRoutes = new Map();
  await Promise.all(Array.from(storeGroups.keys()).map(async (storeId) => {
    if (!deliveryCoords) return;
    const routeStore = await Store.findById(storeId).select('location').lean();
    if (!hasValidGeoPoint(routeStore?.location)) return;
    const route = await computeRouteStats(routeStore.location.coordinates, deliveryCoords).catch(() => null);
    roadRoutes.set(String(storeId), route);
  }));

  const checkoutGroupId = `GRP-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const createdOrders = [];
  const storeInfoMap = new Map();
  let totalPayableAcrossStores = 0;
  let remainingWallet = useWalletBalance ? Number(user.walletBalance || 0) : 0;

  await runWithTransaction(async (session) => {
    for (const [storeId, groupItems] of storeGroups.entries()) {
      const store = await Store.findById(storeId).populate('owner', 'sellerApprovalStatus isActive').session(session);
      if (!store || store.status !== 'ACTIVE') {
        const err = new Error(`Store ${store?.name || storeId} is currently unavailable`);
        err.status = 400;
        err.code = 'STORE_UNAVAILABLE';
        throw err;
      }
      storeInfoMap.set(String(store._id), { owner: store.owner, name: store.name });
      if (store.isPaused) {
        const err = new Error(`${store.name} is temporarily paused: ${store.pauseReason || 'High demand'}`);
        err.status = 400;
        err.code = 'STORE_PAUSED';
        throw err;
      }

      const storeCoverage = await getStoreDeliveryCoverage(store);
      if (String(storeCoverage.launch._id) !== String(customerCoverage.launch._id)) {
        const err = new Error('The selected store and delivery address are not in the same active Quick Commerce city.');
        err.status = 400;
        err.code = 'CROSS_CITY_DELIVERY_BLOCKED';
        throw err;
      }

      const hasStoreCoords = hasValidGeoPoint(store.location);
      if (!hasStoreCoords) {
        const err = new Error(`${store.name} has no verified GPS pin and cannot accept Quick Commerce orders.`);
        err.status = 400;
        err.code = 'STORE_GPS_REQUIRED';
        throw err;
      }
      const manualPincodeDelivery = customerCoverage.locationSource === 'PINCODE';
      if (manualPincodeDelivery && String(storeCoverage.zone._id) !== String(customerCoverage.zone._id)) {
        const err = new Error(`${store.name} does not serve this delivery pincode.`);
        err.status = 400;
        err.code = 'CUSTOMER_OUTSIDE_SERVICE_ZONE';
        throw err;
      }
      const distanceKm = deliveryCoords ? haversineDistanceKm(store.location.coordinates, deliveryCoords) : null;
      const maxDistanceKm = Math.min(
        Number(customerCoverage.launch.maxDeliveryRadiusKm || 10),
        Number(store.serviceRadiusKm || customerCoverage.launch.maxDeliveryRadiusKm || 10)
      );
      if (distanceKm !== null && distanceKm > maxDistanceKm) {
        const err = new Error(`${store.name} is ${distanceKm} km away; the maximum Quick Commerce distance for this city is ${maxDistanceKm} km.`);
        err.status = 400;
        err.code = 'MAX_DELIVERY_RADIUS_EXCEEDED';
        throw err;
      }

      const itemsWithProducts = [];
      for (const ci of groupItems) {
        const product = await Product.findOne({ _id: ci.product, store: store._id }).session(session);
        if (!isProductPubliclyVisible(product, store)) {
          const err = new Error(`Product ${product?.name || ci.product} is unavailable or pending approval`);
          err.status = 409;
          err.code = 'PRODUCT_UNAVAILABLE';
          throw err;
        }
        if (!isProductOrderable(product, store)) {
          const err = new Error(`${store.name} or ${product.name} is currently unavailable to accept orders`);
          err.status = 400;
          err.code = 'STORE_UNAVAILABLE';
          throw err;
        }
        if ((product.availableStock ?? 0) < ci.quantity) {
          const err = new Error(`Only ${product.availableStock ?? 0} unit(s) left for ${product.name}`);
          err.status = 409;
          err.code = 'INSUFFICIENT_STOCK';
          throw err;
        }
        itemsWithProducts.push({ product, quantity: ci.quantity, variantLabel: ci.variantLabel });
      }

      const pricing = await calculateStoreOrderPricing({
        store,
        cityLaunch: customerCoverage.launch,
        itemsWithProducts,
        deliveryCoords,
        deliveryType,
        couponCode: couponCode || cart.couponCode,
        user,
        walletToUse: remainingWallet,
        allowMissingDeliveryCoords: manualPincodeDelivery,
      });

      const minOrderValue = Math.max(Number(store.minOrderValue || 0), Number(customerCoverage.launch.minOrderValue || 0));
      if (pricing.priceSnapshot.itemSubtotal < minOrderValue) {
        const err = new Error(`${store.name} requires a minimum order of ₹${minOrderValue}`);
        err.status = 400;
        err.code = 'MIN_ORDER_NOT_MET';
        throw err;
      }

      remainingWallet = Math.max(0, remainingWallet - pricing.priceSnapshot.walletUsed);

      const pickupOtpCode = generateOtp();
      const deliveryOtpCode = generateOtp();
      const route = roadRoutes.get(String(store._id));
      const estimatedMinutes = deliveryType === 'SCHEDULED'
        ? 60
        : route?.etaMinutes != null ? store.prepTimeMinutes + route.etaMinutes : null;
      const orderPayload = {
        orderNumber: generateOrderNumber(),
        checkoutGroupId,
        idempotencyKey: effectiveKey,
        customer: user._id,
        store: store._id,
        cityLaunch: customerCoverage.launch._id,
        serviceZone: customerCoverage.zone._id,
        city: customerCoverage.launch.city,
        straightLineDistanceKm: distanceKm,
        roadDistanceKm: route?.distanceKm ?? null,
        items: pricing.pricedItems,
        deliveryAddress: {
          recipientName: deliveryAddress.recipientName || user.name,
          phone: (() => {
            const rawPhone = String(deliveryAddress.phone || user.phone || '').trim();
            if (!rawPhone) return '';
            try {
              return normalizePhoneNumber(rawPhone, { required: false }) || rawPhone;
            } catch {
              return rawPhone.replace(/[^\d+]/g, '').slice(0, 15) || rawPhone;
            }
          })(),
          houseNumber: deliveryAddress.houseNumber || '',
          street: deliveryAddress.street || '',
          area: deliveryAddress.area || '',
          line1: deliveryAddress.line1,
          line2: deliveryAddress.line2 || '',
          landmark: deliveryAddress.landmark || '',
          city: deliveryAddress.city,
          state: deliveryAddress.state || '',
          pincode: deliveryAddress.pincode,
          instructions: deliveryInstructions || deliveryAddress.deliveryInstructions || '',
          contactlessDelivery: Boolean(contactlessDelivery || deliveryAddress.contactlessPreferred),
          ...(deliveryCoords ? { location: { type: 'Point', coordinates: deliveryCoords } } : {}),
        },
        deliveryType,
        preferredVehicleType: preferredVehicleType || 'ANY',
        scheduledSlot,
        estimatedMinutes,
        estimatedDeliveryAt: estimatedMinutes !== null ? new Date(Date.now() + estimatedMinutes * 60 * 1000) : null,
        trackingMeta: {
          trackingPhase: 'ORDER_PLACED',
          expectedArrivalAt: estimatedMinutes !== null ? new Date(Date.now() + estimatedMinutes * 60 * 1000) : null,
        },
        priceSnapshot: pricing.priceSnapshot,
        paymentMethod,
        paymentStatus: paymentMethod === 'COD' ? 'COD_PENDING' : pricing.priceSnapshot.grandTotal === 0 ? 'PAID' : 'PENDING',
        status: 'PLACED',
        pickupOtp: pickupOtpCode,
        pickupOtpHash: hashOtp(pickupOtpCode),
        deliveryOtp: deliveryOtpCode,
        deliveryOtpHash: hashOtp(deliveryOtpCode),
        deliveryOtpExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        subscription: {
          isRecurring: subscriptionFrequency !== 'NONE',
          frequency: subscriptionFrequency,
          nextRunAt: subscriptionFrequency !== 'NONE' ? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) : null,
        },
        timeline: [
          {
            status: 'PLACED',
            note: `Order placed (${store.name})`,
            actorRole: 'CUSTOMER',
            actorId: user._id,
          },
        ],
      };

      const [order] = await QuickOrder.create([orderPayload], { session });

      // Atomic stock reservation for every item
      for (const item of pricing.pricedItems) {
        await reserveStockAtomic({
          storeId: store._id,
          productId: item.product,
          quantity: item.quantity,
          orderId: order._id,
          userId: user._id,
          session,
        });
      }

      if (pricing.couponApplied) {
        await Coupon.findByIdAndUpdate(
          pricing.couponApplied._id,
          { $inc: { usedCount: 1, campaignSpent: pricing.priceSnapshot.couponDiscount } },
          { session }
        );
      }

      if (pricing.priceSnapshot.walletUsed > 0) {
        await User.findByIdAndUpdate(user._id, { $inc: { walletBalance: -pricing.priceSnapshot.walletUsed } }, { session });
        await createLedgerEntry(
          {
            order: order._id,
            customer: user._id,
            entryType: 'WALLET_DEBIT',
            direction: 'DEBIT',
            amount: pricing.priceSnapshot.walletUsed,
            description: `Wallet applied to ${order.orderNumber}`,
          },
          session
        );
      }

      await emitDomainEvent({
        eventType: 'ORDER_CREATED',
        aggregateType: 'QuickOrder',
        aggregateId: order._id,
        payload: { orderNumber: order.orderNumber, storeId: store._id, total: pricing.priceSnapshot.grandTotal },
        session,
      });

      totalPayableAcrossStores += pricing.priceSnapshot.grandTotal;
      createdOrders.push(order);
    }

    // Create unified Payment record for the checkout group
    const payment = await createGatewayOrder({
      checkoutGroupId,
      orderIds: createdOrders.map((o) => o._id),
      customerId: user._id,
      amount: Number(totalPayableAcrossStores.toFixed(2)),
      paymentMethod,
      idempotencyKey: effectiveKey,
    });

    for (const ord of createdOrders) {
      ord.paymentRef = payment._id;
      await ord.save({ session });
    }

    if (paymentMethod === 'COD' || totalPayableAcrossStores === 0) {
      if (totalPayableAcrossStores === 0) {
        await captureOrderPayment({ payment, gatewayPaymentId: 'WALLET_FULL', signature: 'WALLET', session });
      }
      // Clear cart immediately for COD / full-wallet; for online gateway, cleared on checkout & verified
    }

    cart.items = [];
    cart.couponCode = '';
    await cart.save({ session });
  });

  // Loyalty points reward (1 pt per ₹50)
  const earnedPoints = Math.floor(totalPayableAcrossStores / 50);
  if (earnedPoints > 0) {
    await User.findByIdAndUpdate(user._id, { $inc: { loyaltyPoints: earnedPoints } });
  }

  // Notify customer & each seller without duplicate DB store lookups
  for (const ord of createdOrders) {
    const storeInfo = storeInfoMap.get(String(ord.store));
    sendNotification({
      recipientId: user._id,
      eventType: 'ORDER_PLACED',
      title: `Order #${ord.orderNumber} placed`,
      body: `Your order with ${storeInfo?.name} (₹${ord.priceSnapshot.grandTotal}) is awaiting store confirmation.`,
      metadata: { orderId: ord._id },
    }).catch(() => {});

    if (storeInfo?.owner) {
      sendNotification({
        recipientId: storeInfo.owner,
        eventType: 'NEW_SELLER_ORDER',
        title: `New Order #${ord.orderNumber}`,
        body: `${ord.items.length} item(s) • ₹${ord.priceSnapshot.grandTotal} • ${ord.paymentMethod}`,
        metadata: { orderId: ord._id, storeId: ord.store },
      }).catch(() => {});
    }
  }
  invalidateAdminCaches().catch(() => {});

  const payment = await Payment.findOne({ checkoutGroupId }).lean();
  return { checkoutGroupId, orders: createdOrders, payment, duplicatePrevented: false };
}

/**
 * Partial item or full order cancellation according to business rules.
 */
async function cancelOrderOrItems({ order, user, itemIds = [], reason = 'Cancelled by customer' }) {
  const nonCancellableStatuses = ['PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED', 'REFUNDED'];
  if (nonCancellableStatuses.includes(order.status) && !['ADMIN', 'SUPER_ADMIN', 'SUPPORT_ADMIN'].includes(user.role)) {
    const err = new Error(`Order cannot be cancelled once status is ${order.status}`);
    err.status = 400;
    throw err;
  }

  const fromReserved = order.paymentStatus === 'PENDING' && order.paymentMethod !== 'COD';

  if (itemIds.length > 0 && itemIds.length < order.items.filter((i) => i.itemStatus === 'ACTIVE').length) {
    // Partial item cancellation
    let refundDelta = 0;
    for (const item of order.items) {
      if (itemIds.includes(String(item._id)) && item.itemStatus === 'ACTIVE') {
        item.itemStatus = 'CANCELLED';
        item.cancelledQuantity = item.quantity;
        refundDelta += item.lineTotal;

        await restoreStockAtomic({
          storeId: order.store,
          productId: item.product,
          quantity: item.quantity,
          fromReserved,
          reason: `Partial cancellation: ${reason}`,
          orderId: order._id,
          userId: user._id,
        });
      }
    }
    order.timeline.push({
      status: 'PARTIAL_CANCELLATION',
      note: `Cancelled ${itemIds.length} item(s): ${reason}`,
      actorRole: user.role,
      actorId: user._id,
    });
    await order.save();

    if (order.paymentStatus === 'PAID' && refundDelta > 0) {
      await processOrderRefund({ order, amount: refundDelta, reason, refundToWallet: true });
    }
    return order;
  }

  // Full order cancellation
  order.status = 'CANCELLED';
  order.cancellationReason = reason;
  order.timeline.push({ status: 'CANCELLED', note: reason, actorRole: user.role, actorId: user._id });
  await order.save();

  for (const item of order.items) {
    if (item.itemStatus === 'ACTIVE') {
      item.itemStatus = 'CANCELLED';
      await restoreStockAtomic({
        storeId: order.store,
        productId: item.product,
        quantity: item.quantity,
        fromReserved,
        reason,
        orderId: order._id,
        userId: user._id,
      });
    }
  }
  await order.save();

  if (order.paymentStatus === 'PAID') {
    await processOrderRefund({ order, amount: order.priceSnapshot.grandTotal, reason, refundToWallet: true });
  }

  return order;
}

module.exports = {
  checkoutMultiStoreCart,
  cancelOrderOrItems,
  generateOrderNumber,
  generateOtp,
  hashOtp,
};
