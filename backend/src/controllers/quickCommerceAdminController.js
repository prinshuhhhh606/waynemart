const Store = require('../models/Store');
const DeliveryPartner = require('../models/DeliveryPartner');
const QuickOrder = require('../models/QuickOrder');
const GlobalProduct = require('../models/GlobalProduct');
const Product = require('../models/Product');
const CityZone = require('../models/CityZone');
const Coupon = require('../models/Coupon');
const PlatformConfig = require('../models/PlatformConfig');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { sendSuccess, sendError, presentUser, presentOrderForRole } = require('../views/apiResponseView');
const { getAdminOverviewMetrics, getDemandAndInventoryForecast } = require('../services/analyticsService');
const { sendNotification } = require('../services/notificationService');
const { recordAudit } = require('../services/auditService');
const { getQueueStats } = require('../services/queueService');

async function getOverview(req, res, next) {
  try {
    const [overview, forecast] = await Promise.all([getAdminOverviewMetrics(), getDemandAndInventoryForecast()]);
    const queue = getQueueStats();
    return sendSuccess(res, { data: { ...overview, forecast, queue } });
  } catch (err) {
    return next(err);
  }
}

async function listSellers(req, res, next) {
  try {
    const filter = {};
    if (req.query.status && req.query.status !== 'ALL') filter.status = req.query.status;
    const stores = await Store.find(filter).populate('owner', 'name email phone').sort({ createdAt: -1 });
    return sendSuccess(res, { data: stores });
  } catch (err) {
    return next(err);
  }
}

async function updateSellerStatus(req, res, next) {
  try {
    const { status, rejectionReason = '' } = req.body;
    const store = await Store.findByIdAndUpdate(
      req.params.storeId,
      { $set: { status, rejectionReason } },
      { new: true }
    );
    if (!store) return sendError(res, { status: 404, message: 'Store not found', code: 'STORE_NOT_FOUND' });

    await recordAudit({
      actor: req.user._id,
      actorRole: req.user.role,
      action: `SELLER_STATUS_${status}`,
      resourceType: 'Store',
      resourceId: store._id,
      details: { rejectionReason },
    });

    sendNotification({
      recipientId: store.owner,
      eventType: 'SELLER_APPROVAL_UPDATE',
      title: `Store ${store.name}: ${status}`,
      body: status === 'ACTIVE' ? 'Your store is approved and live on WayneMart Quick Commerce!' : `Status updated to ${status}. ${rejectionReason}`,
    }).catch(() => {});

    return sendSuccess(res, { message: `Store status updated to ${status}`, data: store });
  } catch (err) {
    return next(err);
  }
}

async function getStoreInventoryForAdmin(req, res, next) {
  try {
    const products = await Product.find({ store: req.params.storeId }).sort({ availableStock: 1 });
    return sendSuccess(res, { data: products });
  } catch (err) {
    return next(err);
  }
}

async function listDeliveryPartners(req, res, next) {
  try {
    const filter = {};
    if (req.query.status && req.query.status !== 'ALL') filter.status = req.query.status;
    const partners = await DeliveryPartner.find(filter).populate('user', 'name email phone').sort({ createdAt: -1 });
    return sendSuccess(res, { data: partners });
  } catch (err) {
    return next(err);
  }
}

async function updateDeliveryPartnerStatus(req, res, next) {
  try {
    const { status, verified } = req.body;
    const update = { status };
    if (verified !== undefined) update['documents.verified'] = Boolean(verified);
    if (status !== 'ACTIVE') update.isOnline = false;

    const partner = await DeliveryPartner.findByIdAndUpdate(req.params.partnerId, { $set: update }, { new: true });
    if (!partner) return sendError(res, { status: 404, message: 'Delivery partner not found', code: 'PARTNER_NOT_FOUND' });

    await recordAudit({
      actor: req.user._id,
      actorRole: req.user.role,
      action: `DELIVERY_PARTNER_STATUS_${status}`,
      resourceType: 'DeliveryPartner',
      resourceId: partner._id,
    });

    sendNotification({
      recipientId: partner.user,
      eventType: 'DELIVERY_APPROVAL_UPDATE',
      title: `Rider profile ${status}`,
      body: status === 'ACTIVE' ? 'Your KYC & vehicle documents are verified! You can now go online.' : `Account status: ${status}`,
    }).catch(() => {});

    return sendSuccess(res, { message: `Partner status set to ${status}`, data: partner });
  } catch (err) {
    return next(err);
  }
}

