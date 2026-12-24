const DeliveryPartner = require('../models/DeliveryPartner');
const path = require('path');
const { privateDeliveryUploadsDir } = require('../middleware/upload');
const { sendPrivateDocumentFile } = require('../services/documentSecurityService');
const { hasPermission } = require('../middleware/authorizeRole');
const QuickOrder = require('../models/QuickOrder');
const Store = require('../models/Store');
const GlobalProduct = require('../models/GlobalProduct');
const Product = require('../models/Product');
const CityZone = require('../models/CityZone');
const CityLaunch = require('../models/CityLaunch');
const Coupon = require('../models/Coupon');
const PlatformConfig = require('../models/PlatformConfig');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const env = require('../config/env');
const { invalidateCatalogCaches, invalidateConfigCaches } = require('../config/redis');
const { sendSuccess, sendError, presentUser, presentOrderForRole } = require('../views/apiResponseView');
const { getAdminOverviewMetrics, getDemandAndInventoryForecast } = require('../services/analyticsService');
const { sendNotification } = require('../services/notificationService');
const { recordAudit } = require('../services/auditService');
const { getQueueStats } = require('../services/queueService');
const fs = require('fs');
const { privateSellerUploadsDir } = require('../middleware/upload');

function hasUploadedSellerDocuments(store) {
  const docs = store?.documents?.documentUrls || [];
  const valid = docs.filter((doc) => {
    const match = String(doc.url || '').match(/\/documents\/([^/]+)$/);
    return match && fs.existsSync(path.join(privateSellerUploadsDir, path.basename(match[1])));
  });
  return valid.some((doc) => /identity/i.test(doc.name)) && valid.some((doc) => /business/i.test(doc.name));
}
const { hasValidGeoPoint } = require('../services/addressValidationService');
const { zoneContainsCoordinates, cityKey } = require('../services/storeZoneService');
const { isValidPolygonGeometry } = require('../services/cityLaunchService');
const { findCityLaunch } = require('../services/cityLaunchService');
const { isValidCoordinatePair } = require('../services/addressValidationService');

