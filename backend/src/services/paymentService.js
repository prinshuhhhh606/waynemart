const crypto = require('crypto');
const Razorpay = require('razorpay');
const env = require('../config/env');
const Payment = require('../models/Payment');
const QuickOrder = require('../models/QuickOrder');
const FinancialLedger = require('../models/FinancialLedger');
const User = require('../models/User');
const { confirmReservedDeduction, restoreStockAtomic } = require('./inventoryService');
const { sendNotification } = require('./notificationService');
const { emitDomainEvent } = require('./auditService');

let razorpayInstance = null;

function getRazorpayClient() {
  if (env.razorpayKeyId && env.razorpayKeySecret) {
    if (!razorpayInstance) {
      razorpayInstance = new Razorpay({
        key_id: env.razorpayKeyId,
        key_secret: env.razorpayKeySecret,
      });
    }
    return razorpayInstance;
  }
  return null;
}

async function createLedgerEntry(payload, session = null) {
  const entryId = `LDG-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const doc = { ...payload, entryId, immutable: true };
  if (session) {
    await FinancialLedger.create([doc], { session });
  } else {
    await FinancialLedger.create(doc);
  }
}

async function createGatewayOrder({ checkoutGroupId, orderIds, customerId, amount, paymentMethod, idempotencyKey }) {
  const existing = await Payment.findOne({ idempotencyKey });
  if (existing) return existing;

  let gatewayOrderId = `order_swy_${crypto.randomBytes(6).toString('hex')}`;
  const gateway = paymentMethod === 'COD' ? 'COD' : paymentMethod === 'WALLET' ? 'WALLET' : 'RAZORPAY';

  if (gateway === 'RAZORPAY' && amount > 0) {
    const rzp = getRazorpayClient();
    if (rzp) {
      const rzpOrder = await rzp.orders.create({
        amount: Math.round(amount * 100),
        currency: 'INR',
        receipt: checkoutGroupId,
      });
      gatewayOrderId = rzpOrder.id;
    }
  }

  const payment = await Payment.create({
    checkoutGroupId,
    orderIds,
    customer: customerId,
    idempotencyKey,
    gateway,
    method: paymentMethod,
    amount,
    gatewayOrderId,
    status: gateway === 'COD' ? 'COD_PENDING' : amount === 0 ? 'CAPTURED' : 'CREATED',
    signatureVerified: gateway === 'COD' || amount === 0,
  });

  return payment;
}

function verifyRazorpaySignature({ gatewayOrderId, gatewayPaymentId, signature }) {
  if (!env.razorpayKeySecret) {
    // Dev sandbox signature verification using deterministic HMAC with webhook secret
    const expectedDev = crypto
      .createHmac('sha256', env.razorpayWebhookSecret)
      .update(`${gatewayOrderId}|${gatewayPaymentId}`)
      .digest('hex');
    return signature === expectedDev || signature === 'DEV_VERIFIED_SIGNATURE';
  }
  const expected = crypto
    .createHmac('sha256', env.razorpayKeySecret)
    .update(`${gatewayOrderId}|${gatewayPaymentId}`)
    .digest('hex');
  return expected === signature;
}

async function captureOrderPayment({ payment, gatewayPaymentId, signature, session = null }) {
  if (payment.status === 'CAPTURED') {
    return payment;
  }

  payment.gatewayPaymentId = gatewayPaymentId || `pay_swy_${crypto.randomBytes(6).toString('hex')}`;
  payment.gatewaySignature = signature || '';
  payment.signatureVerified = true;
  payment.status = 'CAPTURED';
  await payment.save({ session });

  const orders = await QuickOrder.find({ _id: { $in: payment.orderIds } }).session(session);
  for (const order of orders) {
    order.paymentStatus = 'PAID';
    order.timeline.push({
      status: 'PAYMENT_CONFIRMED',
      note: `Payment captured (${payment.gatewayPaymentId})`,
      actorRole: 'SYSTEM',
    });
    await order.save({ session });

    for (const item of order.items) {
      await confirmReservedDeduction({
        storeId: order.store,
        productId: item.product,
        quantity: item.quantity,
        orderId: order._id,
        userId: order.customer,
        session,
      });
    }

    const snap = order.priceSnapshot;
    await createLedgerEntry(
      {
        order: order._id,
        store: order.store,
        customer: order.customer,
        entryType: 'CUSTOMER_PAYMENT',
        direction: 'CREDIT',
        amount: snap.grandTotal,
        description: `Payment captured for ${order.orderNumber}`,
        referenceId: payment.gatewayPaymentId,
      },
      session
    );
    await createLedgerEntry(
      {
        order: order._id,
        store: order.store,
        entryType: 'PLATFORM_COMMISSION',
        direction: 'CREDIT',
        amount: snap.commissionAmount,
        description: `Commission for ${order.orderNumber}`,
      },
      session
    );
    await createLedgerEntry(
      {
        order: order._id,
        store: order.store,
        entryType: 'SELLER_PAYABLE',
        direction: 'CREDIT',
        amount: snap.sellerPayable,
        description: `Net seller payable for ${order.orderNumber}`,
      },
      session
    );

    await emitDomainEvent({
      eventType: 'PAYMENT_CONFIRMED',
      aggregateType: 'QuickOrder',
      aggregateId: order._id,
      payload: { orderNumber: order.orderNumber, amount: snap.grandTotal },
      session,
    });

    sendNotification({
      recipientId: order.customer,
      eventType: 'PAYMENT_SUCCESSFUL',
      title: `Payment confirmed for #${order.orderNumber}`,
      body: `₹${snap.grandTotal} paid successfully. Your order is being sent to the store.`,
      metadata: { orderId: order._id },
    }).catch(() => {});
  }

  return payment;
}