async function listAllOrders(req, res, next) {
  try {
    const filter = {};
    if (req.query.status && req.query.status !== 'ALL') filter.status = req.query.status;
    if (req.query.storeId) filter.store = req.query.storeId;
    if (req.query.search) filter.orderNumber = { $regex: req.query.search.trim(), $options: 'i' };

    const orders = await QuickOrder.find(filter)
      .populate('customer', 'name email phone')
      .populate('store', 'name address')
      .populate('deliveryPartner', 'fullName phone vehicleNumber currentLocation')
      .sort({ createdAt: -1 })
      .limit(100);

    return sendSuccess(res, { data: orders.map((o) => presentOrderForRole(o, req.user.role)) });
  } catch (err) {
    return next(err);
  }
}

async function manageZones(req, res, next) {
  try {
    if (req.method === 'GET') {
      const zones = await CityZone.find({}).sort({ city: 1 });
      return sendSuccess(res, { data: zones });
    }
    const zone = await CityZone.findOneAndUpdate(
      { zoneCode: req.body.zoneCode?.toUpperCase() },
      { $set: req.body },
      { new: true, upsert: true, runValidators: true }
    );
    return sendSuccess(res, { status: 201, message: 'City zone saved', data: zone });
  } catch (err) {
    return next(err);
  }
}

async function manageGlobalCatalogue(req, res, next) {
  try {
    if (req.method === 'GET') {
      const items = await GlobalProduct.find({}).sort({ createdAt: -1 }).limit(100);
      return sendSuccess(res, { data: items });
    }
    const slug = `${req.body.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString().slice(-3)}`;
    const item = await GlobalProduct.create({ ...req.body, slug });
    return sendSuccess(res, { status: 201, message: 'Global catalogue product added', data: item });
  } catch (err) {
    return next(err);
  }
}

async function manageCoupons(req, res, next) {
  try {
    if (req.method === 'GET') {
      const coupons = await Coupon.find({}).sort({ createdAt: -1 });
      return sendSuccess(res, { data: coupons });
    }
    const coupon = await Coupon.findOneAndUpdate(
      { code: req.body.code.toUpperCase() },
      { $set: req.body },
      { new: true, upsert: true, runValidators: true }
    );
    return sendSuccess(res, { status: 201, message: 'Coupon saved', data: coupon });
  } catch (err) {
    return next(err);
  }
}

async function getOrUpdatePlatformConfig(req, res, next) {
  try {
    if (req.method === 'GET') {
      const config = await PlatformConfig.findOneAndUpdate(
        { key: 'GLOBAL' },
        { $setOnInsert: { key: 'GLOBAL' } },
        { new: true, upsert: true }
      );
      return sendSuccess(res, { data: config });
    }
    const config = await PlatformConfig.findOneAndUpdate(
      { key: 'GLOBAL' },
      { $set: req.body },
      { new: true, upsert: true }
    );
    await recordAudit({
      actor: req.user._id,
      actorRole: req.user.role,
      action: 'PLATFORM_CONFIG_UPDATED',
      resourceType: 'PlatformConfig',
      resourceId: 'GLOBAL',
      details: req.body,
    });
    return sendSuccess(res, { message: 'Platform configuration updated', data: config });
  } catch (err) {
    return next(err);
  }
}

async function manageAdminStaff(req, res, next) {
  try {
    const adminRoles = [
      'ADMIN',
      'SUPER_ADMIN',
      'OPS_ADMIN',
      'SELLER_ADMIN',
      'DELIVERY_ADMIN',
      'FINANCE_ADMIN',
      'SUPPORT_ADMIN',
      'CATALOGUE_MANAGER',
    ];
    if (req.method === 'GET') {
      const staff = await User.find({ role: { $in: adminRoles } }).sort({ createdAt: -1 });
      return sendSuccess(res, { data: staff.map(presentUser) });
    }
    const { name, email, phone, password, role, customPermissions = [] } = req.body;
    if (!adminRoles.includes(role)) {
      return sendError(res, { status: 400, message: 'Invalid admin role', code: 'INVALID_ROLE' });
    }
    const user = await User.create({ name, email, phone, password: password || 'Admin@123', role, customPermissions });
    return sendSuccess(res, { status: 201, message: 'Admin staff member created', data: presentUser(user) });
  } catch (err) {
    return next(err);
  }
}