async function getLocationMonitoring(req, res, next) {
  try {
    const cutoff = new Date(Date.now() - 2 * 60 * 1000);
    const [stores, partners, orders] = await Promise.all([
      Store.find({ addressVerified: true, 'location.type': 'Point' }).select('name address location addressVerified status').lean(),
      DeliveryPartner.find({ 'currentLocation.type': 'Point' }).select('fullName isOnline status currentLocation locationUpdatedAt lastHeartbeatAt lastLocationAccuracy').lean(),
      QuickOrder.find({ status: { $in: ['PLACED','ACCEPTED','PREPARING','PACKED','READY_FOR_PICKUP','PICKED_UP','OUT_FOR_DELIVERY'] }, 'deliveryAddress.location.type': 'Point' }).select('orderNumber customer deliveryAddress status').populate('customer','name').lean(),
    ]);
    const locations = [
      ...stores.filter(s => s.location?.coordinates?.length === 2).map(s => ({ id: String(s._id), type: 'STORE', name: s.name, address: s.address, coordinates: s.location.coordinates, status: s.status, verified: true })),
      ...partners.filter(p => p.currentLocation?.coordinates?.length === 2).map(p => { const fresh = p.locationUpdatedAt && new Date(p.locationUpdatedAt) >= cutoff; return { id: String(p._id), type: 'RIDER', name: p.fullName, coordinates: fresh ? p.currentLocation.coordinates : null, lastKnownCoordinates: p.currentLocation.coordinates, status: p.isOnline && fresh ? 'ONLINE' : 'OFFLINE', gpsFresh: Boolean(fresh), accuracyMeters: p.lastLocationAccuracy, updatedAt: p.locationUpdatedAt, lastHeartbeatAt: p.lastHeartbeatAt }; }),
      ...orders.filter(o => o.deliveryAddress?.location?.coordinates?.length === 2).map(o => ({ id: String(o._id), type: 'CUSTOMER', name: o.customer?.name || 'Customer', address: o.deliveryAddress, coordinates: o.deliveryAddress.location.coordinates, status: o.status, orderNumber: o.orderNumber })),
    ];
    return sendSuccess(res, { data: { locations, generatedAt: new Date() } });
  } catch (err) { return next(err); }
}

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
    const canViewDocuments = hasPermission(req.user, 'APPROVE_SELLERS');
    const stores = await Store.find(filter).populate('owner', 'name email phone').populate('cityZone', 'city state zoneName zoneCode isActive center radiusKm geofencePolygon').sort({ createdAt: -1 }).lean();
    const launches = await CityLaunch.find({}).select('city state isQuickCommerceActive').lean();
    const launchesByKey = new Map(launches.map((launch) => [cityKey(launch.city, launch.state), launch]));
    const diagnosed = stores.map((store) => {
      const cityLaunch = launchesByKey.get(cityKey(store.address?.city, store.address?.state));
      let locationConfigStatus = 'READY';
      if (!store.location) locationConfigStatus = 'MISSING_GPS';
      else if (!hasValidGeoPoint(store.location)) locationConfigStatus = 'INVALID_GPS';
      else if (!store.cityZone) locationConfigStatus = 'MISSING_ZONE';
      else if (!store.cityZone.isActive) locationConfigStatus = 'INACTIVE_ZONE';
      else if (!cityLaunch?.isQuickCommerceActive) locationConfigStatus = 'CITY_NOT_LAUNCHED';
      else if (!zoneContainsCoordinates(store.cityZone, store.location.coordinates)) locationConfigStatus = 'OUTSIDE_ZONE';
      else if (!store.addressVerified) locationConfigStatus = 'GPS_NOT_VERIFIED';
      const requiredDocumentsPresent = hasUploadedSellerDocuments(store);
      const safeStore = {
        ...store,
        bankDetails: { accountNumberMasked: store.bankDetails?.accountNumberMasked || '' },
        ...(canViewDocuments ? {} : { documents: undefined }),
      };
      return { ...safeStore, cityLaunchStatus: cityLaunch?.isQuickCommerceActive ? 'ACTIVE' : 'NOT_LAUNCHED', locationConfigStatus, requiredDocumentsPresent };
    });
    return sendSuccess(res, { data: diagnosed });
  } catch (err) {
    return next(err);
  }
}

