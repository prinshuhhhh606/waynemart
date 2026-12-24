const Store = require('../models/Store');
const QuickOrder = require('../models/QuickOrder');
const Product = require('../models/Product');
const Settlement = require('../models/Settlement');
const User = require('../models/User');
const CityZone = require('../models/CityZone');
const { sendSuccess, sendError, presentOrderForRole } = require('../views/apiResponseView');
const { restoreStockAtomic } = require('../services/inventoryService');
const { initiateAutoDispatch } = require('../services/dispatchService');
const { findMatchingActiveZone } = require('../services/storeZoneService');
const { zoneContainsCoordinates } = require('../services/storeZoneService');
const { findCityForCoordinates } = require('../services/cityLaunchService');
const { getOrderTrackingSnapshot } = require('../services/trackingService');
const { sendNotification } = require('../services/notificationService');
const { invalidateCatalogCaches } = require('../config/redis');
const { emitDomainEvent, recordAudit } = require('../services/auditService');
const {
  buildStructuredAddress,
  normalizePhoneNumber,
  parseOptionalCoordinates,
  didStoreLocationChange,
  hasValidGeoPoint,
} = require('../services/addressValidationService');
const {
  sanitizeSellerDocumentMetadata,
  buildUploadedSellerDocuments,
  mapSellerDocumentsForStore,
  cleanupUploadedFiles,
} = require('../services/documentSecurityService');

let ioInstance = null;
function setStoreSocketIo(io) {
  ioInstance = io;
}

