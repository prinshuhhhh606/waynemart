const env = require('../config/env');
const QuickOrder = require('../models/QuickOrder');
const Cart = require('../models/Cart');
const Store = require('../models/Store');
const Product = require('../models/Product');
const Review = require('../models/Review');
const DeliveryPartner = require('../models/DeliveryPartner');
const { sendSuccess, sendError, presentOrderForRole } = require('../views/apiResponseView');
const { renderOrderInvoiceHtml } = require('../views/invoiceView');
const { checkoutMultiStoreCart, cancelOrderOrItems, generateOtp, hashOtp } = require('../services/orderService');
const { getOrderTrackingSnapshot } = require('../services/trackingService');
const { sendNotification } = require('../services/notificationService');
const { isProductPubliclyVisible } = require('../services/productVisibilityService');

async function checkout(req, res, next) {
  try {
    const result = await checkoutMultiStoreCart({
      user: req.user,
      ...req.body,
    });

    const populated = await QuickOrder.find({ _id: { $in: result.orders.map((o) => o._id) } })
      .populate('store', 'name address deliveryTimeMinutes')
      .lean();

    return sendSuccess(res, {
      status: result.duplicatePrevented ? 200 : 201,
      message: result.duplicatePrevented
        ? 'Duplicate checkout prevented; returning existing order'
        : `Created ${populated.length} store order(s) cleanly`,
      data: {
        checkoutGroupId: result.checkoutGroupId,
        orders: populated.map((o) => presentOrderForRole(o, 'CUSTOMER')),
        payment: result.payment,
        razorpay: {
          enabled: Boolean(env.razorpayKeyId && env.razorpayKeySecret),
          keyId: env.razorpayKeyId || null,
          mode: env.razorpayKeyId && env.razorpayKeySecret ? 'RAZORPAY_CHECKOUT' : 'TEST_SANDBOX',
        },
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function getMyOrders(req, res, next) {
  try {
    const orders = await QuickOrder.find({ customer: req.user._id })
      .populate('store', 'name slug address logo deliveryTimeMinutes')
      .populate('deliveryPartner', 'fullName phone vehicleType vehicleNumber currentLocation metrics')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    return sendSuccess(res, {
      data: orders.map((o) => presentOrderForRole(o, 'CUSTOMER')),
    });
  } catch (err) {
    return next(err);
  }
}

async function getOrderById(req, res, next) {
  try {
    const order = await QuickOrder.findById(req.params.id)
      .populate('store', 'name slug address location phone deliveryTimeMinutes')
      .populate('deliveryPartner', 'fullName phone vehicleType vehicleNumber currentLocation metrics');

    if (!order) {
      return sendError(res, { status: 404, message: 'Order not found', code: 'ORDER_NOT_FOUND' });
    }

    const isAdmin = ['ADMIN', 'SUPER_ADMIN', 'OPS_ADMIN', 'SUPPORT_ADMIN', 'FINANCE_ADMIN'].includes(req.user.role);
    if (!isAdmin && String(order.customer) !== String(req.user._id)) {
      return sendError(res, { status: 403, message: 'Access denied to this order', code: 'FORBIDDEN' });
    }

    return sendSuccess(res, { data: presentOrderForRole(order, req.user.role) });
  } catch (err) {
    return next(err);
  }
}

async function cancelOrder(req, res, next) {
  try {
    const order = await QuickOrder.findById(req.params.id);
    if (!order) {
      return sendError(res, { status: 404, message: 'Order not found', code: 'ORDER_NOT_FOUND' });
    }
    if (String(order.customer) !== String(req.user._id) && !['ADMIN', 'SUPER_ADMIN', 'SUPPORT_ADMIN'].includes(req.user.role)) {
      return sendError(res, { status: 403, message: 'Access denied', code: 'FORBIDDEN' });
    }

    const updated = await cancelOrderOrItems({
      order,
      user: req.user,
      itemIds: req.body.itemIds || [],
      reason: req.body.reason || 'Cancelled by customer',
    });

    return sendSuccess(res, {
      message: 'Cancellation processed',
      data: presentOrderForRole(updated, req.user.role),
    });
  } catch (err) {
    return next(err);
  }
}

async function reorder(req, res, next) {
  try {
    const [order, existingCart] = await Promise.all([
      QuickOrder.findOne({ _id: req.params.id, customer: req.user._id }).lean(),
      Cart.findOne({ user: req.user._id }),
    ]);
    if (!order) {
      return sendError(res, { status: 404, message: 'Order not found', code: 'ORDER_NOT_FOUND' });
    }

    const cart = existingCart || new Cart({ user: req.user._id, items: [] });
    const productIds = order.items.map((item) => item.product);
    const productDocs = await Product.find({ _id: { $in: productIds } }).populate({ path: 'store', select: 'status isPaused owner', populate: { path: 'owner', select: 'sellerApprovalStatus isActive' } }).lean();
    const productMap = new Map(productDocs.map((p) => [String(p._id), p]));

    let addedCount = 0;
    const skipped = [];

    for (const item of order.items) {
      const product = productMap.get(String(item.product));
      if (!isProductPubliclyVisible(product, product?.store) || product.isAvailable !== true || product.availableStock < 1) {
        skipped.push(item.name);
        continue;
      }
      const qtyToAdd = Math.min(item.quantity, product.availableStock);
      const existing = cart.items.find((ci) => String(ci.product) === String(product._id));
      if (existing) {
        existing.quantity = Math.min(product.availableStock, existing.quantity + qtyToAdd);
      } else {
        cart.items.push({ store: order.store, product: product._id, variantLabel: item.variantLabel, quantity: qtyToAdd });
      }
      addedCount += 1;
    }

    await cart.save();
    return sendSuccess(res, {
      message: `Added ${addedCount} item(s) to cart${skipped.length ? `; skipped out-of-stock: ${skipped.join(', ')}` : ''}`,
      data: { addedCount, skipped },
    });
  } catch (err) {
    return next(err);
  }
}

async function submitRatings(req, res, next) {
  try {
    const { storeRating, storeComment, deliveryRating, deliveryComment, productRatings = [] } = req.body;
    const order = await QuickOrder.findOne({ _id: req.params.id, customer: req.user._id });
    if (!order) {
      return sendError(res, { status: 404, message: 'Order not found', code: 'ORDER_NOT_FOUND' });
    }
    if (order.status !== 'DELIVERED') {
      return sendError(res, { status: 400, message: 'Ratings are available after delivery', code: 'NOT_DELIVERED' });
    }

    if (storeRating) {
      order.storeRating = { rating: Number(storeRating), comment: storeComment || '', ratedAt: new Date() };
      await Review.create({
        customer: req.user._id,
        order: order._id,
        targetType: 'STORE',
        store: order.store,
        rating: Number(storeRating),
        comment: storeComment || '',
      });
      const store = await Store.findById(order.store);
      if (store) {
        const nextCount = store.ratingCount + 1;
        store.ratingAverage = Number((((store.ratingAverage * store.ratingCount) + Number(storeRating)) / nextCount).toFixed(2));
        store.ratingCount = nextCount;
        await store.save();
      }
    }

    if (deliveryRating && order.deliveryPartner) {
      order.deliveryRating = { rating: Number(deliveryRating), comment: deliveryComment || '', ratedAt: new Date() };
      await Review.create({
        customer: req.user._id,
        order: order._id,
        targetType: 'DELIVERY_PARTNER',
        deliveryPartner: order.deliveryPartner,
        rating: Number(deliveryRating),
        comment: deliveryComment || '',
      });
      const partner = await DeliveryPartner.findById(order.deliveryPartner);
      if (partner) {
        const nextCount = partner.metrics.ratingCount + 1;
        partner.metrics.ratingAverage = Number(
          (((partner.metrics.ratingAverage * partner.metrics.ratingCount) + Number(deliveryRating)) / nextCount).toFixed(2)
        );
        partner.metrics.ratingCount = nextCount;
        await partner.save();
      }
    }

    for (const pr of productRatings) {
      await Review.create({
        customer: req.user._id,
        order: order._id,
        targetType: 'PRODUCT',
        product: pr.productId,
        rating: Number(pr.rating),
        comment: pr.comment || '',
      });
    }

    await order.save();
    return sendSuccess(res, { message: 'Thank you for rating your order!', data: presentOrderForRole(order, 'CUSTOMER') });
  } catch (err) {
    return next(err);
  }
}

async function approveSubstitution(req, res, next) {
  try {
    const { itemId, approved } = req.body;
    const order = await QuickOrder.findOne({ _id: req.params.id, customer: req.user._id });
    if (!order) {
      return sendError(res, { status: 404, message: 'Order not found', code: 'ORDER_NOT_FOUND' });
    }
    const item = order.items.id(itemId);
    if (!item) {
      return sendError(res, { status: 404, message: 'Order item not found', code: 'ITEM_NOT_FOUND' });
    }
    item.substitution.customerApproved = Boolean(approved);
    if (approved && item.substitution.substituteProduct) {
      item.itemStatus = 'REPLACED';
    }
    order.timeline.push({
      status: 'SUBSTITUTION_RESPONSE',
      note: `Customer ${approved ? 'approved' : 'declined'} substitution for ${item.name}`,
      actorRole: 'CUSTOMER',
      actorId: req.user._id,
    });
    await order.save();
    return sendSuccess(res, { message: 'Substitution preference updated', data: presentOrderForRole(order, 'CUSTOMER') });
  } catch (err) {
    return next(err);
  }
}

async function downloadInvoiceHtml(req, res, next) {
  try {
    const order = await QuickOrder.findById(req.params.id);
    if (!order) {
      return sendError(res, { status: 404, message: 'Order not found', code: 'ORDER_NOT_FOUND' });
    }
    const isAdmin = ['ADMIN', 'SUPER_ADMIN', 'FINANCE_ADMIN'].includes(req.user.role);
    if (!isAdmin && String(order.customer) !== String(req.user._id)) {
      return sendError(res, { status: 403, message: 'Forbidden', code: 'FORBIDDEN' });
    }

    const store = await Store.findById(order.store).lean();
    const html = renderOrderInvoiceHtml(order, store);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', `inline; filename="invoice-${order.orderNumber}.html"`);
    return res.send(html);
  } catch (err) {
    return next(err);
  }
}

async function getOrderTracking(req, res, next) {
  try {
    const order = await QuickOrder.findById(req.params.id)
      .populate('store', 'name slug address location phone prepTimeMinutes')
      .populate('deliveryPartner', 'fullName phone vehicleType vehicleNumber currentLocation locationUpdatedAt metrics');

    if (!order) {
      return sendError(res, { status: 404, message: 'Order not found', code: 'ORDER_NOT_FOUND' });
    }

    const isAdmin = ['ADMIN', 'SUPER_ADMIN', 'OPS_ADMIN', 'DELIVERY_ADMIN', 'SUPPORT_ADMIN'].includes(req.user.role);
    if (!isAdmin && String(order.customer) !== String(req.user._id)) {
      return sendError(res, { status: 403, message: 'Unauthorized tracking access', code: 'FORBIDDEN' });
    }

    const snapshot = await getOrderTrackingSnapshot(order);
    return sendSuccess(res, {
      data: {
        ...snapshot,
        order: presentOrderForRole(order, req.user.role),
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function resendDeliveryOtp(req, res, next) {
  try {
    const order = await QuickOrder.findOne({ _id: req.params.id, customer: req.user._id });
    if (!order) {
      return sendError(res, { status: 404, message: 'Order not found', code: 'ORDER_NOT_FOUND' });
    }
    if (['DELIVERED', 'CANCELLED', 'REJECTED'].includes(order.status)) {
      return sendError(res, { status: 400, message: `Order is already ${order.status}`, code: 'INVALID_STATUS' });
    }

    if (order.lastOtpResendAt && Date.now() - new Date(order.lastOtpResendAt).getTime() < 30 * 1000) {
      return sendError(res, {
        status: 429,
        message: 'Please wait 30 seconds before requesting another Delivery OTP',
        code: 'OTP_COOLDOWN',
      });
    }

    const freshOtp = generateOtp();
    order.deliveryOtp = freshOtp;
    order.deliveryOtpHash = hashOtp(freshOtp);
    order.deliveryOtpExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    order.deliveryOtpAttempts = 0;
    order.lastOtpResendAt = new Date();
    await order.save();

    sendNotification({
      recipientId: req.user._id,
      eventType: 'DELIVERY_OTP_SENT',
      title: `New Delivery OTP for #${order.orderNumber}`,
      body: `Share OTP ${freshOtp} with your delivery partner at doorstep arrival.`,
      metadata: { orderId: order._id },
    }).catch(() => {});

    return sendSuccess(res, {
      message: 'Fresh Delivery OTP generated',
      data: { deliveryOtp: freshOtp, expiresAt: order.deliveryOtpExpiresAt },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  checkout,
  getMyOrders,
  getOrderById,
  cancelOrder,
  reorder,
  submitRatings,
  approveSubstitution,
  downloadInvoiceHtml,
  getOrderTracking,
  resendDeliveryOtp,
};
