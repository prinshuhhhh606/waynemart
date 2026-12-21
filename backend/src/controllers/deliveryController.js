const crypto = require('crypto');
const path = require('path');
const DeliveryPartner = require('../models/DeliveryPartner');
const DeliveryAssignment = require('../models/DeliveryAssignment');
const QuickOrder = require('../models/QuickOrder');
const FleetVehicle = require('../models/FleetVehicle');
const Settlement = require('../models/Settlement');
const User = require('../models/User');
const { sendSuccess, sendError, presentOrderForRole } = require('../views/apiResponseView');
const { respondToAssignment, isPartnerKycEligible, hasVerifiedDeliveryKyc } = require('../services/dispatchService');
const env = require('../config/env');
const { privateDeliveryUploadsDir } = require('../middleware/upload');
const { createLedgerEntry } = require('../services/paymentService');
const { sendNotification } = require('../services/notificationService');
const { emitDomainEvent, recordAudit } = require('../services/auditService');
const { isValidCoordinates, updateOrderTrackingTelemetry } = require('../services/trackingService');
const { parseOptionalCoordinates, hasValidGeoPoint } = require('../services/addressValidationService');
const { haversineDistanceKm } = require('../services/pricingService');

function sha256(val) {
  return crypto.createHash('sha256').update(String(val)).digest('hex');
}

let ioInstance = null;
function setDeliverySocketIo(io) {
  ioInstance = io;
}

const DELIVERY_DOCUMENT_FIELDS = {
  governmentId: 'governmentIdUrl',
  drivingLicence: 'drivingLicenceUrl',
  vehicleRegistration: 'vehicleRegistrationUrl',
  vehicleInsurance: 'vehicleInsuranceUrl',
};

async function submitDeliveryDocuments(req, res, next) {
  try {
    const partner = req.deliveryPartner;
    const files = req.files || {};
    const uploaded = Object.entries(DELIVERY_DOCUMENT_FIELDS).filter(([field]) => files[field]?.[0]);
    if (!uploaded.length) return sendError(res, { status: 400, message: 'Choose at least one KYC or vehicle document to upload.', code: 'DOCUMENT_REQUIRED' });
    for (const [field, schemaField] of uploaded) {
      partner.documents[schemaField] = files[field][0].filename;
      const expiryField = `${field}ExpiryDate`;
      if (req.body[expiryField]) partner.documents[expiryField] = new Date(req.body[expiryField]);
    }
    partner.documents.verified = false;
    partner.documents.verificationStatus = 'PENDING';
    partner.documents.rejectionReason = '';
    partner.status = 'PENDING_VERIFICATION';
    partner.isOnline = false;
    await partner.save();
    return sendSuccess(res, { message: 'Documents uploaded securely and sent to Admin for verification.', data: { verificationStatus: partner.documents.verificationStatus, status: partner.status } });
  } catch (err) {
    return next(err);
  }
}

async function getDeliveryDocument(req, res, next) {
  try {
    const schemaField = DELIVERY_DOCUMENT_FIELDS[req.params.documentType];
    if (!schemaField) return sendError(res, { status: 400, message: 'Unknown delivery document type.', code: 'INVALID_DOCUMENT_TYPE' });
    const partner = req.deliveryPartner;
    const storedFilename = partner.documents?.[schemaField];
    if (!storedFilename || path.basename(storedFilename) !== storedFilename) return sendError(res, { status: 404, message: 'Document not found.', code: 'DOCUMENT_NOT_FOUND' });
    const filename = storedFilename;
    return res.sendFile(path.join(privateDeliveryUploadsDir, filename), (err) => { if (err && !res.headersSent) next(err); });
  } catch (err) {
    return next(err);
  }
}