async function registerStore(req, res, next) {
  try {
    // New seller accounts must go through /auth/register-seller, which requires
    // identity/business documents and a pinned store GPS location.
    if (req.user.role === 'CUSTOMER') {
      cleanupUploadedFiles(req.files);
      return sendError(res, { status: 403, message: 'Use Seller Registration to submit your business documents and store GPS for Admin approval.', code: 'SELLER_REGISTRATION_REQUIRED' });
    }
    if (req.user.role === 'SELLER' && req.user.sellerApprovalStatus !== 'APPROVED') {
      const existingApplication = await Store.exists({ owner: req.user._id });
      if (existingApplication) {
        cleanupUploadedFiles(req.files);
        return sendError(res, { status: 403, message: 'Your seller application is already submitted. Use store address correction to update it while awaiting Admin review.', code: 'SELLER_APPROVAL_REQUIRED' });
      }
    }
    const {
      name,
      description,
      storeCategory,
      storeType = 'SELLER_STORE',
      parentStoreId,
      ownerDetails,
      storePhone,
      address,
      lat,
      lng,
      serviceRadiusKm = 10,
      prepTimeMinutes = 8,
      minOrderValue = 99,
      documents,
      bankDetails,
      operatingHours,
      supportsMedicines = false,
      drugLicenseNumber = '',
    } = req.body;

    if (!name || String(name).trim().length < 2) {
      return sendError(res, { status: 400, message: 'Store name is required', code: 'INVALID_STORE_NAME' });
    }

    const validatedAddress = buildStructuredAddress(address, { isStore: true });
    const ownerName = String(ownerDetails?.fullName || req.user.name || '').trim();
    if (!ownerName || ownerName.length < 2) {
      return sendError(res, { status: 400, message: 'Store owner full name is required', code: 'INVALID_OWNER_NAME' });
    }
    const validatedPhone = normalizePhoneNumber(ownerDetails?.phone || storePhone || req.user.phone, { required: true });
    const validCoords = parseOptionalCoordinates(lat, lng);
    if (!validCoords) {
      return sendError(res, { status: 400, message: 'Pin the actual store GPS location before submitting the store.', code: 'STORE_GPS_REQUIRED' });
    }
    const detectedCity = await findCityForCoordinates(validCoords);
    if (detectedCity) {
      validatedAddress.city = detectedCity.city;
      validatedAddress.state = detectedCity.state;
    }
    const activeZone = validCoords
      ? await findMatchingActiveZone({ coordinates: validCoords, pincode: validatedAddress.pincode, city: validatedAddress.city })
      : null;

    const cleanName = String(name).trim();
    const slugBase = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const slug = `${slugBase || 'store'}-${Date.now().toString().slice(-4)}`;

    const acct = bankDetails?.accountNumber || '';
    const maskedAcct = acct.length > 4 ? `XXXX${acct.slice(-4)}` : 'XXXX0000';
    const safeDocuments = sanitizeSellerDocumentMetadata(documents);
    const uploadedDocs = buildUploadedSellerDocuments(req.files);

    const store = await Store.create({
      owner: req.user._id,
      parentStore: parentStoreId || null,
      branchCode: `BR-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
      storeType,
      name: cleanName,
      slug,
      description,
      storeCategory: storeCategory || 'Multi-Category',
      supportsMedicines: Boolean(supportsMedicines),
      drugLicenseNumber,
      ownerDetails: {
        fullName: ownerName,
        phone: validatedPhone,
        email: ownerDetails?.email || req.user.email,
        mobileVerified: Boolean(ownerDetails?.mobileVerified ?? true),
        emailVerified: Boolean(ownerDetails?.emailVerified ?? true),
      },
      address: validatedAddress,
      ...(activeZone ? { cityZone: activeZone._id } : {}),
      addressVerified: false,
      ...(validCoords ? { location: { type: 'Point', coordinates: validCoords } } : {}),
      serviceRadiusKm,
      prepTimeMinutes,
      minOrderValue,
      documents: {
        ...safeDocuments,
        ...(uploadedDocs.length > 0 ? { documentUrls: uploadedDocs } : {}),
      },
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

    if (uploadedDocs.length > 0) {
      store.documents.documentUrls = mapSellerDocumentsForStore(store._id, store.documents.documentUrls);
      await store.save();
    }

    if (req.user.role === 'CUSTOMER') {
      await User.findByIdAndUpdate(req.user._id, { $set: { role: 'SELLER', sellerApprovalStatus: 'PENDING_APPROVAL' } });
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
    cleanupUploadedFiles(req.files);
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

async function applyStoreLocationMutation(store, body, actorReq) {
  const { name, ownerDetails, storePhone, address, lat, lng, clearCoordinates } = body;
  const hasAddressPatch = Boolean(address && typeof address === 'object');
  const hasCoordPatch = lat !== undefined || lng !== undefined || Boolean(clearCoordinates);

  let nextAddress = null;
  if (hasAddressPatch) {
    const merged = {
      shopNumber: address.shopNumber ?? store.address?.shopNumber,
      street: address.street ?? store.address?.street,
      area: address.area ?? store.address?.area,
      landmark: address.landmark ?? store.address?.landmark,
      city: address.city ?? store.address?.city,
      state: address.state ?? store.address?.state,
      pincode: address.pincode ?? store.address?.pincode,
      line1:
        address.line1 ??
        ([address.shopNumber ?? store.address?.shopNumber, address.street ?? store.address?.street, address.area ?? store.address?.area]
          .filter(Boolean)
          .join(', ') ||
          store.address?.line1),
      line2: address.line2 ?? store.address?.line2,
    };
    nextAddress = buildStructuredAddress(merged, { isStore: true });
  }

  let nextCoords;
  if (clearCoordinates) {
    nextCoords = null;
  } else if (lat !== undefined || lng !== undefined) {
    nextCoords = parseOptionalCoordinates(lat, lng);
  }

  const prevStatus = store.status;
  const locationChanged = didStoreLocationChange(store, nextAddress, nextCoords);

  if (name && String(name).trim().length >= 2) {
    store.name = String(name).trim();
  }
  if (ownerDetails?.fullName && String(ownerDetails.fullName).trim().length >= 2) {
    store.ownerDetails.fullName = String(ownerDetails.fullName).trim();
  }
  if (ownerDetails?.phone || storePhone) {
    store.ownerDetails.phone = normalizePhoneNumber(ownerDetails?.phone || storePhone, { required: true });
  }
  if (nextAddress) {
    store.address = nextAddress;
  }
  if (nextCoords === null) {
    store.location = undefined;
  } else if (Array.isArray(nextCoords)) {
    store.location = { type: 'Point', coordinates: nextCoords };
  }

  const locationCoordinates = store.location?.coordinates;
  const detectedCity = hasValidGeoPoint(store.location) ? await findCityForCoordinates(locationCoordinates) : null;
  if (detectedCity) {
    store.address.city = detectedCity.city;
    store.address.state = detectedCity.state;
  }
  const matchingZone = hasValidGeoPoint(store.location)
    ? await findMatchingActiveZone({ coordinates: locationCoordinates, pincode: store.address.pincode, city: store.address.city })
    : null;
  if (locationChanged || !store.cityZone) store.cityZone = matchingZone?._id;

  let reverificationTriggered = false;
  if (locationChanged && prevStatus === 'ACTIVE') {
    store.status = 'PENDING_APPROVAL';
    store.addressVerified = false;
    store.rejectionReason = '';
    reverificationTriggered = true;
  } else if (locationChanged && prevStatus === 'REJECTED') {
    store.status = 'PENDING_APPROVAL';
    store.addressVerified = false;
    store.rejectionReason = '';
  }

  await store.save();

  const owner = await User.findById(store.owner);
  if (owner && ['CORRECTION_REQUESTED', 'REJECTED'].includes(owner.sellerApprovalStatus)) {
    owner.sellerApprovalStatus = 'PENDING_APPROVAL';
    owner.sellerApprovalReason = '';
    owner.sellerReviewedAt = null;
    owner.sellerReviewedBy = null;
    await owner.save();
  }

  if (reverificationTriggered) {
    await recordAudit({
      actor: actorReq.user._id,
      actorRole: actorReq.user.role,
      action: 'STORE_ADDRESS_REVERIFICATION',
      resourceType: 'Store',
      resourceId: store._id,
      details: { city: store.address.city, pincode: store.address.pincode },
      ipAddress: actorReq.ip,
    });

    const admins = await User.find({
      role: { $in: ['ADMIN', 'SUPER_ADMIN', 'SELLER_ADMIN', 'OPS_ADMIN'] },
      isActive: true,
    }).select('_id');
    for (const adm of admins) {
      sendNotification({
        recipientId: adm._id,
        eventType: 'STORE_REVERIFICATION_REQUIRED',
        title: `Store Re-verification: ${store.name}`,
        body: `Seller updated store address/GPS (${store.address.city} - ${store.address.pincode}). Approval required before going live.`,
        metadata: { storeId: store._id },
      }).catch(() => {});
    }
  }

  return reverificationTriggered;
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

    const reverificationTriggered = await applyStoreLocationMutation(store, req.body, req);
    invalidateCatalogCaches().catch(() => {});
    return sendSuccess(res, {
      message: reverificationTriggered
        ? 'Store address updated. Because location changed on an active store, Admin re-verification is required.'
        : 'Store configuration updated',
      data: store,
      meta: { reverificationTriggered },
    });
  } catch (err) {
    return next(err);
  }
}

async function updateStoreAddress(req, res, next) {
  try {
    const store = req.store;
    const reverificationTriggered = await applyStoreLocationMutation(store, req.body, req);
    invalidateCatalogCaches().catch(() => {});
    return sendSuccess(res, {
      message: reverificationTriggered
        ? 'Store address updated and submitted for Admin re-verification.'
        : 'Store address updated successfully.',
      data: store,
      meta: { reverificationTriggered },
    });
  } catch (err) {
    return next(err);
  }
}

async function updateSellerApplicationDocuments(req, res, next) {
  try {
    if (req.user.role !== 'SELLER' || req.user.sellerApprovalStatus !== 'CORRECTION_REQUESTED') {
      cleanupUploadedFiles(req.files);
      return sendError(res, { status: 403, message: 'Document updates are available only while Admin has requested application corrections.', code: 'SELLER_CORRECTION_REQUIRED' });
    }
    const identity = req.files?.identityDocument?.[0];
    const business = req.files?.businessDocument?.[0];
    if (!identity && !business) {
      return sendError(res, { status: 400, message: 'Choose an identity document or business registration document to upload.', code: 'SELLER_DOCUMENTS_REQUIRED' });
    }
    if (!req.store.documents) req.store.documents = {};
    const current = req.store.documents.documentUrls || [];
    const replacements = [];
    if (identity) replacements.push({ name: 'Identity Document', url: `/admin/sellers/${req.store._id}/documents/${identity.filename}`, verified: false });
    if (business) replacements.push({ name: 'Business Registration Document', url: `/admin/sellers/${req.store._id}/documents/${business.filename}`, verified: false });
    const replacesIdentity = Boolean(identity);
    const replacesBusiness = Boolean(business);
    req.store.documents.documentUrls = [
      ...current.filter((doc) => !((replacesIdentity && /identity/i.test(doc.name || '')) || (replacesBusiness && /business/i.test(doc.name || '')))),
      ...replacements,
    ];
    await req.store.save();
    return sendSuccess(res, { message: 'Application documents uploaded securely. Submit your corrected store details for Admin review.', data: { documentCount: req.store.documents.documentUrls.length } });
  } catch (err) {
    cleanupUploadedFiles(req.files);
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
      QuickOrder.find({ store: store._id })
        .select('orderNumber status priceSnapshot createdAt deliveryPartner items.productName')
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),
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
      .limit(100)
      .lean();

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

    if (status === 'READY_FOR_PICKUP') {
      const store = await Store.findById(order.store).select('status addressVerified location cityZone').lean();
      const activeZone = store?.cityZone
        ? await CityZone.findOne({ _id: store.cityZone, isActive: true }).lean()
        : null;
      const gpsValid = hasValidGeoPoint(store?.location);
      const zoneMatches = gpsValid && zoneContainsCoordinates(activeZone, store.location.coordinates);
      if (store?.status !== 'ACTIVE' || !store.addressVerified || !gpsValid || !zoneMatches) {
        return sendError(res, {
          status: 409,
          message: !gpsValid ? 'Store GPS is missing or invalid.' : !activeZone ? 'Store has no assigned active delivery service zone.' : !zoneMatches ? 'Assigned service zone does not contain the store GPS.' : 'Store must be active and Admin GPS verified.',
          code: !gpsValid ? 'STORE_GPS_NOT_VERIFIED' : !activeZone ? 'STORE_SERVICE_ZONE_NOT_CONFIGURED' : !zoneMatches ? 'STORE_OUTSIDE_SERVICE_ZONE' : 'STORE_GPS_NOT_VERIFIED',
        });
      }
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
    const isCsv = req.query.format === 'csv';
    const orderQuery = QuickOrder.find({ store: storeId })
      .select('orderNumber status paymentMethod items.sku items.name items.quantity items.lineTotal priceSnapshot refundAmount createdAt')
      .sort({ createdAt: -1 })
      .limit(isCsv ? 500 : 300)
      .lean();
    const productQuery = isCsv
      ? Promise.resolve([])
      : Product.find({ store: storeId }).select('category totalSold').lean();
    const [orders, products] = await Promise.all([orderQuery, productQuery]);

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

    if (!isCsv) {
      for (const p of products) {
        const cat = categorySalesMap.get(p.category) || { category: p.category, skuCount: 0, soldUnits: 0 };
        cat.skuCount += 1;
        cat.soldUnits += p.totalSold || 0;
        categorySalesMap.set(p.category, cat);
      }
    }

    if (isCsv) {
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
      .limit(35)
      .lean();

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
    const message =
      assignment?.status === 'OFFERED'
        ? `Delivery request sent (${assignment.socketSendResult || 'OFFERED'}) within strict 10 KM radius`
        : assignment?.failureReason || 'Rider search retried within strict 10 KM radius';
    return sendSuccess(res, { message, data: assignment });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  setStoreSocketIo,
  registerStore,
  getMyStores,
  updateStoreSettings,
  updateStoreAddress,
  updateSellerApplicationDocuments,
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
