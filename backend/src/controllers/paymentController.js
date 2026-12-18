const crypto = require('crypto');
const env = require('../config/env');
const Payment = require('../models/Payment');
const QuickOrder = require('../models/QuickOrder');
const Settlement = require('../models/Settlement');
const FinancialLedger = require('../models/FinancialLedger');
const Store = require('../models/Store');
const DeliveryPartner = require('../models/DeliveryPartner');
const { sendSuccess, sendError } = require('../views/apiResponseView');
const {
  verifyRazorpaySignature,
  captureOrderPayment,
  handleFailedPayment,
  processOrderRefund,
  createLedgerEntry,
} = require('../services/paymentService');
const { emitDomainEvent, recordAudit } = require('../services/auditService');

async function verifyPayment(req, res, next) {
  try {
    const { gatewayOrderId, gatewayPaymentId, signature } = req.body;
    const payment = await Payment.findOne({ gatewayOrderId });
    if (!payment) {
      return sendError(res, { status: 404, message: 'Payment record not found', code: 'PAYMENT_NOT_FOUND' });
    }
    if (String(payment.customer) !== String(req.user._id) && !['ADMIN', 'SUPER_ADMIN', 'FINANCE_ADMIN'].includes(req.user.role)) {
      return sendError(res, { status: 403, message: 'Forbidden', code: 'FORBIDDEN' });
    }

    const valid = verifyRazorpaySignature({ gatewayOrderId, gatewayPaymentId, signature });
    if (!valid) {
      await handleFailedPayment({ payment, reason: 'Invalid payment signature' });
      return sendError(res, { status: 400, message: 'Payment signature verification failed', code: 'INVALID_SIGNATURE' });
    }

    const captured = await captureOrderPayment({ payment, gatewayPaymentId, signature });
    return sendSuccess(res, { message: 'Payment verified and captured', data: captured });
  } catch (err) {
    return next(err);
  }
}

async function razorpayWebhook(req, res, next) {
  try {
    const signature = req.headers['x-razorpay-signature'] || '';
    const rawPayload = JSON.stringify(req.body || {});
    const expected = crypto.createHmac('sha256', env.razorpayWebhookSecret).update(rawPayload).digest('hex');

    if (signature !== expected && env.nodeEnv === 'production') {
      return sendError(res, { status: 401, message: 'Invalid webhook signature', code: 'INVALID_WEBHOOK_SIG' });
    }

    const event = req.body?.event || '';
    const entity = req.body?.payload?.payment?.entity || {};
    const payment = await Payment.findOne({ gatewayOrderId: entity.order_id });

    if (payment) {
      payment.webhookEvents.push({
        event,
        payloadHash: crypto.createHash('sha256').update(rawPayload).digest('hex'),
      });
      await payment.save();

      if (event === 'payment.captured') {
        await captureOrderPayment({ payment, gatewayPaymentId: entity.id, signature: signature || 'WEBHOOK_VERIFIED' });
      } else if (event === 'payment.failed') {
        await handleFailedPayment({ payment, reason: entity.error_description || 'Payment failed via webhook' });
      }
    }

    return sendSuccess(res, { message: 'Webhook processed' });
  } catch (err) {
    return next(err);
  }
}

async function getFinancialLedger(req, res, next) {
  try {
    const filter = {};
    if (req.query.entryType && req.query.entryType !== 'ALL') filter.entryType = req.query.entryType;
    if (req.query.storeId) filter.store = req.query.storeId;
    const entries = await FinancialLedger.find(filter)
      .populate('order', 'orderNumber')
      .populate('store', 'name')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    return sendSuccess(res, { data: entries });
  } catch (err) {
    return next(err);
  }
}

async function listSettlements(req, res, next) {
  try {
    const filter = {};
    if (req.query.recipientType) filter.recipientType = req.query.recipientType;
    if (req.query.status && req.query.status !== 'ALL') filter.status = req.query.status;
    const settlements = await Settlement.find(filter)
      .populate('store', 'name owner')
      .populate('deliveryPartner', 'fullName vehicleNumber')
      .sort({ createdAt: -1 })
      .limit(80)
      .lean();
    return sendSuccess(res, { data: settlements });
  } catch (err) {
    return next(err);
  }
}

