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
const { invalidateCatalogCaches, invalidateConfigCaches } = require('../config/redis');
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
    const stores = await Store.find(filter).populate('owner', 'name email phone').sort({ createdAt: -1 }).lean();
    return sendSuccess(res, { data: stores });
  } catch (err) {
    return next(err);
  }
}

async function updateSellerStatus(req, res, next) {
  try {
    const { status, rejectionReason = '' } = req.body;
    const updatePayload = {
      status,
      rejectionReason,
      ...(status === 'ACTIVE'
        ? { addressVerified: true, addressVerifiedAt: new Date() }
        : status === 'REJECTED' || status === 'PENDING_APPROVAL'
        ? { addressVerified: false }
        : {}),
    };
    const store = await Store.findByIdAndUpdate(
      req.params.storeId,
      { $set: updatePayload },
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
    invalidateCatalogCaches().catch(() => {});

    return sendSuccess(res, { message: `Store status updated to ${status}`, data: store });
  } catch (err) {
    return next(err);
  }
}

async function getStoreInventoryForAdmin(req, res, next) {
  try {
    const products = await Product.find({ store: req.params.storeId }).sort({ availableStock: 1 }).lean();
    return sendSuccess(res, { data: products });
  } catch (err) {
    return next(err);
  }
}

async function listDeliveryPartners(req, res, next) {
  try {
    const filter = {};
    if (req.query.status && req.query.status !== 'ALL') filter.status = req.query.status;
    const partners = await DeliveryPartner.find(filter)
      .populate('user', 'name email phone')
      .populate('operatingZones', 'city state zoneName')
      .sort({ createdAt: -1 })
      .lean();
    return sendSuccess(res, { data: partners });
  } catch (err) {
    return next(err);
  }
}

async function updateDeliveryPartnerStatus(req, res, next) {
  try {
    const { status, verified, operatingZones } = req.body;
    const partner = await DeliveryPartner.findById(req.params.partnerId);
    if (!partner) return sendError(res, { status: 404, message: 'Delivery partner not found', code: 'PARTNER_NOT_FOUND' });

    const requestedZones = operatingZones === undefined ? partner.operatingZones : operatingZones;
    if (!Array.isArray(requestedZones) || requestedZones.some((zoneId) => !/^[a-f\d]{24}$/i.test(String(zoneId)))) {
      return sendError(res, { status: 400, message: 'Select valid delivery service zones', code: 'INVALID_OPERATING_ZONES' });
    }
    const activeZones = await CityZone.find({ _id: { $in: requestedZones }, isActive: true }).select('_id').lean();
    if (activeZones.length !== new Set(requestedZones.map(String)).size) {
      return sendError(res, { status: 400, message: 'One or more selected delivery zones are unavailable', code: 'INVALID_OPERATING_ZONES' });
    }
    if (status === 'ACTIVE' && activeZones.length === 0) {
      return sendError(res, { status: 400, message: 'Assign at least one active service zone before activating this rider', code: 'OPERATING_ZONES_REQUIRED' });
    }

    partner.status = status;
    partner.operatingZones = activeZones.map((zone) => zone._id);
    if (verified !== undefined) partner.documents.verified = Boolean(verified);
    if (status !== 'ACTIVE') partner.isOnline = false;
    await partner.save();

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
      .limit(100)
      .lean();

    return sendSuccess(res, { data: orders.map((o) => presentOrderForRole(o, req.user.role)) });
  } catch (err) {
    return next(err);
  }
}

async function manageZones(req, res, next) {
  try {
    if (req.method === 'GET') {
      const zones = await CityZone.find({}).sort({ city: 1 }).lean();
      return sendSuccess(res, { data: zones });
    }
    const zone = await CityZone.findOneAndUpdate(
      { zoneCode: req.body.zoneCode?.toUpperCase() },
      { $set: req.body },
      { new: true, upsert: true, runValidators: true }
    );
    invalidateConfigCaches().catch(() => {});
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
      const coupons = await Coupon.find({}).sort({ createdAt: -1 }).lean();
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
    invalidateConfigCaches().catch(() => {});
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
      AuditLog.find({}).populate('actor', 'name role email').sort({ createdAt: -1 }).limit(60).lean(),
      User.find({ fraudRiskScore: { $gte: 50 } }).select('name email role fraudRiskScore').limit(20).lean(),
      QuickOrder.find({
        status: { $in: ['PLACED', 'ACCEPTED', 'PREPARING', 'PACKED', 'READY_FOR_PICKUP'] },
        estimatedDeliveryAt: { $lt: new Date() },
      })
        .populate('store', 'name')
        .limit(20)
        .lean(),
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
    const users = await User.find(filter).sort({ createdAt: -1 }).limit(100).lean();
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
    const statusParam = req.query.approvalStatus || req.query.status;
    if (statusParam && statusParam !== 'ALL') {
      if (statusParam === 'PENDING' || statusParam === 'PENDING_APPROVAL') {
        filter.approvalStatus = { $in: ['PENDING', 'PENDING_APPROVAL'] };
      } else if (statusParam === 'PUBLISHED') {
        filter.approvalStatus = 'APPROVED';
        filter.publicationStatus = 'PUBLISHED';
        filter.isPublished = true;
      } else {
        filter.approvalStatus = statusParam;
      }
    }
    if (req.query.category && req.query.category !== 'ALL') {
      filter.category = req.query.category;
    }
    if (req.query.storeId && req.query.storeId !== 'ALL') {
      filter.store = req.query.storeId;
    } else if (req.query.sellerId && req.query.sellerId !== 'ALL') {
      const sellerStoreIds = await Store.find({ owner: req.query.sellerId }).distinct('_id');
      filter.store = { $in: sellerStoreIds };
    }
    if (req.query.search && req.query.search.trim()) {
      const q = req.query.search.trim();
      filter.$or = [
        { name: { $regex: q, $options: 'i' } },
        { sku: { $regex: q, $options: 'i' } },
        { brand: { $regex: q, $options: 'i' } },
      ];
    }

    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(200, Math.max(1, Number(req.query.limit || 100)));
    const skip = (page - 1) * limit;

    const [products, totalFiltered, pendingCount, approvedCount, rejectedCount, publishedCount, allCount] =
      await Promise.all([
        Product.find(filter)
          .populate({
            path: 'store',
            select: 'name address status owner storeCategory',
            populate: { path: 'owner', select: 'name email phone' },
          })
          .populate('approvedBy', 'name email role')
          .populate('rejectedBy', 'name email role')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        Product.countDocuments(filter),
        Product.countDocuments({ approvalStatus: { $in: ['PENDING', 'PENDING_APPROVAL'] } }),
        Product.countDocuments({ approvalStatus: 'APPROVED' }),
        Product.countDocuments({ approvalStatus: 'REJECTED' }),
        Product.countDocuments({ approvalStatus: 'APPROVED', publicationStatus: 'PUBLISHED', isPublished: true }),
        Product.countDocuments({}),
      ]);

    return sendSuccess(res, {
      data: products,
      meta: {
        total: totalFiltered,
        page,
        limit,
        totalPages: Math.ceil(totalFiltered / limit) || 1,
        counts: {
          pending: pendingCount,
          approved: approvedCount,
          rejected: rejectedCount,
          published: publishedCount,
          total: allCount,
        },
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function getAdminProductDetails(req, res, next) {
  try {
    const product = await Product.findById(req.params.productId)
      .populate({
        path: 'store',
        select: 'name address status storeCategory documents owner',
        populate: { path: 'owner', select: 'name email phone role' },
      })
      .populate('approvedBy', 'name email role')
      .populate('rejectedBy', 'name email role')
      .populate('moderationHistory.actor', 'name email role');

    if (!product) {
      return sendError(res, { status: 404, message: 'Product not found', code: 'PRODUCT_NOT_FOUND' });
    }
    return sendSuccess(res, { data: product });
  } catch (err) {
    return next(err);
  }
}

async function applyAtomicProductApproval(req, res, next) {
  try {
    const existing = await Product.findById(req.params.productId).select('approvalStatus isPublished name');
    if (!existing) {
      return sendError(res, { status: 404, message: 'Product not found', code: 'PRODUCT_NOT_FOUND' });
    }
    if (existing.approvalStatus === 'APPROVED' && existing.isPublished === true) {
      return sendError(res, {
        status: 409,
        message: 'Product is already approved and published',
        code: 'ALREADY_APPROVED',
      });
    }

    const now = new Date();
    const product = await Product.findOneAndUpdate(
      {
        _id: req.params.productId,
        $or: [{ approvalStatus: { $ne: 'APPROVED' } }, { isPublished: { $ne: true } }],
      },
      {
        $set: {
          approvalStatus: 'APPROVED',
          publicationStatus: 'PUBLISHED',
          isPublished: true,
          isAvailable: true,
          moderationReason: '',
          approvedBy: req.user._id,
          approvedAt: now,
        },
        $push: {
          moderationHistory: {
            status: 'APPROVED',
            reason: 'Approved and published by Admin',
            actor: req.user._id,
            actorRole: req.user.role,
            at: now,
          },
        },
      },
      { new: true }
    )
      .populate({
        path: 'store',
        select: 'name address status owner',
        populate: { path: 'owner', select: 'name email phone' },
      })
      .populate('approvedBy', 'name email role');

    if (!product) {
      return sendError(res, {
        status: 409,
        message: 'Product approval state changed concurrently',
        code: 'CONCURRENT_MODERATION',
      });
    }

    await recordAudit({
      actor: req.user._id,
      actorRole: req.user.role,
      action: 'PRODUCT_APPROVED',
      resourceType: 'Product',
      resourceId: product._id,
      details: { storeId: product.store?._id, publicationStatus: 'PUBLISHED', isPublished: true },
    });

    if (product.store?.owner?._id || product.store?.owner) {
      const sellerUserId = product.store.owner._id || product.store.owner;
      sendNotification({
        recipientId: sellerUserId,
        eventType: 'PRODUCT_APPROVED_AND_PUBLISHED',
        title: `Approved & Published: "${product.name}"`,
        body: `Your listing "${product.name}" has been approved by Admin and is now published and live on WayneMart!`,
        metadata: { productId: product._id, approvalStatus: 'APPROVED', publicationStatus: 'PUBLISHED' },
      }).catch(() => {});
    }
    invalidateCatalogCaches(product._id).catch(() => {});

    return sendSuccess(res, {
      message: 'Product approved and published successfully',
      data: product,
    });
  } catch (err) {
    return next(err);
  }
}

async function applyAtomicProductRejection(req, res, next) {
  try {
    const cleanReason = String(req.body.reason || req.body.moderationReason || '').trim();
    if (!cleanReason) {
      return sendError(res, { status: 400, message: 'Rejection reason is mandatory', code: 'REASON_REQUIRED' });
    }

    const existing = await Product.findById(req.params.productId).select('approvalStatus moderationReason');
    if (!existing) {
      return sendError(res, { status: 404, message: 'Product not found', code: 'PRODUCT_NOT_FOUND' });
    }
    if (existing.approvalStatus === 'REJECTED' && existing.moderationReason === cleanReason) {
      return sendError(res, {
        status: 409,
        message: 'Product is already rejected with this reason',
        code: 'ALREADY_REJECTED',
      });
    }

    const now = new Date();
    const product = await Product.findOneAndUpdate(
      { _id: req.params.productId },
      {
        $set: {
          approvalStatus: 'REJECTED',
          publicationStatus: 'UNPUBLISHED',
          isPublished: false,
          isAvailable: false,
          moderationReason: cleanReason,
          rejectedBy: req.user._id,
          rejectedAt: now,
        },
        $push: {
          moderationHistory: {
            status: 'REJECTED',
            reason: cleanReason,
            actor: req.user._id,
            actorRole: req.user.role,
            at: now,
          },
        },
      },
      { new: true }
    )
      .populate({
        path: 'store',
        select: 'name address status owner',
        populate: { path: 'owner', select: 'name email phone' },
      })
      .populate('rejectedBy', 'name email role');

    await recordAudit({
      actor: req.user._id,
      actorRole: req.user.role,
      action: 'PRODUCT_REJECTED',
      resourceType: 'Product',
      resourceId: product._id,
      details: { reason: cleanReason },
    });

    if (product.store?.owner?._id || product.store?.owner) {
      const sellerUserId = product.store.owner._id || product.store.owner;
      sendNotification({
        recipientId: sellerUserId,
        eventType: 'PRODUCT_REJECTED',
        title: `Listing Rejected: "${product.name}"`,
        body: `Your product "${product.name}" remains unpublished. Rejection reason: ${cleanReason}`,
        metadata: { productId: product._id, reason: cleanReason },
      }).catch(() => {});
    }
    invalidateCatalogCaches(product._id).catch(() => {});

    return sendSuccess(res, {
      message: 'Product rejected and kept unpublished',
      data: product,
    });
  } catch (err) {
    return next(err);
  }
}

async function moderateProduct(req, res, next) {
  try {
    const { approvalStatus, moderationReason = '', reason = '' } = req.body;
    if (approvalStatus === 'APPROVED') {
      return applyAtomicProductApproval(req, res, next);
    }
    if (approvalStatus === 'REJECTED') {
      req.body.reason = reason || moderationReason;
      return applyAtomicProductRejection(req, res, next);
    }

    const now = new Date();
    const product = await Product.findByIdAndUpdate(
      req.params.productId,
      {
        $set: {
          approvalStatus: approvalStatus || 'SUSPENDED',
          publicationStatus: 'UNPUBLISHED',
          isPublished: false,
          isAvailable: false,
          moderationReason: String(reason || moderationReason || '').trim(),
        },
        $push: {
          moderationHistory: {
            status: approvalStatus || 'SUSPENDED',
            reason: String(reason || moderationReason || '').trim(),
            actor: req.user._id,
            actorRole: req.user.role,
            at: now,
          },
        },
      },
      { new: true }
    ).populate({
      path: 'store',
      select: 'name owner',
      populate: { path: 'owner', select: 'name email' },
    });

    if (!product) return sendError(res, { status: 404, message: 'Product not found', code: 'PRODUCT_NOT_FOUND' });

    await recordAudit({
      actor: req.user._id,
      actorRole: req.user.role,
      action: `PRODUCT_MODERATION_${product.approvalStatus}`,
      resourceType: 'Product',
      resourceId: product._id,
      details: { moderationReason: product.moderationReason },
    });

    if (product.store?.owner?._id || product.store?.owner) {
      sendNotification({
        recipientId: product.store.owner._id || product.store.owner,
        eventType: 'PRODUCT_MODERATION_UPDATE',
        title: `Listing "${product.name}": ${product.approvalStatus}`,
        body: `Your listing status changed to ${product.approvalStatus} and is unpublished. ${product.moderationReason}`,
        metadata: { productId: product._id },
      }).catch(() => {});
    }
    invalidateCatalogCaches(product._id).catch(() => {});

    return sendSuccess(res, { message: `Product ${product.approvalStatus}`, data: product });
  } catch (err) {
    return next(err);
  }
}

async function getProductApprovalHistory(_req, res, next) {
  try {
    const [auditEntries, recentProducts] = await Promise.all([
      AuditLog.find({
        action: {
          $in: [
            'PRODUCT_SUBMITTED_FOR_APPROVAL',
            'PRODUCT_RESUBMITTED_FOR_APPROVAL',
            'PRODUCT_APPROVED',
            'PRODUCT_REJECTED',
            'PRODUCT_MODERATION_SUSPENDED',
            'PRODUCT_MODERATION_PENDING',
          ],
        },
      })
        .populate('actor', 'name email role')
        .sort({ createdAt: -1 })
        .limit(60),
      Product.find({
        $or: [{ approvedAt: { $ne: null } }, { rejectedAt: { $ne: null } }, { approvalStatus: 'REJECTED' }],
      })
        .populate('store', 'name')
        .populate('approvedBy', 'name email role')
        .populate('rejectedBy', 'name email role')
        .sort({ updatedAt: -1 })
        .limit(40),
    ]);

    return sendSuccess(res, { data: { auditEntries, recentProducts } });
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
  getAdminProductDetails,
  approveProduct: applyAtomicProductApproval,
  rejectProduct: applyAtomicProductRejection,
  moderateProduct,
  getProductApprovalHistory,
};