async function handleFailedPayment({ payment, reason = 'Payment failed or timed out' }) {
  if (!payment || payment.status === 'CAPTURED' || payment.status === 'FAILED') return payment;
  payment.status = 'FAILED';
  await payment.save();

  const orders = await QuickOrder.find({ _id: { $in: payment.orderIds } });
  for (const order of orders) {
    if (order.status === 'PLACED' && order.paymentStatus === 'PENDING') {
      order.paymentStatus = 'FAILED';
      order.status = 'CANCELLED';
      order.cancellationReason = reason;
      order.timeline.push({ status: 'CANCELLED', note: reason, actorRole: 'SYSTEM' });
      await order.save();

      for (const item of order.items) {
        await restoreStockAtomic({
          storeId: order.store,
          productId: item.product,
          quantity: item.quantity,
          fromReserved: true,
          reason,
          orderId: order._id,
        });
      }
    }
  }
  return payment;
}

async function processOrderRefund({ order, amount, reason = 'Customer refund', refundToWallet = false }) {
  const refundAmt = Math.min(Number(amount), order.priceSnapshot.grandTotal - (order.refundAmount || 0));
  if (refundAmt <= 0) {
    const err = new Error('No refundable balance remaining on this order');
    err.status = 400;
    throw err;
  }

  const refundId = `RFND-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  order.refundAmount = Number(((order.refundAmount || 0) + refundAmt).toFixed(2));
  const isFull = order.refundAmount >= order.priceSnapshot.grandTotal;

  if (order.paymentStatus === 'PAID' || order.paymentStatus === 'PARTIALLY_REFUNDED') {
    order.paymentStatus = isFull ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
  }
  if (isFull && order.status === 'CANCELLED') {
    order.status = 'REFUNDED';
  }
  order.timeline.push({
    status: isFull ? 'REFUNDED' : 'PARTIAL_REFUND',
    note: `Refund of ₹${refundAmt} processed (${refundId}): ${reason}`,
    actorRole: 'SYSTEM',
  });
  await order.save();

  if (order.paymentRef) {
    await Payment.findByIdAndUpdate(order.paymentRef, {
      $push: { refunds: { refundId, orderId: order._id, amount: refundAmt, reason, status: 'PROCESSED' } },
      $set: { status: isFull ? 'REFUNDED' : 'PARTIALLY_REFUNDED' },
    });
  }

  if (refundToWallet || order.paymentMethod === 'WALLET') {
    await User.findByIdAndUpdate(order.customer, { $inc: { walletBalance: refundAmt } });
  }

  await createLedgerEntry({
    order: order._id,
    store: order.store,
    customer: order.customer,
    entryType: 'REFUND',
    direction: 'DEBIT',
    amount: refundAmt,
    description: `${reason} (${refundId})`,
    referenceId: refundId,
  });

  await emitDomainEvent({
    eventType: 'REFUND_COMPLETED',
    aggregateType: 'QuickOrder',
    aggregateId: order._id,
    payload: { refundId, amount: refundAmt, reason },
  });

  sendNotification({
    recipientId: order.customer,
    eventType: 'REFUND_COMPLETED',
    title: `Refund processed for #${order.orderNumber}`,
    body: `₹${refundAmt} has been refunded (${refundId}).`,
    metadata: { orderId: order._id, refundId },
  }).catch(() => {});

  return { refundId, amount: refundAmt, order };
}

module.exports = {
  createLedgerEntry,
  createGatewayOrder,
  verifyRazorpaySignature,
  captureOrderPayment,
  handleFailedPayment,
  processOrderRefund,
};
