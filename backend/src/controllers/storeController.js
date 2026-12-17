const Store = require('../models/Store');
const QuickOrder = require('../models/QuickOrder');
const Product = require('../models/Product');
const Settlement = require('../models/Settlement');
const User = require('../models/User');
const { sendSuccess, sendError, presentOrderForRole } = require('../views/apiResponseView');
const { restoreStockAtomic } = require('../services/inventoryService');
const { initiateAutoDispatch } = require('../services/dispatchService');
const { getOrderTrackingSnapshot } = require('../services/trackingService');
const { sendNotification } = require('../services/notificationService');
const { emitDomainEvent, recordAudit } = require('../services/auditService');

let ioInstance = null;
function setStoreSocketIo(io) {
  ioInstance = io;
}

async function registerStore(req, res, next) {
  try {
    const {
      name,
      description,
      storeCategory,
      storeType = 'SELLER_STORE',
      parentStoreId,
      ownerDetails,
      address,
      lat,
      lng,
      serviceRadiusKm = 6,
      prepTimeMinutes = 8,
      minOrderValue = 99,
      documents,
      bankDetails,
      operatingHours,
      supportsMedicines = false,
      drugLicenseNumber = '',
    } = req.body;

    const slugBase = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const slug = `${slugBase}-${Date.now().toString().slice(-4)}`;

    const acct = bankDetails?.accountNumber || '';
    const maskedAcct = acct.length > 4 ? `XXXX${acct.slice(-4)}` : 'XXXX0000';

    const store = await Store.create({
      owner: req.user._id,
      parentStore: parentStoreId || null,
      branchCode: `BR-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
      storeType,
      name,
      slug,
      description,
      storeCategory: storeCategory || 'Multi-Category',
      supportsMedicines: Boolean(supportsMedicines),
      drugLicenseNumber,
      ownerDetails: {
        fullName: ownerDetails?.fullName || req.user.name,
        phone: ownerDetails?.phone || req.user.phone || '9999999999',
        email: ownerDetails?.email || req.user.email,
        mobileVerified: Boolean(ownerDetails?.mobileVerified ?? true),
        emailVerified: Boolean(ownerDetails?.emailVerified ?? true),
      },
      address,
      location: { type: 'Point', coordinates: [Number(lng ?? 77.5946), Number(lat ?? 12.9716)] },
      serviceRadiusKm,
      prepTimeMinutes,
      minOrderValue,
      documents: documents || {},
      bankDetails: {
        accountHolder: bankDetails?.accountHolder || req.user.name,
        accountNumberMasked: maskedAcct,
        accountNumberEncrypted: acct,
        ifscCode: bankDetails?.ifscCode || '',
        upiId: bankDetails?.upiId || '',
      },
      operatingHours: operatingHours?.length ? operatingHours : undefined,
      status: 'PENDING_APPROVAL',
    });

    if (req.user.role === 'CUSTOMER') {
      await User.findByIdAndUpdate(req.user._id, { role: 'SELLER' });
    }

    await recordAudit({
      actor: req.user._id,
      actorRole: req.user.role,
      action: 'SELLER_STORE_REGISTERED',
      resourceType: 'Store',
      resourceId: store._id,
    });

    return sendSuccess(res, {
      status: 201,
      message: 'Store submitted and awaiting Admin approval',
      data: store,
    });
  } catch (err) {
    return next(err);
  }
}

async function getMyStores(req, res, next) {
  try {
    const stores = await Store.find({
      $or: [{ owner: req.user._id }, { 'staff.user': req.user._id }],
    }).sort({ createdAt: 1 });
    return sendSuccess(res, { data: stores });
  } catch (err) {
    return next(err);
  }
}

async function updateStoreSettings(req, res, next) {
  try {
    const store = req.store;
    const editableFields = [
      'name',
      'description',
      'storeCategory',
      'isPaused',
      'pauseReason',
      'operatingHours',
      'prepTimeMinutes',
      'deliveryTimeMinutes',
      'serviceRadiusKm',
      'minOrderValue',
      'maxConcurrentOrders',
    ];
    for (const field of editableFields) {
      if (req.body[field] !== undefined) {
        store[field] = req.body[field];
      }
    }
    await store.save();
    return sendSuccess(res, { message: 'Store configuration updated', data: store });
  } catch (err) {
    return next(err);
  }
}

async function addStoreStaff(req, res, next) {
  try {
    const { email, role = 'PICKER', permissions = [] } = req.body;
    const staffUser = await User.findOne({ email: email.toLowerCase() });
    if (!staffUser) {
      return sendError(res, { status: 404, message: 'User with that email not found', code: 'USER_NOT_FOUND' });
    }
    if (staffUser.role === 'CUSTOMER') {
      staffUser.role = 'SELLER_STAFF';
      await staffUser.save();
    }
    const existing = req.store.staff.find((s) => String(s.user) === String(staffUser._id));
    if (existing) {
      existing.role = role;
      existing.permissions = permissions;
      existing.isActive = true;
    } else {
      req.store.staff.push({ user: staffUser._id, role, permissions, isActive: true });
    }
    await req.store.save();
    return sendSuccess(res, { message: 'Staff member assigned', data: req.store.staff });
  } catch (err) {
    return next(err);
  }
}

async function getSellerDashboard(req, res, next) {
  try {
    const store = req.store;
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const [orders, lowStockCount, outOfStockCount, settlements] = await Promise.all([
      QuickOrder.find({ store: store._id }).sort({ createdAt: -1 }).limit(100).lean(),
      Product.countDocuments({ store: store._id, $expr: { $and: [{ $gt: ['$availableStock', 0] }, { $lte: ['$availableStock', '$minStockAlert'] }] } }),
      Product.countDocuments({ store: store._id, availableStock: 0 }),
      Settlement.find({ store: store._id }).sort({ createdAt: -1 }).limit(10).lean(),
    ]);

    const todaysOrders = orders.filter((o) => new Date(o.createdAt) >= startOfDay);
    const pendingStatuses = ['PLACED', 'ACCEPTED', 'PREPARING', 'PACKED', 'READY_FOR_PICKUP'];
    const pendingOrders = orders.filter((o) => pendingStatuses.includes(o.status));
    const completedOrders = orders.filter((o) => o.status === 'DELIVERED');
    const revenue = orders
      .filter((o) => !['CANCELLED', 'REJECTED', 'REFUNDED'].includes(o.status))
      .reduce((acc, o) => acc + (o.priceSnapshot?.sellerPayable || 0), 0);

    return sendSuccess(res, {
      data: {
        store,
        kpis: {
          totalOrders: orders.length,
          todaysOrders: todaysOrders.length,
          revenue: Number(revenue.toFixed(2)),
          pendingOrders: pendingOrders.length,
          completedOrders: completedOrders.length,
          lowStockProducts: lowStockCount,
          outOfStockProducts: outOfStockCount,
          storeStatus: store.status,
          isPaused: store.isPaused,
        },
        recentOrders: orders.slice(0, 15).map((o) => presentOrderForRole(o, 'SELLER')),
        settlements,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function getSellerOrders(req, res, next) {
  try {
    const storeIds = req.sellerStoreIds?.length ? req.sellerStoreIds : [req.store._id];
    const filter = req.query.storeId ? { store: req.store._id } : { store: { $in: storeIds } };
    if (req.query.status && req.query.status !== 'ALL') {
      filter.status = req.query.status;
    }
    const orders = await QuickOrder.find(filter)
      .populate('deliveryPartner', 'fullName vehicleType vehicleNumber metrics')
      .sort({ createdAt: -1 })
      .limit(100);

    return sendSuccess(res, {
      data: orders.map((o) => presentOrderForRole(o, 'SELLER')),
    });
  } catch (err) {
    return next(err);
  }
}

async function updateSellerOrderStatus(req, res, next) {
  try {
    const { status, rejectionReason = '', fulfilmentStage } = req.body;
    const storeIds = req.sellerStoreIds?.length ? req.sellerStoreIds : [req.store._id];
    const order = await QuickOrder.findOne({ _id: req.params.id, store: { $in: storeIds } });
    if (!order) {
      return sendError(res, { status: 404, message: 'Order not found for your store', code: 'ORDER_NOT_FOUND' });
    }

    const validTransitions = {
      PLACED: ['ACCEPTED', 'REJECTED'],
      ACCEPTED: ['PREPARING', 'PACKED', 'READY_FOR_PICKUP', 'CANCELLED'],
      PREPARING: ['PACKED', 'READY_FOR_PICKUP'],
      PACKED: ['READY_FOR_PICKUP'],
      READY_FOR_PICKUP: ['PICKED_UP'],
    };

    if (status && validTransitions[order.status] && !validTransitions[order.status].includes(status)) {
      return sendError(res, {
        status: 400,
        message: `Invalid status transition from ${order.status} to ${status}`,
        code: 'INVALID_STATUS_TRANSITION',
      });
    }

    if (status === 'REJECTED') {
      if (!rejectionReason) {
        return sendError(res, { status: 400, message: 'Rejection reason is required', code: 'REASON_REQUIRED' });
      }
      order.status = 'REJECTED';
      order.rejectionReason = rejectionReason;
      const fromReserved = order.paymentStatus === 'PENDING' && order.paymentMethod !== 'COD';
      for (const item of order.items) {
        await restoreStockAtomic({
          storeId: order.store,
          productId: item.product,
          quantity: item.quantity,
          fromReserved,
          reason: `Seller rejected: ${rejectionReason}`,
          orderId: order._id,
          userId: req.user._id,
        });
      }
    } else if (status) {
      order.status = status;
      if (status === 'ACCEPTED') order.fulfilmentStage = 'PICKING';
      if (status === 'PREPARING') order.fulfilmentStage = 'PRODUCT_VERIFICATION';
      if (status === 'PACKED') order.fulfilmentStage = 'PACKING';
      if (status === 'READY_FOR_PICKUP') order.fulfilmentStage = 'STAGING';
    }

    if (fulfilmentStage) {
      order.fulfilmentStage = fulfilmentStage;
    }

    order.timeline.push({
      status: status || fulfilmentStage || order.status,
      note: rejectionReason || `Updated by store (${req.store.name})`,
      actorRole: req.user.role,
      actorId: req.user._id,
    });
    await order.save();

    await emitDomainEvent({
      eventType: `SELLER_${order.status}`,
      aggregateType: 'QuickOrder',
      aggregateId: order._id,
      payload: { storeId: req.store._id, status: order.status },
    });

    // Trigger automatic dispatch when seller marks READY_FOR_PICKUP
    let dispatchResult = null;
    if (order.status === 'READY_FOR_PICKUP' && !order.deliveryPartner) {
      dispatchResult = await initiateAutoDispatch(order._id);
    }

    if (ioInstance) {
      ioInstance.to(`order:${order._id}`).emit('order:status_updated', {
        orderId: order._id,
        status: order.status,
        fulfilmentStage: order.fulfilmentStage,
        dispatchStatus: order.dispatchStatus,
      });
    }

    sendNotification({
      recipientId: order.customer,
      eventType: `ORDER_${order.status}`,
      title: `Order #${order.orderNumber}: ${order.status.replace(/_/g, ' ')}`,
      body:
        order.status === 'READY_FOR_PICKUP'
          ? 'Your order is packed and we are assigning a nearby delivery partner.'
          : `Store ${req.store.name} updated your order status to ${order.status.replace(/_/g, ' ')}.`,
      metadata: { orderId: order._id },
    }).catch(() => {});

    return sendSuccess(res, {
      message: `Order updated to ${order.status}`,
      data: {
        order: presentOrderForRole(order, 'SELLER'),
        dispatch: dispatchResult,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function proposeSubstitution(req, res, next) {
  try {
    const { itemId, substituteProductId } = req.body;
    const storeIds = req.sellerStoreIds?.length ? req.sellerStoreIds : [req.store._id];
    const order = await QuickOrder.findOne({ _id: req.params.id, store: { $in: storeIds } });
    if (!order) return sendError(res, { status: 404, message: 'Order not found', code: 'ORDER_NOT_FOUND' });

    const subProd = await Product.findOne({ _id: substituteProductId, store: req.store._id });
    if (!subProd) return sendError(res, { status: 404, message: 'Substitute product not found', code: 'PRODUCT_NOT_FOUND' });

    const item = order.items.id(itemId);
    if (!item) return sendError(res, { status: 404, message: 'Order item not found', code: 'ITEM_NOT_FOUND' });

    item.substitution = {
      requested: true,
      substituteProduct: subProd._id,
      substituteName: subProd.name,
      customerApproved: null,
    };
    order.timeline.push({
      status: 'SUBSTITUTION_PROPOSED',
      note: `Proposed ${subProd.name} instead of ${item.name}`,
      actorRole: 'SELLER',
      actorId: req.user._id,
    });
    await order.save();

    sendNotification({
      recipientId: order.customer,
      eventType: 'SUBSTITUTION_APPROVAL_NEEDED',
      title: `Substitution request for #${order.orderNumber}`,
      body: `${item.name} is low/out of stock. Approve replacement with ${subProd.name}?`,
      metadata: { orderId: order._id, itemId },
    }).catch(() => {});

    return sendSuccess(res, { message: 'Substitution proposed to customer', data: presentOrderForRole(order, 'SELLER') });
  } catch (err) {
    return next(err);
  }
}

async function getSellerReports(req, res, next) {
  try {
    const storeId = req.store._id;
    const orders = await QuickOrder.find({ store: storeId }).sort({ createdAt: -1 }).lean();

    const productSalesMap = new Map();
    const categorySalesMap = new Map();
    let grossSales = 0;
    let totalCommission = 0;
    let totalRefunds = 0;

    for (const o of orders) {
      if (!['CANCELLED', 'REJECTED'].includes(o.status)) {
        grossSales += o.priceSnapshot?.itemSubtotal || 0;
        totalCommission += o.priceSnapshot?.commissionAmount || 0;
      }
      totalRefunds += o.refundAmount || 0;

      for (const item of o.items || []) {
        const prev = productSalesMap.get(item.sku) || { name: item.name, sku: item.sku, qty: 0, revenue: 0 };
        prev.qty += item.quantity;
        prev.revenue += item.lineTotal;
        productSalesMap.set(item.sku, prev);
      }
    }

    const products = await Product.find({ store: storeId }).lean();
    for (const p of products) {
      const cat = categorySalesMap.get(p.category) || { category: p.category, skuCount: 0, soldUnits: 0 };
      cat.skuCount += 1;
      cat.soldUnits += p.totalSold || 0;
      categorySalesMap.set(p.category, cat);
    }

    if (req.query.format === 'csv') {
      const lines = ['OrderNumber,Status,PaymentMethod,ItemSubtotal,Commission,SellerPayable,CreatedAt'];
      for (const o of orders) {
        lines.push(
          `${o.orderNumber},${o.status},${o.paymentMethod},${o.priceSnapshot?.itemSubtotal || 0},${o.priceSnapshot?.commissionAmount || 0},${o.priceSnapshot?.sellerPayable || 0},${new Date(o.createdAt).toISOString()}`
        );
      }
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="seller-report-${req.store.slug}.csv"`);
      return res.send(lines.join('\n'));
    }

    return sendSuccess(res, {
      data: {
        summary: {
          grossSales: Number(grossSales.toFixed(2)),
          totalCommission: Number(totalCommission.toFixed(2)),
          netPayable: Number((grossSales - totalCommission - totalRefunds).toFixed(2)),
          totalRefunds: Number(totalRefunds.toFixed(2)),
          cancelledCount: orders.filter((o) => o.status === 'CANCELLED').length,
        },
        productWiseSales: Array.from(productSalesMap.values()).sort((a, b) => b.revenue - a.revenue),
        categoryWiseSales: Array.from(categorySalesMap.values()),
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function getSellerLiveDeliveries(req, res, next) {
  try {
    const storeIds = req.sellerStoreIds?.length ? req.sellerStoreIds : [req.store._id];
    const activeOrders = await QuickOrder.find({
      store: { $in: storeIds },
      status: { $in: ['PLACED', 'ACCEPTED', 'PREPARING', 'PACKED', 'READY_FOR_PICKUP', 'PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED'] },
    })
      .populate('store', 'name address location prepTimeMinutes phone')
      .populate('deliveryPartner', 'fullName phone vehicleType vehicleNumber currentLocation locationUpdatedAt metrics')
      .sort({ updatedAt: -1 })
      .limit(35);

    const enriched = await Promise.all(
      activeOrders.map(async (ord) => {
        const snap = await getOrderTrackingSnapshot(ord);
        return {
          ...snap,
          order: presentOrderForRole(ord, 'SELLER'),
        };
      })
    );

    const stats = {
      activeDeliveries: enriched.filter((d) => !['DELIVERED', 'CANCELLED', 'REJECTED'].includes(d.status)).length,
      ridersSearching: enriched.filter((d) => d.trackingPhase === 'RIDER_SEARCH_PENDING').length,
      ridersAssigned: enriched.filter((d) => Boolean(d.order.deliveryPartner) && d.status !== 'DELIVERED').length,
      headingToPickup: enriched.filter((d) => d.trackingPhase === 'RIDER_HEADING_TO_SELLER').length,
      arrivedAtPickup: enriched.filter((d) => d.trackingPhase === 'RIDER_ARRIVED_AT_SELLER').length,
      inTransit: enriched.filter((d) => ['ON_THE_WAY', 'NEAR_CUSTOMER', 'ARRIVED_AT_CUSTOMER'].includes(d.trackingPhase)).length,
      completed: enriched.filter((d) => d.status === 'DELIVERED').length,
      delayed: enriched.filter((d) => d.isDelayed).length,
    };

    return sendSuccess(res, { data: { stats, deliveries: enriched } });
  } catch (err) {
    return next(err);
  }
}

async function getSellerOrderTracking(req, res, next) {
  try {
    const storeIds = req.sellerStoreIds?.length ? req.sellerStoreIds : [req.store._id];
    const order = await QuickOrder.findOne({ _id: req.params.id, store: { $in: storeIds } })
      .populate('store', 'name address location prepTimeMinutes phone')
      .populate('deliveryPartner', 'fullName phone vehicleType vehicleNumber currentLocation locationUpdatedAt metrics');

    if (!order) {
      return sendError(res, { status: 404, message: 'Order not found for your store', code: 'ORDER_NOT_FOUND' });
    }

    const snap = await getOrderTrackingSnapshot(order);
    return sendSuccess(res, {
      data: {
        ...snap,
        order: presentOrderForRole(order, 'SELLER'),
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function retrySellerDispatch(req, res, next) {
  try {
    const storeIds = req.sellerStoreIds?.length ? req.sellerStoreIds : [req.store._id];
    const order = await QuickOrder.findOne({ _id: req.params.id, store: { $in: storeIds } });
    if (!order) return sendError(res, { status: 404, message: 'Order not found', code: 'ORDER_NOT_FOUND' });
    if (order.deliveryPartner) return sendError(res, { status: 409, message: 'Rider already assigned', code: 'ALREADY_ASSIGNED' });
    const assignment = await initiateAutoDispatch(order._id);
    return sendSuccess(res, { message: 'Rider search retried within strict 10 KM radius', data: assignment });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  setStoreSocketIo,
  registerStore,
  getMyStores,
  updateStoreSettings,
  addStoreStaff,
  getSellerDashboard,
  getSellerOrders,
  updateSellerOrderStatus,
  proposeSubstitution,
  getSellerReports,
  getSellerLiveDeliveries,
  getSellerOrderTracking,
  retrySellerDispatch,
};