async function getAuditAndFraudAlerts(_req, res, next) {
  try {
    const [logs, suspiciousUsers, delayedOrders] = await Promise.all([
      AuditLog.find({}).populate('actor', 'name role email').sort({ createdAt: -1 }).limit(60),
      User.find({ fraudRiskScore: { $gte: 50 } }).select('name email role fraudRiskScore').limit(20),
      QuickOrder.find({
        status: { $in: ['PLACED', 'ACCEPTED', 'PREPARING', 'PACKED', 'READY_FOR_PICKUP'] },
        estimatedDeliveryAt: { $lt: new Date() },
      })
        .populate('store', 'name')
        .limit(20),
    ]);
    return sendSuccess(res, { data: { auditLogs: logs, suspiciousUsers, slaViolations: delayedOrders } });
  } catch (err) {
    return next(err);
  }
}

async function listUsers(req, res, next) {
  try {
    const filter = {};
    if (req.query.role && req.query.role !== 'ALL') filter.role = req.query.role;
    if (req.query.search) {
      filter.$or = [
        { name: { $regex: req.query.search, $options: 'i' } },
        { email: { $regex: req.query.search, $options: 'i' } },
      ];
    }
    const users = await User.find(filter).sort({ createdAt: -1 }).limit(100);
    return sendSuccess(res, { data: users.map(presentUser) });
  } catch (err) {
    return next(err);
  }
}

async function updateUserStatus(req, res, next) {
  try {
    const { isActive } = req.body;
    const user = await User.findByIdAndUpdate(req.params.userId, { $set: { isActive: Boolean(isActive) } }, { new: true });
    if (!user) return sendError(res, { status: 404, message: 'User not found', code: 'USER_NOT_FOUND' });
    await recordAudit({
      actor: req.user._id,
      actorRole: req.user.role,
      action: isActive ? 'USER_ACTIVATED' : 'USER_SUSPENDED',
      resourceType: 'User',
      resourceId: user._id,
    });
    return sendSuccess(res, { message: `User ${isActive ? 'activated' : 'suspended'}`, data: presentUser(user) });
  } catch (err) {
    return next(err);
  }
}

async function listAllProductsForModeration(req, res, next) {
  try {
    const filter = {};
    if (req.query.approvalStatus && req.query.approvalStatus !== 'ALL') {
      filter.approvalStatus = req.query.approvalStatus;
    }
    if (req.query.category && req.query.category !== 'ALL') {
      filter.category = req.query.category;
    }
    const products = await Product.find(filter).populate('store', 'name address status').sort({ createdAt: -1 }).limit(120);
    return sendSuccess(res, { data: products });
  } catch (err) {
    return next(err);
  }
}

async function moderateProduct(req, res, next) {
  try {
    const { approvalStatus, moderationReason = '' } = req.body;
    if (approvalStatus === 'REJECTED' && !moderationReason.trim()) {
      return sendError(res, { status: 400, message: 'Rejection reason is mandatory', code: 'REASON_REQUIRED' });
    }
    const product = await Product.findByIdAndUpdate(
      req.params.productId,
      {
        $set: {
          approvalStatus,
          moderationReason,
          isAvailable: approvalStatus === 'APPROVED',
        },
      },
      { new: true }
    ).populate('store', 'owner name');

    if (!product) return sendError(res, { status: 404, message: 'Product not found', code: 'PRODUCT_NOT_FOUND' });

    await recordAudit({
      actor: req.user._id,
      actorRole: req.user.role,
      action: `PRODUCT_MODERATION_${approvalStatus}`,
      resourceType: 'Product',
      resourceId: product._id,
      details: { moderationReason },
    });

    if (product.store?.owner) {
      sendNotification({
        recipientId: product.store.owner,
        eventType: 'PRODUCT_MODERATION_UPDATE',
        title: `Listing "${product.name}": ${approvalStatus}`,
        body: approvalStatus === 'APPROVED' ? 'Your listing is now live on WayneMart!' : `Status: ${approvalStatus}. ${moderationReason}`,
      }).catch(() => {});
    }

    return sendSuccess(res, { message: `Product ${approvalStatus}`, data: product });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getOverview,
  listSellers,
  updateSellerStatus,
  getStoreInventoryForAdmin,
  listDeliveryPartners,
  updateDeliveryPartnerStatus,
  listAllOrders,
  manageZones,
  manageGlobalCatalogue,
  manageCoupons,
  getOrUpdatePlatformConfig,
  manageAdminStaff,
  getAuditAndFraudAlerts,
  listUsers,
  updateUserStatus,
  listAllProductsForModeration,
  moderateProduct,
};