async function generateSettlementBatch(req, res, next) {
  try {
    const { recipientType = 'SELLER', targetId } = req.body;
    const created = [];

    if (recipientType === 'SELLER') {
      const stores = targetId ? await Store.find({ _id: targetId }) : await Store.find({ status: 'ACTIVE' });
      for (const store of stores) {
        const orders = await QuickOrder.find({
          store: store._id,
          status: 'DELIVERED',
          paymentStatus: { $in: ['PAID', 'COD_COLLECTED'] },
        }).lean();

        if (!orders.length) continue;
        const grossAmount = orders.reduce((s, o) => s + (o.priceSnapshot?.itemSubtotal || 0), 0);
        const commissionDeducted = orders.reduce((s, o) => s + (o.priceSnapshot?.commissionAmount || 0), 0);
        const refundsDeducted = orders.reduce((s, o) => s + (o.refundAmount || 0), 0);
        const netPayable = Math.max(0, Number((grossAmount - commissionDeducted - refundsDeducted).toFixed(2)));

        const stl = await Settlement.create({
          settlementNumber: `STL-S-${Date.now().toString().slice(-5)}-${Math.floor(10 + Math.random() * 89)}`,
          recipientType: 'SELLER',
          store: store._id,
          periodStart: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
          periodEnd: new Date(),
          orderIds: orders.map((o) => o._id),
          grossAmount: Number(grossAmount.toFixed(2)),
          commissionDeducted: Number(commissionDeducted.toFixed(2)),
          refundsDeducted: Number(refundsDeducted.toFixed(2)),
          netPayable,
          status: 'PENDING_APPROVAL',
        });
        created.push(stl);
      }
    } else {
      const partners = targetId ? await DeliveryPartner.find({ _id: targetId }) : await DeliveryPartner.find({ status: 'ACTIVE' });
      for (const partner of partners) {
        if (partner.walletBalance <= 0 && partner.codCollectedPending <= 0) continue;
        const netPayable = Math.max(0, Number((partner.walletBalance - partner.codCollectedPending).toFixed(2)));
        const stl = await Settlement.create({
          settlementNumber: `STL-D-${Date.now().toString().slice(-5)}-${Math.floor(10 + Math.random() * 89)}`,
          recipientType: 'DELIVERY_PARTNER',
          deliveryPartner: partner._id,
          periodStart: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
          periodEnd: new Date(),
          grossAmount: partner.walletBalance,
          codDeducted: partner.codCollectedPending,
          netPayable,
          status: 'PENDING_APPROVAL',
        });
        created.push(stl);
      }
    }

    return sendSuccess(res, { status: 201, message: `Generated ${created.length} settlement statement(s)`, data: created });
  } catch (err) {
    return next(err);
  }
}

async function approveAndPaySettlement(req, res, next) {
  try {
    const stl = await Settlement.findById(req.params.id);
    if (!stl) return sendError(res, { status: 404, message: 'Settlement not found', code: 'NOT_FOUND' });

    stl.status = 'PAID';
    stl.approvedBy = req.user._id;
    stl.paidAt = new Date();
    stl.payoutReference = `UTR${Date.now()}`;
    await stl.save();

    await createLedgerEntry({
      store: stl.store,
      deliveryPartner: stl.deliveryPartner,
      entryType: stl.recipientType === 'SELLER' ? 'SELLER_PAYOUT' : 'DELIVERY_PAYOUT',
      direction: 'DEBIT',
      amount: stl.netPayable,
      description: `Payout settled (${stl.settlementNumber})`,
      referenceId: stl.payoutReference,
    });

    if (stl.deliveryPartner) {
      await DeliveryPartner.findByIdAndUpdate(stl.deliveryPartner, {
        $set: { walletBalance: 0, codCollectedPending: 0 },
      });
    }

    await emitDomainEvent({
      eventType: 'SELLER_SETTLEMENT_COMPLETED',
      aggregateType: 'Settlement',
      aggregateId: stl._id,
      payload: { settlementNumber: stl.settlementNumber, netPayable: stl.netPayable },
    });

    await recordAudit({
      actor: req.user._id,
      actorRole: req.user.role,
      action: 'SETTLEMENT_APPROVED_AND_PAID',
      resourceType: 'Settlement',
      resourceId: stl._id,
    });

    return sendSuccess(res, { message: 'Settlement approved & payout recorded', data: stl });
  } catch (err) {
    return next(err);
  }
}

async function adminInitiateRefund(req, res, next) {
  try {
    const { orderId, amount, reason = 'Admin refund', refundToWallet = false } = req.body;
    const order = await QuickOrder.findById(orderId);
    if (!order) return sendError(res, { status: 404, message: 'Order not found', code: 'ORDER_NOT_FOUND' });

    const refundAmount = amount ? Number(amount) : order.priceSnapshot.grandTotal - (order.refundAmount || 0);
    const result = await processOrderRefund({ order, amount: refundAmount, reason, refundToWallet });

    await recordAudit({
      actor: req.user._id,
      actorRole: req.user.role,
      action: 'ADMIN_REFUND_PROCESSED',
      resourceType: 'QuickOrder',
      resourceId: order._id,
      details: { amount: result.amount, reason },
    });

    return sendSuccess(res, { message: 'Refund processed', data: result });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  verifyPayment,
  razorpayWebhook,
  getFinancialLedger,
  listSettlements,
  generateSettlementBatch,
  approveAndPaySettlement,
  adminInitiateRefund,
};