async function getDeliveryHistory(req, res, next) {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const filter = { deliveryPartner: req.deliveryPartner._id };
    const status = String(req.query.status || 'ALL').toUpperCase();
    if (status !== 'ALL') {
      if (!['DELIVERED', 'CANCELLED'].includes(status)) return sendError(res, { status: 400, message: 'History status must be DELIVERED, CANCELLED or ALL.', code: 'INVALID_HISTORY_STATUS' });
      filter.status = status;
    } else filter.status = { $in: ['DELIVERED', 'CANCELLED'] };
    if (req.query.search) filter.orderNumber = { $regex: String(req.query.search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    if (req.query.from || req.query.to) {
      filter.createdAt = {};
      if (req.query.from) filter.createdAt.$gte = new Date(req.query.from);
      if (req.query.to) filter.createdAt.$lte = new Date(req.query.to);
    }
    const [total, orders] = await Promise.all([
      QuickOrder.countDocuments(filter),
      QuickOrder.find(filter)
        .select('orderNumber status store deliveryAddress.line1 deliveryAddress.city deliveryAddress.location priceSnapshot.deliveryFeeEarning deliveredAt updatedAt createdAt timeline')
        .populate('store', 'name address')
        .sort({ deliveredAt: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);
    return sendSuccess(res, { data: { items: orders.map((order) => presentOrderForRole(order, 'DELIVERY_PARTNER')), page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (err) {
    return next(err);
  }
}

async function registerDeliveryPartner(req, res, next) {
  try {
    const existing = await DeliveryPartner.findOne({ user: req.user._id });
    if (existing) {
      return sendError(res, { status: 409, message: 'Delivery profile already exists', code: 'PARTNER_EXISTS' });
    }

    const {
      fullName,
      phone,
      email,
      profilePhoto = '',
      governmentIdType = 'AADHAAR',
      governmentIdNumber = '',
      drivingLicenceNumber = '',
      vehicleType = 'BIKE',
      vehicleNumber,
      bankDetails = {},
      lat,
      lng,
    } = req.body;
    const initialCoords = parseOptionalCoordinates(lat, lng);

    const acct = bankDetails.accountNumber || '';
    const partner = await DeliveryPartner.create({
      user: req.user._id,
      fullName: fullName || req.user.name,
      phone: phone || req.user.phone || '9999999999',
      email: email || req.user.email,
      profilePhoto,
      documents: {
        governmentIdType,
        governmentIdNumberMasked: governmentIdNumber ? `XXXX${governmentIdNumber.slice(-4)}` : 'XXXX1234',
        drivingLicenceNumber,
        verified: false,
      },
      vehicleType,
      vehicleNumber: vehicleNumber || `KA01SW${Math.floor(1000 + Math.random() * 9000)}`,
      bankDetails: {
        accountHolder: bankDetails.accountHolder || req.user.name,
        accountNumberMasked: acct.length > 4 ? `XXXX${acct.slice(-4)}` : 'XXXX0000',
        ifscCode: bankDetails.ifscCode || '',
        upiId: bankDetails.upiId || '',
      },
      ...(initialCoords
        ? {
            currentLocation: { type: 'Point', coordinates: initialCoords },
            locationUpdatedAt: new Date(),
            gpsPermissionGranted: true,
          }
        : {}),
      status: 'PENDING_VERIFICATION',
    });

    await FleetVehicle.findOneAndUpdate(
      { vehicleNumber: partner.vehicleNumber },
      {
        $setOnInsert: {
          vehicleNumber: partner.vehicleNumber,
          vehicleType: partner.vehicleType,
          assignedPartner: partner._id,
          ownershipType: 'PARTNER_OWNED',
        },
      },
      { upsert: true }
    );

    if (req.user.role === 'CUSTOMER') {
      await User.findByIdAndUpdate(req.user._id, { role: 'DELIVERY_PARTNER' });
    }

    await recordAudit({
      actor: req.user._id,
      actorRole: 'DELIVERY_PARTNER',
      action: 'DELIVERY_PARTNER_REGISTERED',
      resourceType: 'DeliveryPartner',
      resourceId: partner._id,
    });

    return sendSuccess(res, {
      status: 201,
      message: 'Delivery partner registration submitted for verification',
      data: partner,
    });
  } catch (err) {
    return next(err);
  }
}

async function getDeliveryDashboard(req, res, next) {
  try {
    const partner = req.deliveryPartner;
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const weekStart = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [offeredAssignments, activeOrders, historyOrders, settlements, todaySummary, weekSummary] = await Promise.all([
      DeliveryAssignment.find({
        currentCandidate: partner._id,
        status: 'OFFERED',
        currentOfferExpiresAt: { $gt: new Date() },
      })
        .select({
          dispatchCode: 1,
          order: 1,
          store: 1,
          currentOfferExpiresAt: 1,
          kycTestModeActive: 1,
          attempts: { $slice: -1 },
        })
        .populate({
          path: 'order',
          select: 'orderNumber priceSnapshot.deliveryFeeEarning priceSnapshot.deliveryFee deliveryAddress createdAt preferredVehicleType estimatedMinutes',
        })
        .populate('store', 'name address location')
        .lean(),
      QuickOrder.find({
        deliveryPartner: partner._id,
        status: { $in: ['READY_FOR_PICKUP', 'PICKED_UP', 'OUT_FOR_DELIVERY'] },
      })
        .select(
          'orderNumber status priceSnapshot.grandTotal priceSnapshot.deliveryFeeEarning deliveryAddress.line1 deliveryAddress.city deliveryAddress.location deliveryAddress.phone deliveryAddress.contactlessDelivery store paymentMethod trackingMeta.trackingPhase createdAt'
        )
        .populate('store', 'name address location phone')
        .sort({ createdAt: -1 })
        .lean(),
      QuickOrder.find({
        deliveryPartner: partner._id,
        status: { $in: ['DELIVERED', 'CANCELLED'] },
      })
        .select(
          'orderNumber status store deliveryAddress.line1 priceSnapshot.deliveryFeeEarning deliveredAt updatedAt createdAt'
        )
        .populate('store', 'name address')
        .sort({ deliveredAt: -1, createdAt: -1 })
        .limit(40)
        .lean(),
      Settlement.find({ deliveryPartner: partner._id }).sort({ createdAt: -1 }).limit(10).lean(),
      QuickOrder.aggregate([
        { $match: { deliveryPartner: partner._id, status: 'DELIVERED', deliveredAt: { $gte: todayStart } } },
        { $group: { _id: null, count: { $sum: 1 }, earnings: { $sum: '$priceSnapshot.deliveryFeeEarning' } } },
      ]),
      QuickOrder.aggregate([
        { $match: { deliveryPartner: partner._id, status: 'DELIVERED', deliveredAt: { $gte: weekStart } } },
        { $group: { _id: null, count: { $sum: 1 }, earnings: { $sum: '$priceSnapshot.deliveryFeeEarning' } } },
      ]),
    ]);
    const todayTotals = todaySummary[0] || { count: 0, earnings: 0 };
    const weekTotals = weekSummary[0] || { count: 0, earnings: 0 };

    return sendSuccess(res, {
      data: {
        partner,
        runtime: {
          deliveryTestMode: env.deliveryTestMode,
          kycVerified: hasVerifiedDeliveryKyc(partner),
          kycTestModeBypass: Boolean(env.deliveryTestMode && partner.status === 'ACTIVE' && !hasVerifiedDeliveryKyc(partner)),
          gpsAccuracyThresholdMeters: env.deliveryGpsAccuracyThresholdMeters,
          gpsGracePeriodMs: env.deliveryGpsGracePeriodMs,
          nodeEnv: env.nodeEnv,
        },
        kpis: {
          isOnline: partner.isOnline,
          availableRequests: offeredAssignments.length,
          activeDeliveries: activeOrders.length,
          todayDeliveries: todayTotals.count,
          cancelledDeliveries: partner.metrics.cancelledCount || 0,
          averageDeliveryMinutes: partner.metrics.avgDeliveryMinutes || 0,
          customerRating: partner.metrics.ratingAverage || 0,
          customerRatingCount: partner.metrics.ratingCount || 0,
          completedDeliveries: partner.metrics.completedDeliveries,
          todayEarnings: Number(Number(todayTotals.earnings).toFixed(2)),
          weeklyEarnings: Number(Number(weekTotals.earnings).toFixed(2)),
          weeklyDeliveries: weekTotals.count,
          totalEarnings: partner.totalEarnings || 0,
          walletBalance: partner.walletBalance,
          codCollectedPending: partner.codCollectedPending,
        },
        availableRequests: offeredAssignments,
        activeDeliveries: activeOrders.map((o) => presentOrderForRole(o, 'DELIVERY_PARTNER')),
        deliveryHistory: historyOrders.map((o) => presentOrderForRole(o, 'DELIVERY_PARTNER')),
        settlements,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function toggleOnlineAndHeartbeat(req, res, next) {
  try {
    const partner = req.deliveryPartner;
    const { isOnline, lat, lng, accuracy, heading, speedKmh, shiftSchedule, gpsPermissionGranted } = req.body;
    partner.lastHeartbeatAt = new Date();

    if (gpsPermissionGranted === false) {
      partner.gpsPermissionGranted = false;
      partner.isOnline = false;
      await partner.save();
      console.warn('[Delivery GPS]', JSON.stringify({
        partnerId: String(partner._id),
        latitude: partner.currentLocation?.coordinates?.[1] ?? null,
        longitude: partner.currentLocation?.coordinates?.[0] ?? null,
        accuracyMeters: partner.lastLocationAccuracy,
        gpsLastUpdatedAt: partner.locationUpdatedAt,
        isOnline: false,
        transitionReason: 'browser location permission denied; rider set offline',
      }));
      return sendSuccess(res, {
        message: 'GPS permission is blocked; partner set offline.',
        data: { isOnline: false, gpsPermissionGranted: false },
      });
    }

    const accuracyThreshold = env.deliveryGpsAccuracyThresholdMeters;
    const maxAcceptableGpsRangeMeters = Math.max(5000, accuracyThreshold);
    let gpsAccuracyDispatchEligible = true;
    let hasGpsAccuracyReading = false;
    let reportedAccuracy = null;
    if (lat !== undefined && lng !== undefined) {
      const candidateCoords = [Number(lng), Number(lat)];
      if (!isValidCoordinates(candidateCoords)) {
        return sendError(res, {
          status: 400,
          message: 'Invalid GPS coordinates received',
          code: 'INVALID_COORDINATES',
        });
      }
      const parsedAccuracy = accuracy === null || accuracy === '' ? NaN : Number(accuracy);
      if (!Number.isFinite(parsedAccuracy) || parsedAccuracy < 0 || parsedAccuracy > maxAcceptableGpsRangeMeters) {
        return sendError(res, { status: 400, message: 'GPS accuracy reading is invalid', code: 'INVALID_GPS_ACCURACY' });
      }
      reportedAccuracy = parsedAccuracy;
      gpsAccuracyDispatchEligible = parsedAccuracy <= accuracyThreshold;
      hasGpsAccuracyReading = true;
      if (heading !== undefined && (!Number.isFinite(Number(heading)) || Number(heading) < 0 || Number(heading) >= 360)) {
        return sendError(res, { status: 400, message: 'Invalid GPS heading', code: 'INVALID_HEADING' });
      }
      if (speedKmh !== undefined && (!Number.isFinite(Number(speedKmh)) || Number(speedKmh) < 0 || Number(speedKmh) > 250)) {
        return sendError(res, { status: 400, message: 'Invalid GPS speed', code: 'INVALID_SPEED' });
      }
      partner.gpsPermissionGranted = true;
      // A weak fix is telemetry only. Keep the last good fix so one bad sample
      // cannot erase a usable location or force an otherwise-online rider offline.
      if (gpsAccuracyDispatchEligible) {
        partner.currentLocation = { type: 'Point', coordinates: candidateCoords };
        partner.locationUpdatedAt = new Date();
        partner.lastLocationAccuracy = parsedAccuracy;
      }
      if (heading !== undefined) partner.heading = Number(heading);
      if (speedKmh !== undefined) partner.speedKmh = Number(speedKmh);
    }

    if (isOnline !== undefined) {
      if (isOnline && (partner.status !== 'ACTIVE' || !isPartnerKycEligible(partner))) {
        return sendError(res, {
          status: 403,
          message:
            partner.status !== 'ACTIVE'
              ? `Cannot go online while status is ${partner.status}`
              : 'Delivery partner verification is required before going online.',
          code: partner.status !== 'ACTIVE' ? 'PARTNER_NOT_ACTIVE' : 'PARTNER_NOT_VERIFIED',
        });
      }
      if (isOnline && gpsAccuracyDispatchEligible && !isValidCoordinates(partner.currentLocation?.coordinates)) {
        return sendError(res, {
          status: 400,
          message: 'Valid GPS coordinates are required before going online',
          code: 'INVALID_COORDINATES',
        });
      }
      if (isOnline && !hasGpsAccuracyReading) {
        return sendError(res, {
          status: 400,
          message: 'A fresh GPS fix with accuracy in meters is required to go online.',
          code: 'GPS_FIX_REQUIRED',
        });
      }
      if (isOnline === false) partner.isOnline = false;
      else if (gpsAccuracyDispatchEligible) partner.isOnline = true;
    }

    if (shiftSchedule) {
      partner.shiftSchedule = { ...partner.shiftSchedule, ...shiftSchedule };
    }

    await partner.save();
    console.info('[Delivery GPS]', JSON.stringify({
      partnerId: String(partner._id),
      latitude: lat === undefined ? partner.currentLocation?.coordinates?.[1] : Number(lat),
      longitude: lng === undefined ? partner.currentLocation?.coordinates?.[0] : Number(lng),
      accuracyMeters: reportedAccuracy ?? partner.lastLocationAccuracy,
      gpsLastUpdatedAt: partner.locationUpdatedAt,
      heartbeatAt: partner.lastHeartbeatAt,
      isOnline: partner.isOnline,
      transitionReason: gpsPermissionGranted === false ? 'permission denied' : !gpsAccuracyDispatchEligible ? `accuracy exceeds ${accuracyThreshold}m; retained previous good fix` : isOnline === false ? 'partner chose offline' : isOnline === true ? 'fresh verified GPS accepted' : 'heartbeat refresh',
    }));

    // Update live route, distances & ETA for every active order assigned to this rider
    if (partner.activeOrderIds?.length && isValidCoordinates(partner.currentLocation?.coordinates)) {
      const activeOrders = await QuickOrder.find({
        _id: { $in: partner.activeOrderIds },
        status: { $nin: ['DELIVERED', 'CANCELLED', 'REJECTED'] },
      }).populate('store', 'location name address prepTimeMinutes');

      for (const activeOrder of activeOrders) {
        await updateOrderTrackingTelemetry({
          order: activeOrder,
          riderCoords: partner.currentLocation.coordinates,
          updatedAt: partner.locationUpdatedAt,
        }).catch(() => {});
      }
    }

    if (ioInstance) {
      ioInstance.to('admin:ops').emit('fleet:location_update', {
        partnerId: partner._id,
        fullName: partner.fullName,
        status: partner.status,
        isOnline: partner.isOnline,
        kycVerified: hasVerifiedDeliveryKyc(partner),
        kycTestModeBypass: Boolean(env.deliveryTestMode && partner.status === 'ACTIVE' && !hasVerifiedDeliveryKyc(partner)),
        lastLocationAccuracy: partner.lastLocationAccuracy,
        coordinates: partner.currentLocation?.coordinates,
        updatedAt: partner.locationUpdatedAt,
      });
    }

    return sendSuccess(res, {
      message: !gpsAccuracyDispatchEligible
        ? `Improving GPS accuracy: current fix is ${reportedAccuracy} m; need ${accuracyThreshold} m or better. Previous verified location retained.`
        : 'Partner status & GPS updated',
      data: {
        isOnline: partner.isOnline,
        gpsDispatchEligible: gpsAccuracyDispatchEligible,
        reportedAccuracyMeters: reportedAccuracy,
        accuracyThresholdMeters: accuracyThreshold,
        deliveryTestMode: env.deliveryTestMode,
        kycTestModeBypass: Boolean(env.deliveryTestMode && partner.status === 'ACTIVE' && !hasVerifiedDeliveryKyc(partner)),
        currentLocation: partner.currentLocation,
        locationUpdatedAt: partner.locationUpdatedAt,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function ackAssignmentReceipt(req, res, next) {
  try {
    const now = new Date();
    const updated = await DeliveryAssignment.findOneAndUpdate(
      {
        _id: req.params.assignmentId,
        currentCandidate: req.deliveryPartner._id,
        status: 'OFFERED',
      },
      {
        $set: {
          requestReceivedResult: 'RECEIVED',
          requestReceivedAt: now,
        },
      },
      { new: true }
    );
    if (!updated) {
      return sendError(res, { status: 404, message: 'Active offer not found', code: 'OFFER_NOT_FOUND' });
    }
    if (updated.attempts?.length) {
      const lastAttempt = updated.attempts[updated.attempts.length - 1];
      if (String(lastAttempt.partner) === String(req.deliveryPartner._id) && lastAttempt.status === 'OFFERED') {
        lastAttempt.receivedAt = lastAttempt.receivedAt || now;
        await updated.save();
      }
    }
    if (ioInstance) {
      ioInstance.to('admin:ops').emit('dispatch:monitor_update', {
        assignmentId: updated._id,
        orderId: updated.order,
        requestReceivedResult: 'RECEIVED',
        requestReceivedAt: now,
      });
    }
    return sendSuccess(res, { message: 'Request receipt recorded', data: { assignmentId: updated._id, receivedAt: now } });
  } catch (err) {
    return next(err);
  }
}

async function respondAssignment(req, res, next) {
  try {
    const { decision, rejectionReason } = req.body;
    if (!['ACCEPT', 'REJECT'].includes(decision)) {
      return sendError(res, { status: 400, message: 'Decision must be ACCEPT or REJECT', code: 'INVALID_DECISION' });
    }
    const result = await respondToAssignment({
      assignmentId: req.params.assignmentId,
      partnerId: req.deliveryPartner._id,
      decision,
      rejectionReason,
    });
    return sendSuccess(res, {
      message: decision === 'ACCEPT' ? 'Delivery accepted! Navigate to store for pickup.' : 'Delivery offer rejected',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

async function markArrivedAtStore(req, res, next) {
  try {
    const partner = req.deliveryPartner;
    const order = await QuickOrder.findOne({
      _id: req.params.orderId,
      deliveryPartner: partner._id,
      status: 'READY_FOR_PICKUP',
    }).populate('store', 'location name owner status addressVerified');
    if (!order) {
      return sendError(res, { status: 404, message: 'Assigned pickup order not found', code: 'ORDER_NOT_FOUND' });
    }

    const storeCoords = order.store?.location?.coordinates;
    const riderCoords = partner.currentLocation?.coordinates;
    if (
      order.store?.status !== 'ACTIVE' ||
      !order.store.addressVerified ||
      !hasValidGeoPoint(order.store?.location) ||
      !isValidCoordinates(riderCoords) ||
      !partner.locationUpdatedAt ||
      Date.now() - new Date(partner.locationUpdatedAt).getTime() > 2 * 60 * 1000
    ) {
      return sendError(res, {
        status: 409,
        message: 'Verified store and live rider GPS coordinates are required',
        code: 'GPS_REQUIRED',
      });
    }
    if (haversineDistanceKm(storeCoords, riderCoords) > 0.25) {
      return sendError(res, {
        status: 409,
        message: 'Move within 250 metres of the store to mark arrival',
        code: 'RIDER_NOT_AT_STORE',
      });
    }

    if (order.trackingMeta?.trackingPhase === 'RIDER_ARRIVED_AT_SELLER') {
      return sendSuccess(res, { message: 'Arrival already recorded', data: { orderId: order._id } });
    }

    const arrivedAt = new Date();
    const updatedOrder = await QuickOrder.findOneAndUpdate(
      {
        _id: order._id,
        deliveryPartner: partner._id,
        status: 'READY_FOR_PICKUP',
        'trackingMeta.trackingPhase': { $ne: 'RIDER_ARRIVED_AT_SELLER' },
      },
      {
        $set: { 'trackingMeta.trackingPhase': 'RIDER_ARRIVED_AT_SELLER' },
        $push: {
          timeline: {
            status: 'RIDER_ARRIVED_AT_SELLER',
            note: `Delivery partner arrived at ${order.store.name}`,
            actorRole: 'DELIVERY_PARTNER',
            actorId: req.user._id,
            timestamp: arrivedAt,
          },
        },
      },
      { new: true }
    );
    if (!updatedOrder) {
      return sendError(res, {
        status: 409,
        message: 'Pickup state changed before arrival could be recorded',
        code: 'PICKUP_STATE_CHANGED',
      });
    }

    const payload = {
      orderId: updatedOrder._id,
      orderNumber: updatedOrder.orderNumber,
      status: updatedOrder.status,
      trackingPhase: 'RIDER_ARRIVED_AT_SELLER',
      arrivedAt,
    };
    if (ioInstance) {
      ioInstance.to(`order:${updatedOrder._id}`).emit('delivery:pickup:arrived', payload);
      ioInstance.to(`store:${order.store._id}`).emit('delivery:pickup:arrived', payload);
      ioInstance.to(`store:${order.store._id}`).emit('order:updated', payload);
    }
    sendNotification({
      recipientId: order.store.owner,
      eventType: 'RIDER_ARRIVED_AT_STORE',
      title: `Rider arrived for #${order.orderNumber}`,
      body: `The delivery partner has arrived at ${order.store.name} for pickup.`,
      metadata: { orderId: order._id },
    }).catch(() => {});

    return sendSuccess(res, { message: 'Store arrival recorded', data: payload });
  } catch (err) {
    return next(err);
  }
}

async function verifyPickup(req, res, next) {
  try {
    const { otp } = req.body;
    const order = await QuickOrder.findOne({ _id: req.params.orderId, deliveryPartner: req.deliveryPartner._id }).populate(
      'store',
      'location status addressVerified'
    );
    if (!order) {
      return sendError(res, { status: 404, message: 'Assigned order not found', code: 'ORDER_NOT_FOUND' });
    }
    if (['OUT_FOR_DELIVERY', 'DELIVERED'].includes(order.status)) {
      return sendError(res, { status: 409, message: 'Order pickup already verified', code: 'ALREADY_PICKED_UP' });
    }
    if (order.status !== 'READY_FOR_PICKUP') {
      return sendError(res, { status: 409, message: 'Order is not ready for pickup', code: 'INVALID_PICKUP_STATE' });
    }
    if (order.trackingMeta?.trackingPhase !== 'RIDER_ARRIVED_AT_SELLER') {
      return sendError(res, {
        status: 409,
        message: 'Mark arrival at the store before verifying pickup',
        code: 'RIDER_NOT_AT_STORE',
      });
    }
    if (
      order.store?.status !== 'ACTIVE' ||
      !order.store.addressVerified ||
      !hasValidGeoPoint(order.store.location) ||
      !isValidCoordinates(req.deliveryPartner.currentLocation?.coordinates) ||
      !req.deliveryPartner.locationUpdatedAt ||
      Date.now() - new Date(req.deliveryPartner.locationUpdatedAt).getTime() > 2 * 60 * 1000 ||
      haversineDistanceKm(order.store.location.coordinates, req.deliveryPartner.currentLocation.coordinates) > 0.25
    ) {
      return sendError(res, {
        status: 409,
        message: 'A fresh rider GPS fix within 250 metres of the verified store is required',
        code: 'RIDER_NOT_AT_STORE',
      });
    }
    if (!otp || !String(otp).trim()) {
      return sendError(res, { status: 400, message: 'Store pickup OTP is required', code: 'OTP_REQUIRED' });
    }

    const entered = String(otp).trim();
    const expectedHash = order.pickupOtpHash || (order.pickupOtp ? sha256(order.pickupOtp) : '');
    if (!expectedHash) {
      return sendError(res, {
        status: 409,
        message: 'Pickup OTP is not configured for this order',
        code: 'PICKUP_OTP_NOT_CONFIGURED',
      });
    }
    if (sha256(entered) !== expectedHash) {
      return sendError(res, { status: 400, message: 'Invalid pickup OTP', code: 'INVALID_PICKUP_OTP' });
    }

    order.status = 'OUT_FOR_DELIVERY';
    order.fulfilmentStage = 'HANDOVER_DONE';
    order.pickupVerifiedAt = new Date();
    if (!order.trackingMeta) order.trackingMeta = {};
    order.trackingMeta.trackingPhase = 'ON_THE_WAY';
    order.timeline.push({
      status: 'PICKED_UP',
      note: 'Order picked up from store & out for delivery',
      actorRole: 'DELIVERY_PARTNER',
      actorId: req.user._id,
    });
    await order.save();

    if (req.deliveryPartner.currentLocation?.coordinates) {
      await updateOrderTrackingTelemetry({
        order,
        riderCoords: req.deliveryPartner.currentLocation.coordinates,
      }).catch(() => {});
    }

    await emitDomainEvent({
      eventType: 'ORDER_PICKED_UP',
      aggregateType: 'QuickOrder',
      aggregateId: order._id,
      payload: { partnerId: req.deliveryPartner._id },
    });

    if (ioInstance) {
      const payload = {
        orderId: order._id,
        status: order.status,
        pickupVerifiedAt: order.pickupVerifiedAt,
        trackingMeta: order.trackingMeta,
      };
      ioInstance.to(`order:${order._id}`).emit('order:status_updated', payload);
      ioInstance.to(`order:${order._id}`).emit('ORDER_PICKED_UP', payload);
      ioInstance.to(`order:${order._id}`).emit('delivery:pickup:verified', payload);
      ioInstance.to(`store:${order.store}`).emit('order:updated', payload);
      ioInstance.to(`store:${order.store}`).emit('delivery:pickup:verified', payload);
    }

    sendNotification({
      recipientId: order.customer,
      eventType: 'OUT_FOR_DELIVERY',
      title: `Out for delivery: #${order.orderNumber}`,
      body: `${req.deliveryPartner.fullName} picked up your order and is on the way. Share Delivery OTP on arrival.`,
      metadata: { orderId: order._id },
    }).catch(() => {});

    return sendSuccess(res, {
      message: 'Pickup verified; order is now OUT_FOR_DELIVERY',
      data: presentOrderForRole(order, 'DELIVERY_PARTNER'),
    });
  } catch (err) {
    return next(err);
  }
}

async function confirmDelivery(req, res, next) {
  try {
    const { otp, deliveryProofImage = '', codCollected = false } = req.body;
    const partner = req.deliveryPartner;
    const order = await QuickOrder.findOne({ _id: req.params.orderId, deliveryPartner: partner._id });
    if (!order) {
      return sendError(res, { status: 404, message: 'Assigned order not found', code: 'ORDER_NOT_FOUND' });
    }
    if (order.status === 'DELIVERED') {
      return sendError(res, { status: 409, message: 'Order already delivered', code: 'ALREADY_DELIVERED' });
    }
    if (!['OUT_FOR_DELIVERY', 'PICKED_UP'].includes(order.status)) {
      return sendError(res, { status: 400, message: 'Order must be picked up before delivery', code: 'INVALID_STATE' });
    }

    const requiresOtp = !order.deliveryAddress?.contactlessDelivery;
    if (requiresOtp) {
      if ((order.deliveryOtpAttempts || 0) >= 5) {
        return sendError(res, {
          status: 429,
          message: 'Maximum OTP attempts reached. Customer must tap Resend OTP.',
          code: 'OTP_ATTEMPTS_EXCEEDED',
        });
      }
      if (order.deliveryOtpExpiresAt && Date.now() > new Date(order.deliveryOtpExpiresAt).getTime()) {
        return sendError(res, {
          status: 400,
          message: 'Delivery OTP expired. Ask customer to resend OTP.',
          code: 'OTP_EXPIRED',
        });
      }
      const entered = String(otp || '').trim();
      const expectedHash = order.deliveryOtpHash || (order.deliveryOtp ? sha256(order.deliveryOtp) : '');
      if (!entered || (expectedHash && sha256(entered) !== expectedHash)) {
        order.deliveryOtpAttempts = (order.deliveryOtpAttempts || 0) + 1;
        await order.save();
        return sendError(res, {
          status: 400,
          message: `Invalid customer delivery OTP (${5 - order.deliveryOtpAttempts} attempts left)`,
          code: 'INVALID_DELIVERY_OTP',
        });
      }
    }

    order.status = 'DELIVERED';
    order.deliveredAt = new Date();
    order.deliveryProofImage = deliveryProofImage;
    if (!order.trackingMeta) order.trackingMeta = {};
    order.trackingMeta.trackingPhase = 'DELIVERED';
    order.trackingMeta.riderToCustomerKm = 0;
    order.trackingMeta.riderToCustomerEtaMin = 0;
    if (order.paymentMethod === 'COD' && codCollected) {
      order.paymentStatus = 'COD_COLLECTED';
      partner.codCollectedPending += order.priceSnapshot.grandTotal;
      await createLedgerEntry({
        order: order._id,
        deliveryPartner: partner._id,
        entryType: 'COD_COLLECTION',
        direction: 'DEBIT',
        amount: order.priceSnapshot.grandTotal,
        description: `COD collected for ${order.orderNumber}`,
      });
    }

    order.timeline.push({
      status: 'DELIVERED',
      note: 'Order delivered cleanly to customer after OTP verification',
      actorRole: 'DELIVERY_PARTNER',
      actorId: req.user._id,
    });
    await order.save();

    const earning = order.priceSnapshot?.deliveryFeeEarning || 35;
    partner.activeOrderCount = Math.max(0, partner.activeOrderCount - 1);
    partner.activeOrderIds = (partner.activeOrderIds || []).filter((id) => String(id) !== String(order._id));
    partner.metrics.completedDeliveries += 1;
    partner.walletBalance += earning;
    partner.totalEarnings += earning;
    await partner.save();

    await DeliveryAssignment.findOneAndUpdate({ order: order._id }, { $set: { status: 'COMPLETED' } });

    await createLedgerEntry({
      order: order._id,
      deliveryPartner: partner._id,
      entryType: 'DELIVERY_EARNING',
      direction: 'CREDIT',
      amount: earning,
      description: `Delivery fee earned for ${order.orderNumber}`,
    });

    await emitDomainEvent({
      eventType: 'ORDER_DELIVERED',
      aggregateType: 'QuickOrder',
      aggregateId: order._id,
      payload: { partnerId: partner._id, earning },
    });

    if (ioInstance) {
      ioInstance.to(`order:${order._id}`).emit('order:status_updated', {
        orderId: order._id,
        status: 'DELIVERED',
        deliveredAt: order.deliveredAt,
      });
    }

    sendNotification({
      recipientId: order.customer,
      eventType: 'ORDER_DELIVERED',
      title: `Delivered: #${order.orderNumber}`,
      body: 'Your WayneMart order has arrived! Rate your store & delivery experience.',
      metadata: { orderId: order._id },
    }).catch(() => {});

    return sendSuccess(res, {
      message: `Delivery completed! ₹${earning} added to partner wallet.`,
      data: { order: presentOrderForRole(order, 'DELIVERY_PARTNER'), earning },
    });
  } catch (err) {
    return next(err);
  }
}

async function reportDeliveryIssue(req, res, next) {
  try {
    const { reason, notes = '', action = 'ISSUE' } = req.body;
    const partner = req.deliveryPartner;
    const order = await QuickOrder.findOne({ _id: req.params.orderId, deliveryPartner: partner._id });
    if (!order) return sendError(res, { status: 404, message: 'Order not found', code: 'ORDER_NOT_FOUND' });

    await DeliveryAssignment.findOneAndUpdate(
      { order: order._id },
      {
        $set: {
          status: action === 'RETURN_TO_STORE' ? 'RETURN_TO_STORE' : 'FAILED',
          issueReport: { reported: true, reason, notes, reportedAt: new Date() },
        },
      }
    );

    if (action === 'RETURN_TO_STORE') {
      order.dispatchStatus = 'FAILED_RETURN_TO_STORE';
      partner.activeOrderCount = Math.max(0, partner.activeOrderCount - 1);
      partner.activeOrderIds = (partner.activeOrderIds || []).filter((id) => String(id) !== String(order._id));
      await partner.save();
    }

    order.timeline.push({
      status: action === 'RETURN_TO_STORE' ? 'RETURN_TO_STORE' : 'DELIVERY_ISSUE',
      note: `${reason}: ${notes}`,
      actorRole: 'DELIVERY_PARTNER',
      actorId: req.user._id,
    });
    await order.save();

    return sendSuccess(res, { message: 'Delivery issue logged and escalated to Ops Admin', data: order });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  setDeliverySocketIo,
  registerDeliveryPartner,
  submitDeliveryDocuments,
  getDeliveryDocument,
  getDeliveryDashboard,
  getDeliveryHistory,
  toggleOnlineAndHeartbeat,
  ackAssignmentReceipt,
  respondAssignment,
  markArrivedAtStore,
  verifyPickup,
  confirmDelivery,
  reportDeliveryIssue,
};