async function updateSellerStatus(req, res, next) {
  try {
    const { status, rejectionReason = '' } = req.body;
    if (status === 'ACTIVE') {
      const current = await Store.findById(req.params.storeId).populate('cityZone');
      if (!current) return sendError(res, { status: 404, message: 'Store not found', code: 'STORE_NOT_FOUND' });
      if (!hasValidGeoPoint(current.location)) return sendError(res, { status: 400, message: 'Store GPS missing or invalid. Seller/Admin must save the actual store pin first.', code: 'STORE_GPS_REQUIRED' });
      if (!current.cityZone?.isActive) return sendError(res, { status: 400, message: 'Assign an active service zone to this store before approval.', code: 'STORE_SERVICE_ZONE_NOT_CONFIGURED' });
      if (cityKey(current.cityZone.city, current.cityZone.state) !== cityKey(current.address?.city, current.address?.state)) return sendError(res, { status: 400, message: 'Assigned service zone must be in the same city and state as the store.', code: 'STORE_ZONE_CITY_MISMATCH' });
      const cityLaunch = await findCityLaunch(current.address.city, current.address.state);
      if (!cityLaunch?.isQuickCommerceActive) return sendError(res, { status: 400, message: `Quick Commerce is not launched in ${current.address.city}. Launch the city before activating this store.`, code: 'CITY_NOT_LAUNCHED' });
      if (!zoneContainsCoordinates(current.cityZone, current.location.coordinates)) return sendError(res, { status: 400, message: 'Assigned service zone does not contain this store GPS. Select a matching zone.', code: 'STORE_OUTSIDE_SERVICE_ZONE' });
      if (!hasUploadedSellerDocuments(current)) return sendError(res, { status: 400, message: 'Seller must upload valid identity and business registration files before approval.', code: 'SELLER_DOCUMENTS_REQUIRED' });
    }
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

    const sellerUser = await User.findById(store.owner);
    if (sellerUser && ['ACTIVE', 'REJECTED', 'PENDING_APPROVAL', 'SUSPENDED'].includes(status)) {
      sellerUser.sellerApprovalStatus = status === 'ACTIVE' ? 'APPROVED' : status === 'REJECTED' ? 'REJECTED' : status === 'SUSPENDED' ? 'SUSPENDED' : 'PENDING_APPROVAL';
      sellerUser.sellerApprovalReason = rejectionReason;
      sellerUser.sellerReviewedAt = new Date();
      sellerUser.sellerReviewedBy = req.user._id;
      sellerUser.isActive = status !== 'SUSPENDED';
      await sellerUser.save();
    }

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

async function reviewSellerApplication(req, res, next) {
  try {
    const store = await Store.findById(req.params.storeId).populate('cityZone');
    if (!store) return sendError(res, { status: 404, message: 'Seller application not found.', code: 'STORE_NOT_FOUND' });
    const { action, reason = '' } = req.body;
    if (!['APPROVE', 'REJECT', 'REQUEST_CORRECTION'].includes(action)) return sendError(res, { status: 400, message: 'Select APPROVE, REJECT, or REQUEST_CORRECTION.', code: 'INVALID_REVIEW_ACTION' });
    if (action !== 'APPROVE' && String(reason).trim().length < 5) return sendError(res, { status: 400, message: 'Provide a clear reason of at least 5 characters.', code: 'REVIEW_REASON_REQUIRED' });
    const owner = await User.findById(store.owner);
    if (!owner) return sendError(res, { status: 404, message: 'Seller account not found.', code: 'SELLER_ACCOUNT_NOT_FOUND' });

    if (action === 'APPROVE') {
      if (!hasUploadedSellerDocuments(store)) return sendError(res, { status: 400, message: 'Seller must upload valid identity and business registration files before approval.', code: 'SELLER_DOCUMENTS_REQUIRED' });
      owner.sellerApprovalStatus = 'APPROVED';
      owner.sellerApprovalReason = '';
      owner.isActive = true;
      const cityLaunch = await findCityLaunch(store.address.city, store.address.state);
      const locationReady = hasValidGeoPoint(store.location) && cityLaunch?.isQuickCommerceActive && store.cityZone?.isActive && cityKey(store.cityZone.city, store.cityZone.state) === cityKey(store.address.city, store.address.state) && zoneContainsCoordinates(store.cityZone, store.location.coordinates);
      if (locationReady) {
        store.addressVerified = true;
        store.addressVerifiedAt = new Date();
        store.status = 'ACTIVE';
        store.rejectionReason = '';
      } else {
        store.status = 'PENDING_APPROVAL';
        store.addressVerified = false;
        store.rejectionReason = 'Seller approved; store remains inactive until GPS and a matching active service zone are verified.';
      }
    } else if (action === 'REJECT') {
      owner.sellerApprovalStatus = 'REJECTED';
      owner.sellerApprovalReason = String(reason).trim();
      store.status = 'REJECTED';
      store.rejectionReason = String(reason).trim();
      store.addressVerified = false;
    } else {
      owner.sellerApprovalStatus = 'CORRECTION_REQUESTED';
      owner.sellerApprovalReason = String(reason).trim();
      store.status = 'PENDING_APPROVAL';
      store.rejectionReason = String(reason).trim();
      store.addressVerified = false;
    }
    owner.sellerReviewedAt = new Date();
    owner.sellerReviewedBy = req.user._id;
    await Promise.all([owner.save(), store.save()]);
    await recordAudit({ actor: req.user._id, actorRole: req.user.role, action: `SELLER_APPLICATION_${action}`, resourceType: 'Store', resourceId: store._id, details: { sellerId: owner._id, reason: String(reason).trim(), storeActivated: store.status === 'ACTIVE' } });
    sendNotification({ recipientId: owner._id, eventType: `SELLER_APPLICATION_${action}`, title: action === 'APPROVE' ? 'Seller application approved' : action === 'REJECT' ? 'Seller application rejected' : 'Seller corrections requested', body: action === 'APPROVE' ? (store.status === 'ACTIVE' ? 'Your seller account and store are approved.' : 'Your seller account is approved. Store will activate after GPS and service zone verification.') : String(reason).trim(), metadata: { storeId: store._id } }).catch(() => {});
    invalidateCatalogCaches().catch(() => {});
    const approvedCityLaunch = await findCityLaunch(store.address.city, store.address.state);
    const message = action === 'APPROVE' && store.status !== 'ACTIVE'
      ? !approvedCityLaunch?.isQuickCommerceActive
        ? `Seller application approved. Store remains pending because Quick Commerce is not launched in ${store.address.city}.`
        : 'Seller application approved. Store remains pending until its GPS pin is verified in a matching active service zone.'
      : `Seller application ${action.toLowerCase().replace('_', ' ')} completed.`;
    return sendSuccess(res, { message, data: { seller: presentUser(owner), store } });
  } catch (err) { return next(err); }
}

async function assignStoreServiceZone(req, res, next) {
  try {
    const store = await Store.findById(req.params.storeId);
    if (!store) return sendError(res, { status: 404, message: 'Store not found', code: 'STORE_NOT_FOUND' });
    const { zoneId, verifyGps } = req.body;
    const zone = zoneId ? await CityZone.findOne({ _id: zoneId, isActive: true }).lean() : null;
    if (!zone) return sendError(res, { status: 400, message: 'Choose an existing active service zone.', code: 'ACTIVE_SERVICE_ZONE_REQUIRED' });
    if (cityKey(zone.city, zone.state) !== cityKey(store.address?.city, store.address?.state)) return sendError(res, { status: 400, message: 'Choose a service zone in the same city and state as the store.', code: 'STORE_ZONE_CITY_MISMATCH' });
    if (!hasValidGeoPoint(store.location)) return sendError(res, { status: 400, message: 'Store GPS is missing or invalid; save the actual store pin before assigning a zone.', code: 'STORE_GPS_REQUIRED' });
    if (!zoneContainsCoordinates(zone, store.location.coordinates)) return sendError(res, { status: 400, message: 'This active zone does not geographically contain the store GPS.', code: 'STORE_OUTSIDE_SERVICE_ZONE' });
    store.cityZone = zone._id;
    let sellerApproved = false;
    let documentsAvailable = false;
    if (verifyGps === true) {
      store.addressVerified = true;
      store.addressVerifiedAt = new Date();
      const owner = await User.findById(store.owner).select('sellerApprovalStatus').lean();
      sellerApproved = owner?.sellerApprovalStatus === 'APPROVED';
      documentsAvailable = hasUploadedSellerDocuments(store);
      const cityLaunch = await findCityLaunch(store.address.city, store.address.state);
      if (sellerApproved && documentsAvailable && cityLaunch?.isQuickCommerceActive) {
        store.status = 'ACTIVE';
        store.rejectionReason = '';
      }
    } else if (verifyGps === false) {
      store.addressVerified = false;
      store.addressVerifiedAt = null;
      if (store.status === 'ACTIVE') store.status = 'PENDING_APPROVAL';
    }
    await store.save();
    await recordAudit({ actor: req.user._id, actorRole: req.user.role, action: verifyGps === false ? 'STORE_GPS_REJECTED' : 'STORE_ZONE_ASSIGNED', resourceType: 'Store', resourceId: store._id, details: { zoneId: zone._id, verifyGps } });
    if (store.status === 'ACTIVE') invalidateCatalogCaches().catch(() => {});
    const message = verifyGps === false
      ? 'Store GPS verification rejected.'
      : store.status === 'ACTIVE'
        ? 'GPS verified and approved store activated.'
          : !sellerApproved
          ? 'Matching service zone assigned and GPS verified. Approve the seller application to activate this store.'
          : !documentsAvailable
            ? 'Seller is approved, but valid identity and business documents are required to activate the store.'
            : 'Store remains pending because Quick Commerce is not launched in this city.';
    return sendSuccess(res, { message, data: await Store.findById(store._id).populate('cityZone', 'city state zoneName zoneCode isActive') });
  } catch (err) { return next(err); }
}

async function getSellerApplicationDocument(req, res, next) {
  try {
    const storeId = String(req.params.storeId || '');
    if (!/^[a-f\d]{24}$/i.test(storeId)) {
      return sendError(res, { status: 400, message: 'Invalid store ID.', code: 'INVALID_STORE_ID' });
    }
    const rawFilename = String(req.params.filename || '');
    const filename = path.basename(rawFilename);
    if (!filename || filename !== rawFilename || rawFilename.includes('..') || !/^[a-zA-Z0-9._-]+$/.test(filename)) {
      return sendError(res, { status: 400, message: 'Invalid document path.', code: 'INVALID_DOCUMENT_PATH' });
    }
    const expectedUrl = `/admin/sellers/${storeId}/documents/${filename}`;
    const store = await Store.findOne({ _id: storeId, 'documents.documentUrls.url': expectedUrl }).select('_id').lean();
    if (!store) return sendError(res, { status: 404, message: 'Seller application document not found.', code: 'DOCUMENT_NOT_FOUND' });
    return sendPrivateDocumentFile(res, next, {
      rootDir: privateSellerUploadsDir,
      filename,
      notFoundMessage: 'Seller application document not found.',
    });
  } catch (err) { return next(err); }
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
    const canViewDocuments = hasPermission(req.user, 'APPROVE_DELIVERY');
    const partners = await DeliveryPartner.find(filter)
      .populate('user', 'name email phone')
      .populate('operatingZones', 'city state zoneName')
      .sort({ createdAt: -1 })
      .lean();
    const enrichedPartners = partners.map((p) => {
      const kycVerified = p.documents?.verified === true;
      const kycTestModeBypass = Boolean(env.deliveryTestMode && p.status === 'ACTIVE' && !kycVerified);
      return {
        ...p,
        bankDetails: { accountNumberMasked: p.bankDetails?.accountNumberMasked || '' },
        ...(canViewDocuments ? {} : { documents: { verified: kycVerified, verificationStatus: p.documents?.verificationStatus || 'NOT_SUBMITTED' } }),
        kycTestModeBypass,
        deliveryTestMode: env.deliveryTestMode,
        gpsAccuracyThresholdMeters: env.deliveryGpsAccuracyThresholdMeters,
      };
    });
    return sendSuccess(res, { data: enrichedPartners });
  } catch (err) {
    return next(err);
  }
}

async function updateDeliveryPartnerStatus(req, res, next) {
  try {
    const { status, verified, operatingZones, rejectionReason = '' } = req.body;
    const allowedStatuses = ['PENDING_VERIFICATION', 'ACTIVE', 'INACTIVE', 'SUSPENDED'];
    if (!allowedStatuses.includes(status)) {
      return sendError(res, { status: 400, message: 'Select a valid delivery partner status', code: 'INVALID_PARTNER_STATUS' });
    }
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
    if (status === 'ACTIVE' && verified === true && !env.deliveryTestMode) {
      const requiredDocs = ['governmentIdUrl', 'drivingLicenceUrl', 'vehicleRegistrationUrl', 'vehicleInsuranceUrl'];
      const missingDocs = requiredDocs.filter((field) => !partner.documents?.[field]);
      if (missingDocs.length) {
        return sendError(res, { status: 409, message: 'Upload Government ID, Driving Licence, Vehicle RC and Insurance before verifying this rider.', code: 'KYC_DOCUMENTS_REQUIRED', data: { missingDocs } });
      }
    }

    partner.status = status;
    partner.operatingZones = activeZones.map((zone) => zone._id);
    if (verified !== undefined) {
      const requiredDocs = ['governmentIdUrl', 'drivingLicenceUrl', 'vehicleRegistrationUrl', 'vehicleInsuranceUrl'];
      const allDocsUploaded = requiredDocs.every((field) => Boolean(partner.documents?.[field]));
      if (verified && env.deliveryTestMode && !allDocsUploaded) {
        // Keep KYC flag truthful in test mode when documents are not uploaded
        partner.documents.verified = false;
        partner.documents.verificationStatus = 'NOT_SUBMITTED';
        partner.documents.rejectionReason = '';
      } else {
        partner.documents.verified = Boolean(verified);
        partner.documents.verificationStatus = verified ? 'VERIFIED' : rejectionReason ? 'REJECTED' : 'PENDING';
        partner.documents.rejectionReason = rejectionReason;
      }
    }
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

async function getDeliveryPartnerDocument(req, res, next) {
  try {
    const partnerId = String(req.params.partnerId || '');
    if (!/^[a-f\d]{24}$/i.test(partnerId)) {
      return sendError(res, { status: 400, message: 'Invalid delivery partner ID.', code: 'INVALID_PARTNER_ID' });
    }
    const fields = {
      governmentId: 'governmentIdUrl',
      drivingLicence: 'drivingLicenceUrl',
      vehicleRegistration: 'vehicleRegistrationUrl',
      vehicleInsurance: 'vehicleInsuranceUrl',
    };
    const field = fields[req.params.documentType];
    if (!field) return sendError(res, { status: 400, message: 'Unknown delivery document type.', code: 'INVALID_DOCUMENT_TYPE' });
    const partner = await DeliveryPartner.findById(partnerId).select(`documents.${field}`).lean();
    const filename = partner?.documents?.[field];
    if (!filename) return sendError(res, { status: 404, message: 'Delivery document not found.', code: 'DOCUMENT_NOT_FOUND' });
    return sendPrivateDocumentFile(res, next, {
      rootDir: privateDeliveryUploadsDir,
      filename,
      notFoundMessage: 'Delivery document not found.',
    });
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

async function manageCities(req, res, next) {
  try {
    if (req.method === 'GET') {
      const cities = await CityLaunch.find({}).sort({ city: 1, state: 1 }).lean();
      const data = await Promise.all(cities.map(async (city) => {
        const cityRegex = new RegExp(`^${String(city.city).trim().replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')}$`, 'i');
        const stateRegex = new RegExp(`^${String(city.state).trim().replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')}$`, 'i');
        const cityZones = await CityZone.find({ city: cityRegex, state: stateRegex }).select('_id').lean();
        const zoneIds = cityZones.map((zone) => zone._id);
        const [activeStores, pendingStores, activeZones, onlinePartners, todayOrders, failedAttempts, cityStores] = await Promise.all([
          Store.countDocuments({ 'address.city': cityRegex, 'address.state': stateRegex, status: 'ACTIVE' }),
          Store.countDocuments({ 'address.city': cityRegex, 'address.state': stateRegex, status: 'PENDING_APPROVAL' }),
          CityZone.countDocuments({ city: cityRegex, state: stateRegex, isActive: true }),
          zoneIds.length ? DeliveryPartner.countDocuments({ operatingZones: { $in: zoneIds }, status: 'ACTIVE', isOnline: true }) : 0,
          QuickOrder.countDocuments({ 'deliveryAddress.city': cityRegex, 'deliveryAddress.state': stateRegex, createdAt: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) } }),
          QuickOrder.countDocuments({ 'deliveryAddress.city': cityRegex, 'deliveryAddress.state': stateRegex, dispatchStatus: { $in: ['UNASSIGNED_QUEUE', 'FAILED_RETURN_TO_STORE'] } }),
          Store.find({ 'address.city': cityRegex, 'address.state': stateRegex }).select('location cityZone').populate('cityZone', 'city state isActive geofencePolygon center radiusKm').lean(),
        ]);
        const gpsValidationErrors = cityStores.filter((store) => !hasValidGeoPoint(store.location)).length;
        const zoneCoverageIssues = cityStores.filter((store) => !store.cityZone?.isActive || cityKey(store.cityZone.city, store.cityZone.state) !== cityKey(city.city, city.state) || !zoneContainsCoordinates(store.cityZone, store.location?.coordinates)).length;
        return { ...city, metrics: { activeStores, pendingStores, activeZones, onlinePartners, todayOrders, failedAttempts, gpsValidationErrors, zoneCoverageIssues } };
      }));
      return sendSuccess(res, { data });
    }

    const body = req.body || {};
    const existingCity = req.method === 'PATCH' ? await CityLaunch.findById(req.params.cityId).lean() : null;
    if (req.method === 'PATCH' && !existingCity) return sendError(res, { status: 404, message: 'Quick Commerce city not found.', code: 'CITY_NOT_FOUND' });
    const city = String(body.city ?? existingCity?.city ?? '').trim();
    const state = String(body.state ?? existingCity?.state ?? '').trim();
    if (existingCity && ((body.city !== undefined && cityKey(city, state) !== cityKey(existingCity.city, existingCity.state)) || (body.state !== undefined && cityKey(city, state) !== cityKey(existingCity.city, existingCity.state)))) {
      return sendError(res, { status: 409, message: 'City and state identify existing stores and service zones. Create a new city entry or update its service settings without renaming it.', code: 'CITY_IDENTITY_IMMUTABLE' });
    }
    if (city.length < 2 || state.length < 2) {
      return sendError(res, { status: 400, message: 'City and state are required.', code: 'CITY_AND_STATE_REQUIRED' });
    }
    if (body.maxDeliveryRadiusKm !== undefined && (!Number.isFinite(Number(body.maxDeliveryRadiusKm)) || Number(body.maxDeliveryRadiusKm) < 1 || Number(body.maxDeliveryRadiusKm) > 50)) {
      return sendError(res, { status: 400, message: 'Maximum delivery radius must be between 1 and 50 km.', code: 'INVALID_CITY_RADIUS' });
    }
    if (body.boundary && !isValidPolygonGeometry(body.boundary)) {
      return sendError(res, { status: 400, message: 'City boundary must be a valid closed GeoJSON Polygon or MultiPolygon.', code: 'INVALID_CITY_BOUNDARY' });
    }
    const cityCode = cityKey(city, state);
    if (req.method === 'POST') {
      const exists = await CityLaunch.findOne({ cityKey: cityCode });
      if (exists) return sendError(res, { status: 409, message: 'A Quick Commerce city with this city and state already exists.', code: 'CITY_ALREADY_EXISTS' });
      const launch = await CityLaunch.create({
        city, state, cityKey: cityCode,
        ...(body.isQuickCommerceActive !== undefined ? { isQuickCommerceActive: body.isQuickCommerceActive } : {}),
        ...(body.maxDeliveryRadiusKm !== undefined ? { maxDeliveryRadiusKm: Number(body.maxDeliveryRadiusKm) } : {}),
        ...(body.minOrderValue !== undefined ? { minOrderValue: Number(body.minOrderValue) } : {}),
        ...(body.pricingRules ? { pricingRules: body.pricingRules } : {}),
        ...(body.boundary ? { boundary: body.boundary } : {}),
      });
      invalidateConfigCaches().catch(() => {});
      invalidateCatalogCaches().catch(() => {});
      return sendSuccess(res, { status: 201, message: 'Quick Commerce city configured', data: launch });
    }

    const allowed = ['city', 'state', 'isQuickCommerceActive', 'maxDeliveryRadiusKm', 'minOrderValue', 'pricingRules', 'boundary'];
    const update = Object.fromEntries(allowed.filter((key) => body[key] !== undefined).map((key) => [key, body[key]]));
    update.cityKey = cityCode;
    const collision = await CityLaunch.findOne({ cityKey: cityCode, _id: { $ne: req.params.cityId } }).lean();
    if (collision) return sendError(res, { status: 409, message: 'Another city already uses this city and state.', code: 'CITY_ALREADY_EXISTS' });
    const launch = await CityLaunch.findByIdAndUpdate(req.params.cityId, { $set: update }, { new: true, runValidators: true });
    if (!launch) return sendError(res, { status: 404, message: 'Quick Commerce city not found.', code: 'CITY_NOT_FOUND' });
    invalidateConfigCaches().catch(() => {});
    invalidateCatalogCaches().catch(() => {});
    return sendSuccess(res, { message: 'City Quick Commerce settings updated', data: launch });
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
    const existingZone = req.method === 'PATCH' ? await CityZone.findById(req.params.zoneId).lean() : null;
    if (req.method === 'PATCH' && !existingZone) return sendError(res, { status: 404, message: 'Service zone not found.', code: 'ZONE_NOT_FOUND' });
    const zoneInput = { ...(existingZone || {}), ...req.body };
    const centerCoords = zoneInput.center?.coordinates;
    if (!Array.isArray(centerCoords) || centerCoords.length !== 2 || !isValidCoordinatePair(centerCoords[1], centerCoords[0])) {
      return sendError(res, { status: 400, message: 'Zone center needs real [longitude, latitude] coordinates.', code: 'INVALID_ZONE_CENTER' });
    }
    const polygon = zoneInput.geofencePolygon;
    if (polygon?.type && !isValidPolygonGeometry(polygon)) return sendError(res, { status: 400, message: 'Zone must contain a valid closed GeoJSON Polygon or MultiPolygon.', code: 'INVALID_ZONE_POLYGON' });
    if (!polygon?.type && (!Number.isFinite(Number(zoneInput.radiusKm ?? 10)) || Number(zoneInput.radiusKm ?? 10) <= 0 || Number(zoneInput.radiusKm ?? 10) > 50)) {
      return sendError(res, { status: 400, message: 'Set a positive zone radius or a valid geofence polygon.', code: 'INVALID_ZONE_RADIUS' });
    }
    if (!zoneInput.city || !zoneInput.state || !zoneInput.zoneName || !zoneInput.zoneCode) return sendError(res, { status: 400, message: 'City, state, zone name, and zone code are required.', code: 'ZONE_FIELDS_REQUIRED' });
    const zone = req.method === 'PATCH'
      ? await CityZone.findByIdAndUpdate(req.params.zoneId, { $set: req.body }, { new: true, runValidators: true })
      : await CityZone.findOneAndUpdate(
          { zoneCode: zoneInput.zoneCode.toUpperCase() },
          { $set: zoneInput },
          { new: true, upsert: true, runValidators: true }
        );
    invalidateConfigCaches().catch(() => {});
    invalidateCatalogCaches().catch(() => {});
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
    if (user.role === 'SELLER') invalidateCatalogCaches().catch(() => {});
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
  getLocationMonitoring,
  getOverview,
  listSellers,
  updateSellerStatus,
  reviewSellerApplication,
  assignStoreServiceZone,
  getSellerApplicationDocument,
  getStoreInventoryForAdmin,
  listDeliveryPartners,
  getDeliveryPartnerDocument,
  updateDeliveryPartnerStatus,
  listAllOrders,
  manageCities,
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
