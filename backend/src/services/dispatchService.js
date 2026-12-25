const crypto = require('node:crypto');
const DeliveryPartner = require('../models/DeliveryPartner');
const DeliveryAssignment = require('../models/DeliveryAssignment');
const QuickOrder = require('../models/QuickOrder');
const Store = require('../models/Store');
const CityZone = require('../models/CityZone');
const User = require('../models/User');
const PlatformConfig = require('../models/PlatformConfig');
const env = require('../config/env');
const { haversineDistanceKm } = require('./pricingService');
const { isValidCoordinatePair, hasValidGeoPoint } = require('./addressValidationService');
const { scheduleDelayedJob, registerJobHandler } = require('./queueService');
const { sendNotification } = require('./notificationService');
const { emitDomainEvent } = require('./auditService');
const { isValidCoordinates, computeRouteStats, updateOrderTrackingTelemetry } = require('./trackingService');
const { runWithTransaction } = require('../config/db');
const { zoneContainsCoordinates } = require('./storeZoneService');
const { findCityLaunch, getStoreDeliveryCoverage } = require('./cityLaunchService');
const { classifyGpsAccuracy } = require('./gpsTelemetryHelper');

let ioInstance = null;
let dispatchRecoveryTimer = null;
let dispatchGeoIndexStatus = { status: 'NOT_CHECKED', name: null };
const DEFAULT_DISPATCH_RADIUS_KM = 10;

function hasVerifiedDeliveryKyc(partner) {
  return partner?.documents?.verified === true;
}

function isPartnerKycEligible(partner) {
  if (hasVerifiedDeliveryKyc(partner)) return true;
  return Boolean(env.deliveryTestMode && partner?.status === 'ACTIVE');
}

function buildOfferPayload({
  assignment,
  order,
  store,
  distanceKm,
  dropDistKm,
  estimatedPickupMin,
  roadDistanceKm,
  expiresAt,
  timeoutSeconds,
  kycTestModeBypass = false,
  offerId = '',
  dispatchRound = null,
}) {
  const deliveryAddress = order?.deliveryAddress
    ? {
        houseNumber: order.deliveryAddress.houseNumber,
        street: order.deliveryAddress.street,
        area: order.deliveryAddress.area,
        line1: order.deliveryAddress.line1,
        line2: order.deliveryAddress.line2,
        landmark: order.deliveryAddress.landmark,
        city: order.deliveryAddress.city,
        state: order.deliveryAddress.state,
        pincode: order.deliveryAddress.pincode,
        location: order.deliveryAddress.location,
      }
    : null;
  const earningEstimate = Number.isFinite(order?.priceSnapshot?.deliveryFeeEarning)
    ? order.priceSnapshot.deliveryFeeEarning
    : Number.isFinite(order?.priceSnapshot?.deliveryFee)
    ? order.priceSnapshot.deliveryFee
    : null;
  const estimatedDeliveryMin = Number.isFinite(order?.estimatedMinutes)
    ? order.estimatedMinutes
    : Number.isFinite(estimatedPickupMin)
    ? estimatedPickupMin + Math.max(4, Math.round((Number(dropDistKm) || 1) * 3))
    : null;
  const latestAttempt = assignment?.attempts?.[assignment.attempts.length - 1];
  const resolvedRound = Number(dispatchRound || assignment?.dispatchRound || latestAttempt?.round || 1);
  const resolvedOfferId = String(offerId || assignment?.currentOfferId || latestAttempt?.offerId || '');

  return {
    assignmentId: assignment?._id,
    dispatchId: assignment?.dispatchCode || String(assignment?._id || ''),
    offerId: resolvedOfferId,
    dispatchRound: resolvedRound,
    round: resolvedRound,
    orderId: order?._id,
    orderNumber: order?.orderNumber,
    storeName: store?.name,
    pickupAddress: store?.address,
    pickupCoordinates: store?.location?.coordinates || null,
    pickupArea: `${store?.address?.city || 'City'} (${store?.address?.pincode || ''})`,
    dropArea: `${order?.deliveryAddress?.city || 'City'} (${order?.deliveryAddress?.pincode || ''})`,
    deliveryAddress,
    distanceKm,
    pickupDistanceKm: distanceKm,
    deliveryDistanceKm: dropDistKm,
    vehicleRequirement: order?.preferredVehicleType || 'ANY',
    estimatedPickupMin,
    estimatedMinutes: estimatedDeliveryMin,
    roadDistanceKm,
    earningEstimate,
    deliveryFee: earningEstimate,
    kycTestModeBypass: Boolean(kycTestModeBypass),
    expiresAt,
    timeoutSeconds,
  };
}

function setDispatchSocketIo(io) {
  ioInstance = io;
}

function scoreCandidate({ distanceKm, partner }) {
  // Composite weighted score: lower distance (50%), lower workload (25%), higher reliability (25%),
  // with a subtle preference for GOOD (0-50m) over MODERATE (51-120m) accuracy.
  const distanceScore = Math.max(0, 100 - distanceKm * 10);
  const capacity = Number(partner.maxBatchCapacity) > 0 ? Number(partner.maxBatchCapacity) : 1;
  const freeCapacityRatio = Math.max(0, (capacity - Number(partner.activeOrderCount || 0)) / capacity);
  const workloadScore = Math.max(0, freeCapacityRatio * 100);
  const reliabilityScore = Number(partner.metrics?.reliabilityScore) || 0;
  const accBonus = Number.isFinite(Number(partner.lastLocationAccuracy)) && Number(partner.lastLocationAccuracy) <= 50 ? 2 : 0;
  return Number((distanceScore * 0.5 + workloadScore * 0.25 + reliabilityScore * 0.25 + accBonus).toFixed(2));
}

async function getDispatchSettings(city = '', state = '') {
  const cfg = await PlatformConfig.findOne({ key: 'GLOBAL' }).lean();
  if (city) await findCityLaunch(city, state);
  const cfgRadius = Number(cfg?.dispatchRadiusKm || DEFAULT_DISPATCH_RADIUS_KM);
  // Existing 10 KM pickup eligibility ceiling is preserved regardless of larger city radii.
  const maxRadiusKm = Math.min(DEFAULT_DISPATCH_RADIUS_KM, Math.max(1, cfgRadius));
  return {
    maxRadiusKm,
    timeoutSeconds: Number(cfg?.dispatchTimeoutSeconds || env.dispatchAcceptTimeoutSeconds || 25),
  };
}

function getStoreDispatchConfigurationError(store) {
  if (!store) return { code: 'STORE_NOT_FOUND', message: 'Store does not exist.' };
  if (store.status !== 'ACTIVE') return { code: 'STORE_INACTIVE', message: 'Store must be ACTIVE before dispatch can start.' };
  if (!hasValidGeoPoint(store.location)) return { code: 'STORE_GPS_NOT_VERIFIED', message: 'Store GPS is missing or invalid.' };
  if (!store.addressVerified) return { code: 'STORE_GPS_NOT_VERIFIED', message: 'Store GPS has not been approved by Admin.' };
  if (!store.cityZone) return { code: 'STORE_SERVICE_ZONE_NOT_CONFIGURED', message: 'No active delivery service zone is assigned.' };
  return null;
}

async function findEligibleCandidates({
  storeCoords,
  storeZoneId,
  radiusKm = DEFAULT_DISPATCH_RADIUS_KM,
  excludedPartnerIds = [],
  preferredVehicleType = 'ANY',
}) {
  if (!storeZoneId || !hasValidGeoPoint({ type: 'Point', coordinates: storeCoords })) return [];
  const strictRadiusKm = Number(radiusKm || DEFAULT_DISPATCH_RADIUS_KM);
  const freshnessCutoff = new Date(Date.now() - env.deliveryGpsGracePeriodMs);
  const accuracyLimitMeters = env.deliveryGpsAccuracyThresholdMeters;

  const vehicleFilter =
    preferredVehicleType && preferredVehicleType !== 'ANY'
      ? { $or: [{ vehicleType: preferredVehicleType }, { supportedVehicles: preferredVehicleType }] }
      : {};

  const kycFilter = env.deliveryTestMode ? {} : { 'documents.verified': true };

  const baseFilter = {
    status: 'ACTIVE',
    isOnline: true,
    ...kycFilter,
    gpsPermissionGranted: true,
    _id: { $nin: excludedPartnerIds },
    activeOrderCount: 0,
    activeOrderIds: { $size: 0 },
    ...(storeZoneId ? { operatingZones: storeZoneId } : {}),
    locationUpdatedAt: { $gte: freshnessCutoff },
    lastLocationAccuracy: { $lte: accuracyLimitMeters },
    ...vehicleFilter,
  };

  const partners = await DeliveryPartner.find({
    ...baseFilter,
    currentLocation: {
      $nearSphere: {
        $geometry: { type: 'Point', coordinates: storeCoords },
        $maxDistance: strictRadiusKm * 1000,
      },
    },
  })
    .select(
      'user fullName email status isOnline documents.verified vehicleType vehicleNumber maxBatchCapacity activeOrderCount metrics currentLocation locationUpdatedAt lastLocationAccuracy operatingZones gpsPermissionGranted'
    )
    .limit(12)
    .lean();

  return partners
    .filter(
      (partner) =>
        isPartnerKycEligible(partner) &&
        hasValidGeoPoint(partner.currentLocation) &&
        Number.isFinite(Number(partner.lastLocationAccuracy)) &&
        Number(partner.lastLocationAccuracy) <= accuracyLimitMeters
    )
    .map((partner) => {
      const distanceKm = haversineDistanceKm(storeCoords, partner.currentLocation?.coordinates);
      const score = scoreCandidate({ distanceKm, partner });
      return { partner, distanceKm, estimatedPickupMin: null, roadDistanceKm: null, score };
    })
    .filter((item) => item.distanceKm <= strictRadiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm || b.score - a.score);
}

async function evaluateAllPartnersForDiagnostic({
  storeCoords,
  storeZoneId,
  activeStoreZone,
  radiusKm = DEFAULT_DISPATCH_RADIUS_KM,
  excludedPartnerIds = [],
  preferredVehicleType = 'ANY',
  dropDistKm = null,
}) {
  const accuracyLimit = env.deliveryGpsAccuracyThresholdMeters;
  const freshnessCutoff = Date.now() - env.deliveryGpsGracePeriodMs;
  const excludedSet = new Set((excludedPartnerIds || []).map(String));
  const partners = await DeliveryPartner.find({})
    .select(
      'fullName email status isOnline gpsPermissionGranted documents.verified operatingZones vehicleType supportedVehicles currentLocation locationUpdatedAt lastLocationAccuracy activeOrderCount activeOrderIds'
    )
    .sort({ isOnline: -1, locationUpdatedAt: -1 })
    .limit(20)
    .lean();

  return partners.map((p) => {
    const reasons = [];
    const hasCoords = hasValidGeoPoint(p.currentLocation);
    const distanceToStoreKm =
      hasCoords && hasValidGeoPoint({ type: 'Point', coordinates: storeCoords })
        ? haversineDistanceKm(storeCoords, p.currentLocation.coordinates)
        : null;
    const acc = p.lastLocationAccuracy !== null && p.lastLocationAccuracy !== undefined ? Number(p.lastLocationAccuracy) : null;
    const kycVerified = hasVerifiedDeliveryKyc(p);
    const kycTestModeBypass = Boolean(env.deliveryTestMode && p.status === 'ACTIVE' && !kycVerified);
    const kycOk = kycVerified || kycTestModeBypass;
    const within10Km = distanceToStoreKm !== null && distanceToStoreKm <= radiusKm;
    const gpsFresh = Boolean(p.locationUpdatedAt && new Date(p.locationUpdatedAt).getTime() >= freshnessCutoff);

    if (p.status !== 'ACTIVE') reasons.push(`PARTNER_NOT_ACTIVE(${p.status})`);
    if (!kycOk) reasons.push('KYC_NOT_VERIFIED');
    if (!p.isOnline) reasons.push('PARTNER_OFFLINE');
    if (!p.gpsPermissionGranted) reasons.push('GPS_PERMISSION_DENIED');
    if (!hasCoords) reasons.push('GPS_COORDINATES_INVALID');
    if (!gpsFresh) reasons.push('GPS_STALE');
    if (acc === null || !Number.isFinite(acc) || acc > accuracyLimit) {
      reasons.push(`GPS_ACCURACY_TOO_LOW(${acc ?? 'none'}m>${accuracyLimit}m)`);
    }
    if (Number(p.activeOrderCount || 0) > 0 || (p.activeOrderIds?.length || 0) > 0) reasons.push('PARTNER_BUSY');
    if (!storeZoneId || !(p.operatingZones || []).some((z) => String(z) === String(storeZoneId))) {
      reasons.push('WRONG_OPERATING_ZONE');
    } else if (hasCoords && activeStoreZone && !zoneContainsCoordinates(activeStoreZone, p.currentLocation.coordinates)) {
      reasons.push('OUTSIDE_SERVICE_ZONE_BOUNDARY');
    }
    if (distanceToStoreKm !== null && !within10Km) {
      reasons.push(`OUTSIDE_${radiusKm}KM(${distanceToStoreKm.toFixed(2)}km)`);
    }
    if (
      preferredVehicleType &&
      preferredVehicleType !== 'ANY' &&
      p.vehicleType !== preferredVehicleType &&
      !(p.supportedVehicles || []).includes(preferredVehicleType)
    ) {
      reasons.push(`VEHICLE_MISMATCH(${p.vehicleType}!=${preferredVehicleType})`);
    }
    if (excludedSet.has(String(p._id))) reasons.push('ALREADY_ATTEMPTED_THIS_ROUND');

    return {
      partner: p._id,
      partnerName: p.fullName,
      partnerEmail: p.email,
      ...(hasCoords ? { partnerLocation: { type: 'Point', coordinates: p.currentLocation.coordinates } } : {}),
      distanceToStoreKm,
      storeToCustomerKm: dropDistKm,
      accuracyMeters: acc,
      gpsConfidence: acc !== null ? classifyGpsAccuracy(acc, accuracyLimit).confidence : 'UNKNOWN',
      gpsIsStale: !gpsFresh,
      isOnline: Boolean(p.isOnline),
      partnerStatus: p.status,
      kycVerified,
      kycTestModeBypass,
      within10Km,
      eligible: reasons.length === 0,
      rejectionReasons: reasons,
    };
  });
}

async function offerToNextCandidate(assignmentId) {
  // Acquire atomic lock on assignment so concurrent timers/responses never double-assign
  const assignment = await DeliveryAssignment.findOneAndUpdate(
    {
      _id: assignmentId,
      status: { $in: ['SEARCHING', 'OFFERED'] },
      $or: [
        { assignmentLock: false },
        { assignmentLock: { $exists: false } },
        { assignmentLockAt: { $lt: new Date(Date.now() - 60000) } },
      ],
    },
    { $set: { assignmentLock: true, assignmentLockAt: new Date() } },
    { new: true }
  );

  if (!assignment) return null;

  try {
    const order = await QuickOrder.findById(assignment.order).populate('store');
    if (!order || order.status !== 'READY_FOR_PICKUP') {
      assignment.status = 'FAILED';
      assignment.assignmentLock = false;
      assignment.assignmentLockAt = null;
      await assignment.save();
      return assignment;
    }

    const store = order.store || (await Store.findById(assignment.store));
    const rawStoreCoords = store?.location?.coordinates;
    const rawCustomerCoords =
      hasValidGeoPoint(order.deliveryAddress?.location) ? order.deliveryAddress.location.coordinates : null;
    const storeZoneId = store?.cityZone?._id || store?.cityZone;
    const activeStoreZone = storeZoneId
      ? await CityZone.findOne({ _id: storeZoneId, isActive: true }).lean()
      : null;
    const storeConfigError = getStoreDispatchConfigurationError(store);
    let cityCoverage = null;
    try { cityCoverage = await getStoreDeliveryCoverage(store); } catch { cityCoverage = null; }
    const hasStoreCoords = !storeConfigError && cityCoverage && zoneContainsCoordinates(activeStoreZone, rawStoreCoords);
    const dropDistKm =
      rawStoreCoords && rawCustomerCoords && hasValidGeoPoint({ type: 'Point', coordinates: rawStoreCoords })
        ? haversineDistanceKm(rawStoreCoords, rawCustomerCoords)
        : null;
    const dispatchRound = assignment.dispatchRound || 1;
    const excludedIds = assignment.attempts
      .filter((attempt) => (attempt.round || dispatchRound) === dispatchRound)
      .map((attempt) => attempt.partner);
    const { maxRadiusKm, timeoutSeconds } = await getDispatchSettings(store?.address?.city, store?.address?.state);

    const radius = maxRadiusKm;
    if (!assignment.dispatchCode) {
      assignment.dispatchCode = `DSP-${String(order.orderNumber || assignment._id).slice(-6)}-${String(assignment._id).slice(-4).toUpperCase()}`;
    }
    assignment.searchRadiusKm = maxRadiusKm;
    assignment.kycTestModeActive = Boolean(env.deliveryTestMode);
    assignment.gpsAccuracyThresholdMeters = env.deliveryGpsAccuracyThresholdMeters;
    assignment.lastEvaluatedAt = new Date();
    if (hasValidGeoPoint(store?.location)) {
      assignment.storeLocation = { type: 'Point', coordinates: rawStoreCoords };
    }
    if (rawCustomerCoords) {
      assignment.customerLocation = { type: 'Point', coordinates: rawCustomerCoords };
    }
    assignment.storeToCustomerKm = dropDistKm;

    let ranked = hasStoreCoords
      ? await findEligibleCandidates({
          storeCoords: rawStoreCoords,
          storeZoneId,
          radiusKm: radius,
          excludedPartnerIds: excludedIds,
          preferredVehicleType: order.preferredVehicleType || 'ANY',
        })
      : [];
    ranked = ranked.filter(({ partner }) => zoneContainsCoordinates(activeStoreZone, partner.currentLocation?.coordinates));

    const candidateChecks = await evaluateAllPartnersForDiagnostic({
      storeCoords: rawStoreCoords,
      storeZoneId,
      activeStoreZone,
      radiusKm: radius,
      excludedPartnerIds: excludedIds,
      preferredVehicleType: order.preferredVehicleType || 'ANY',
      dropDistKm,
    });
    assignment.candidateChecks = candidateChecks;

    if (!ranked.length || assignment.retryCount >= assignment.maxRetries) {
      const failureSummary = !hasStoreCoords
        ? storeConfigError?.message || 'Store GPS is outside its assigned active service zone, or Quick Commerce is paused in this city.'
        : assignment.retryCount >= assignment.maxRetries
        ? `Max dispatch retries (${assignment.maxRetries}) reached without partner acceptance.`
        : candidateChecks.length === 0
        ? 'No delivery partner profiles registered in the system.'
        : `No eligible ONLINE partner within ${maxRadiusKm} KM (${candidateChecks
            .slice(0, 4)
            .map((c) => `${c.partnerName}: ${c.rejectionReasons.join(', ')}`)
            .join('; ')}).`;

      assignment.status = 'UNASSIGNED_QUEUE';
      assignment.currentCandidate = null;
      assignment.currentOfferId = '';
      assignment.currentOfferExpiresAt = null;
      assignment.assignmentCreationResult = 'NO_ELIGIBLE_PARTNER';
      assignment.socketSendResult = 'NOT_SENT';
      assignment.socketRecipientCount = 0;
      assignment.requestReceivedResult = 'NOT_SENT';
      assignment.failureReason = failureSummary;
      assignment.assignmentLock = false;
      assignment.assignmentLockAt = null;
      await assignment.save();

      console.info('[Dispatch]', JSON.stringify({
        sellerId: store?.owner ? String(store.owner) : null,
        storeId: String(store?._id || assignment.store),
        orderId: String(order._id),
        dispatchRound,
        sellerGps: rawStoreCoords || null,
        searchRadiusKm: radius,
        totalRidersFound: candidateChecks.length,
        eligibleRidersCount: ranked.length,
        rejectedRiders: candidateChecks.slice(0, 10).map((c) => ({
          partnerId: String(c.partner),
          partnerName: c.partnerName,
          distanceToStoreKm: c.distanceToStoreKm,
          reasons: c.rejectionReasons,
        })),
        selectedPartnerId: null,
        assignmentId: String(assignment._id),
        offerId: null,
        socketRoom: null,
        socketSendResult: 'NOT_SENT',
        failureReason: failureSummary,
      }));

      order.dispatchStatus = 'UNASSIGNED_QUEUE';
      if (order.trackingMeta) order.trackingMeta.trackingPhase = 'RIDER_SEARCH_PENDING';
      order.timeline.push({
        status: 'DISPATCH_UNASSIGNED',
        note: failureSummary,
        actorRole: 'SYSTEM',
      });
      await order.save();

      if (store?.owner) {
        sendNotification({
          recipientId: store.owner,
          eventType: 'RIDER_SEARCH_PENDING',
          title: `No rider available right now (#${order.orderNumber})`,
          body: failureSummary,
          metadata: { orderId: order._id },
        }).catch(() => {});
      }

      // Notify Admin team
      const admins = await User.find({ role: { $in: ['ADMIN', 'SUPER_ADMIN', 'OPS_ADMIN', 'DELIVERY_ADMIN'] } }).select('_id');
      for (const adm of admins) {
        sendNotification({
          recipientId: adm._id,
          eventType: 'DISPATCH_UNASSIGNED_ALERT',
          title: `Unassigned Order #${order.orderNumber}`,
          body: failureSummary,
          metadata: { orderId: order._id, assignmentId: assignment._id },
        }).catch(() => {});
      }

      if (ioInstance) {
        ioInstance.to('admin:ops').emit('dispatch:unassigned', {
          assignmentId: assignment._id,
          orderId: order._id,
          orderNumber: order.orderNumber,
          storeName: store?.name,
          failureReason: failureSummary,
        });
        ioInstance.to('admin:ops').emit('dispatch:monitor_update', {
          assignmentId: assignment._id,
          orderId: order._id,
          status: 'UNASSIGNED_QUEUE',
          failureReason: failureSummary,
        });
        ioInstance.to(`store:${store?._id || assignment.store}`).emit('order:updated', {
          orderId: order._id,
          dispatchStatus: 'UNASSIGNED_QUEUE',
          failureReason: failureSummary,
          message: 'No Delivery Partner Available',
        });
      }
      return assignment;
    }

    const best = ranked[0];
    const pickupRoute = await computeRouteStats(best.partner.currentLocation.coordinates, rawStoreCoords).catch(() => null);
    best.estimatedPickupMin = pickupRoute?.etaMinutes ?? Math.max(2, Math.round(best.distanceKm * 2.5));
    best.roadDistanceKm = pickupRoute?.distanceKm ?? null;
    const expiresAt = new Date(Date.now() + timeoutSeconds * 1000);
    const kycBypassedForCandidate = Boolean(env.deliveryTestMode && !hasVerifiedDeliveryKyc(best.partner));
    const offerId = `off_r${dispatchRound}_${crypto.randomBytes(6).toString('hex')}`;

    const offerPayload = buildOfferPayload({
      assignment,
      order,
      store,
      distanceKm: best.distanceKm,
      dropDistKm,
      estimatedPickupMin: best.estimatedPickupMin,
      roadDistanceKm: best.roadDistanceKm,
      expiresAt,
      timeoutSeconds,
      kycTestModeBypass: kycBypassedForCandidate,
      offerId,
      dispatchRound,
    });

    const partnerRoom = `delivery:${best.partner._id}`;
    let socketSendResult = 'SOCKET_SERVER_UNAVAILABLE';
    let socketRecipientCount = 0;
    if (ioInstance) {
      const roomSockets = await ioInstance.in(partnerRoom).fetchSockets().catch(() => []);
      socketRecipientCount = roomSockets.length;
      socketSendResult = socketRecipientCount > 0 ? 'SENT' : 'NO_ACTIVE_SOCKET';
    }

    assignment.attempts.push({
      partner: best.partner._id,
      round: dispatchRound,
      offerId,
      distanceKm: best.distanceKm,
      deliveryDistanceKm: dropDistKm,
      score: best.score,
      estimatedPickupMin: best.estimatedPickupMin,
      roadDistanceKm: best.roadDistanceKm,
      status: 'OFFERED',
      offeredAt: new Date(),
      expiresAt,
      socketSendResult,
      socketRecipientCount,
    });
    assignment.status = 'OFFERED';
    assignment.currentCandidate = best.partner._id;
    assignment.currentOfferId = offerId;
    assignment.currentOfferExpiresAt = expiresAt;
    assignment.retryCount += 1;
    assignment.assignmentCreationResult = 'CREATED';
    assignment.socketSendResult = socketSendResult;
    assignment.socketRecipientCount = socketRecipientCount;
    assignment.requestReceivedResult = 'PENDING';
    assignment.requestReceivedAt = null;
    assignment.failureReason = '';
    assignment.assignmentLock = false;
    assignment.assignmentLockAt = null;
    await assignment.save();

    order.dispatchStatus = 'OFFERED';
    await order.save();

    if (ioInstance) {
      ioInstance.to(partnerRoom).emit('delivery:request:new', offerPayload);
      ioInstance.to(`store:${store?._id || assignment.store}`).emit('order:updated', {
        orderId: order._id,
        orderNumber: order.orderNumber,
        dispatchStatus: 'OFFERED',
        dispatchRound,
        offerId,
        currentOfferExpiresAt: expiresAt,
      });
    }

    console.info('[Dispatch]', JSON.stringify({
      sellerId: store?.owner ? String(store.owner) : null,
      storeId: String(store?._id || assignment.store),
      orderId: String(order._id),
      dispatchRound,
      sellerGps: rawStoreCoords || null,
      searchRadiusKm: radius,
      totalRidersFound: candidateChecks.length,
      eligibleRidersCount: ranked.length,
      rejectedRiders: candidateChecks.filter((c) => !c.eligible).slice(0, 10).map((c) => ({
        partnerId: String(c.partner),
        partnerName: c.partnerName,
        reasons: c.rejectionReasons,
      })),
      selectedPartnerId: String(best.partner._id),
      assignmentId: String(assignment._id),
      offerId,
      socketRoom: partnerRoom,
      socketSendResult,
      socketRecipientCount,
    }));

    if (ioInstance) {
      ioInstance.to('admin:ops').emit('dispatch:monitor_update', {
        assignmentId: assignment._id,
        orderId: order._id,
        status: 'OFFERED',
        socketSendResult,
        socketRecipientCount,
      });
    }

    await DeliveryPartner.findByIdAndUpdate(best.partner._id, { $inc: { 'metrics.offeredCount': 1 } });

    sendNotification({
      recipientId: best.partner.user,
      eventType: 'DELIVERY_OFFER',
      title: `New Delivery Offer #${order.orderNumber}`,
      body: `Pickup from ${store?.name} (${best.distanceKm} km away).`,
      metadata: { assignmentId: assignment._id, orderId: order._id },
    }).catch(() => {});

    const attemptId = assignment.attempts[assignment.attempts.length - 1]._id;
    await scheduleDelayedJob(
      'DISPATCH_OFFER_TIMEOUT',
      { assignmentId: String(assignment._id), attemptId: String(attemptId) },
      timeoutSeconds * 1000
    );

    return assignment;
  } catch (err) {
    assignment.assignmentLock = false;
    assignment.assignmentLockAt = null;
    await assignment.save().catch(() => {});
    throw err;
  }
}

async function initiateAutoDispatch(orderId) {
  const order = await QuickOrder.findById(orderId);
  if (!order) throw new Error('Order not found for dispatch');
  if (order.status !== 'READY_FOR_PICKUP') {
    const err = new Error('Order must be READY_FOR_PICKUP before dispatch can start');
    err.status = 409;
    err.code = 'ORDER_NOT_READY_FOR_PICKUP';
    throw err;
  }
  if (order.deliveryPartner) {
    return DeliveryAssignment.findOne({ order: orderId });
  }

  const store = await Store.findById(order.store).select('status addressVerified location cityZone address serviceRadiusKm').lean();
  const storeZoneId = store?.cityZone?._id || store?.cityZone;
  const activeStoreZone = storeZoneId
    ? await CityZone.findOne({ _id: storeZoneId, isActive: true }).lean()
    : null;
  let storeError = getStoreDispatchConfigurationError(store);
  let cityCoverage = null;
  try { cityCoverage = await getStoreDeliveryCoverage(store); } catch (coverageErr) {
    if (!storeError) {
      storeError = { code: coverageErr.code, message: coverageErr.message };
    }
  }
  if (storeError || !cityCoverage || !zoneContainsCoordinates(activeStoreZone, store?.location?.coordinates)) {
    const err = new Error(storeError?.message || 'Assigned active service zone does not contain the store GPS.');
    err.status = 409;
    err.code = storeError?.code || (activeStoreZone ? 'STORE_OUTSIDE_SERVICE_ZONE' : 'STORE_SERVICE_ZONE_NOT_CONFIGURED');
    throw err;
  }

  let assignment;
  const { maxRadiusKm } = await getDispatchSettings(store.address?.city, store.address?.state);
  try {
    assignment = await DeliveryAssignment.findOneAndUpdate(
      { order: order._id },
      {
        $setOnInsert: {
          order: order._id,
          store: order.store,
          status: 'SEARCHING',
          searchRadiusKm: maxRadiusKm,
          dispatchRound: 1,
        },
      },
      { new: true, upsert: true }
    );
  } catch (err) {
    if (err.code !== 11000) throw err;
    assignment = await DeliveryAssignment.findOne({ order: order._id });
    if (!assignment) throw err;
  }
  const lockIsFresh = assignment.assignmentLock && assignment.assignmentLockAt && Date.now() - new Date(assignment.assignmentLockAt).getTime() < 60000;
  const hasLiveUnexpiredOffer =
    assignment.status === 'OFFERED' &&
    assignment.currentOfferExpiresAt &&
    new Date(assignment.currentOfferExpiresAt).getTime() > Date.now();
  if (assignment.status === 'ASSIGNED' || hasLiveUnexpiredOffer || lockIsFresh) {
    return assignment;
  }
  if (assignment.status === 'OFFERED' || assignment.status === 'UNASSIGNED_QUEUE' || assignment.status === 'FAILED') {
    if (assignment.status === 'OFFERED' && assignment.attempts?.length) {
      const staleAttempt = assignment.attempts[assignment.attempts.length - 1];
      if (staleAttempt?.status === 'OFFERED') {
        staleAttempt.status = 'TIMED_OUT';
        staleAttempt.respondedAt = new Date();
      }
    }
    assignment.status = 'SEARCHING';
    assignment.currentCandidate = null;
    assignment.currentOfferId = '';
    assignment.currentOfferExpiresAt = null;
    assignment.retryCount = 0;
    assignment.dispatchRound = (assignment.dispatchRound || 1) + 1;
    await assignment.save();
  }

  order.dispatchStatus = 'SEARCHING';
  await order.save();

  return offerToNextCandidate(assignment._id);
}

async function respondToAssignment({ assignmentId, partnerId, decision, rejectionReason = '' }) {
  const assignment = await DeliveryAssignment.findById(assignmentId);
  if (!assignment) {
    const err = new Error('Active delivery offer not found for your account');
    err.status = 404;
    throw err;
  }

  // Idempotent repeat ACCEPT for the exact same already-assigned rider prevents double-tap 409/404 races.
  if (
    decision === 'ACCEPT' &&
    assignment.assignedPartner &&
    String(assignment.assignedPartner) === String(partnerId) &&
    ['ASSIGNED', 'COMPLETED'].includes(assignment.status)
  ) {
    const existingOrder = await QuickOrder.findById(assignment.order);
    return { assignment, order: existingOrder, alreadyAccepted: true };
  }

  if (String(assignment.currentCandidate || '') !== String(partnerId)) {
    if (assignment.status === 'ASSIGNED' && assignment.assignedPartner) {
      const err = new Error('Order Already Assigned to another rider');
      err.status = 409;
      err.code = 'ORDER_ALREADY_ASSIGNED';
      throw err;
    }
    const err = new Error('Active delivery offer not found for your account');
    err.status = 404;
    throw err;
  }

  const latestAttempt = assignment.attempts[assignment.attempts.length - 1];
  if (
    !latestAttempt ||
    String(latestAttempt.partner) !== String(partnerId) ||
    latestAttempt.status !== 'OFFERED' ||
    new Date(latestAttempt.expiresAt).getTime() <= Date.now()
  ) {
    const err = new Error('Delivery offer already expired or responded to');
    err.status = 409;
    err.code = 'OFFER_EXPIRED';
    throw err;
  }

  if (decision === 'ACCEPT') {
    let state = {
      session: null,
      assignmentLocked: false,
      partnerReserved: false,
      orderAssigned: false,
      orderId: null,
      partnerUserId: null,
      timelineNote: null,
    };
    let lockedAssignment;
    let partner;
    let order;
    try {
      ({ lockedAssignment, partner, order } = await runWithTransaction(async (session) => {
        state = {
          session,
          assignmentLocked: false,
          partnerReserved: false,
          orderAssigned: false,
          orderId: null,
          partnerUserId: null,
          timelineNote: null,
        };
        const options = { new: true, ...(session ? { session } : {}) };
        const locked = await DeliveryAssignment.findOneAndUpdate(
          {
            _id: assignmentId,
            currentCandidate: partnerId,
            status: 'OFFERED',
            assignedPartner: null,
            currentOfferExpiresAt: { $gt: new Date() },
          },
          {
            $set: {
              status: 'ASSIGNED',
              assignedPartner: partnerId,
              currentCandidate: null,
              currentOfferExpiresAt: null,
            },
          },
          options
        );

        if (!locked) {
          const err = new Error('Order Already Assigned or Offer Expired');
          err.status = 409;
          err.code = 'ORDER_ALREADY_ASSIGNED';
          throw err;
        }
        state.assignmentLocked = true;
        state.orderId = locked.order;

        const dispatchOrder = await QuickOrder.findById(locked.order).select('store preferredVehicleType cityLaunch serviceZone').session(session || null).lean();
        const store = dispatchOrder ? await Store.findById(dispatchOrder.store).select('location cityZone status addressVerified address serviceRadiusKm').session(session || null).lean() : null;
        const livePartner = await DeliveryPartner.findById(partnerId).select('currentLocation locationUpdatedAt lastLocationAccuracy status isOnline documents.verified gpsPermissionGranted operatingZones').session(session || null).lean();
        const zoneId = store?.cityZone?._id || store?.cityZone;
        const activeZone = zoneId ? await CityZone.findOne({ _id: zoneId, isActive: true }).session(session || null).lean() : null;
        let liveStoreCoverage = null;
        try { liveStoreCoverage = await getStoreDeliveryCoverage(store); } catch { liveStoreCoverage = null; }
        const gpsFresh = livePartner?.locationUpdatedAt && Date.now() - new Date(livePartner.locationUpdatedAt).getTime() <= env.deliveryGpsGracePeriodMs;
        const distanceKm = hasValidGeoPoint(store?.location) && hasValidGeoPoint(livePartner?.currentLocation)
          ? haversineDistanceKm(store.location.coordinates, livePartner.currentLocation.coordinates)
          : Infinity;
        const vehicleOk = !dispatchOrder?.preferredVehicleType || dispatchOrder.preferredVehicleType === 'ANY' ||
          await DeliveryPartner.exists({ _id: partnerId, $or: [{ vehicleType: dispatchOrder.preferredVehicleType }, { supportedVehicles: dispatchOrder.preferredVehicleType }] }).session(session || null);
        const gpsAccuracy = Number(livePartner?.lastLocationAccuracy);
        const { maxRadiusKm } = await getDispatchSettings(store?.address?.city, store?.address?.state);
        if (!dispatchOrder || !liveStoreCoverage || store?.status !== 'ACTIVE' || !store.addressVerified || !zoneContainsCoordinates(activeZone, store?.location?.coordinates) || !vehicleOk ||
            !zoneContainsCoordinates(activeZone, livePartner?.currentLocation?.coordinates) || livePartner?.status !== 'ACTIVE' || !livePartner.isOnline ||
            !isPartnerKycEligible(livePartner) || livePartner.gpsPermissionGranted !== true ||
            !gpsFresh || !Number.isFinite(gpsAccuracy) || gpsAccuracy > env.deliveryGpsAccuracyThresholdMeters || distanceKm > maxRadiusKm) {
          const err = new Error('Partner no longer meets live city service-zone and delivery-radius eligibility');
          err.status = 409;
          err.code = 'PARTNER_UNAVAILABLE';
          throw err;
        }

        const reservedPartner = await DeliveryPartner.findOneAndUpdate(
          {
            _id: partnerId,
            status: 'ACTIVE',
            isOnline: true,
            ...(env.deliveryTestMode ? {} : { 'documents.verified': true }),
            gpsPermissionGranted: true,
            activeOrderCount: 0,
            activeOrderIds: { $size: 0 },
            locationUpdatedAt: { $gte: new Date(Date.now() - env.deliveryGpsGracePeriodMs) },
            lastLocationAccuracy: { $lte: env.deliveryGpsAccuracyThresholdMeters },
            operatingZones: zoneId,
          },
          {
            $inc: { activeOrderCount: 1, 'metrics.acceptedCount': 1 },
            $addToSet: { activeOrderIds: locked.order },
          },
          options
        );

        if (!reservedPartner) {
          const err = new Error('Partner capacity full or inactive');
          err.status = 409;
          err.code = 'PARTNER_UNAVAILABLE';
          throw err;
        }
        state.partnerReserved = true;
        state.partnerUserId = reservedPartner.user;
        state.timelineNote = `Assigned to ${reservedPartner.fullName} (${reservedPartner.vehicleNumber})`;

        const assignedOrder = await QuickOrder.findOneAndUpdate(
          {
            _id: locked.order,
            status: 'READY_FOR_PICKUP',
            deliveryPartner: null,
          },
          {
            $set: {
              deliveryPartner: partnerId,
              dispatchStatus: 'ASSIGNED',
              'trackingMeta.trackingPhase': 'RIDER_HEADING_TO_SELLER',
            },
            $push: {
              timeline: {
                status: 'DELIVERY_ASSIGNED',
                  note: state.timelineNote,
                actorRole: 'DELIVERY_PARTNER',
                actorId: reservedPartner.user,
              },
            },
          },
          options
        ).populate('store', 'location name address prepTimeMinutes');

        if (!assignedOrder) {
          const err = new Error('Order is no longer eligible for delivery assignment');
          err.status = 409;
          err.code = 'ORDER_NOT_ASSIGNABLE';
          throw err;
        }
        state.orderAssigned = true;

        const acceptedAttempt = locked.attempts[locked.attempts.length - 1];
        if (acceptedAttempt) {
          acceptedAttempt.status = 'ACCEPTED';
          acceptedAttempt.respondedAt = new Date();
        }
        await locked.save(session ? { session } : undefined);
        return { lockedAssignment: locked, partner: reservedPartner, order: assignedOrder };
      }));
    } catch (err) {
      if (!state.session && state.orderAssigned) {
        await QuickOrder.findOneAndUpdate(
          {
            _id: state.orderId,
            deliveryPartner: partnerId,
            status: 'READY_FOR_PICKUP',
          },
          {
            $set: {
              deliveryPartner: null,
              dispatchStatus: 'SEARCHING',
              'trackingMeta.trackingPhase': 'RIDER_SEARCH_PENDING',
            },
            $pull: {
              timeline: {
                status: 'DELIVERY_ASSIGNED',
                actorId: state.partnerUserId,
                note: state.timelineNote,
              },
            },
          }
        );
      }
      if (!state.session && state.partnerReserved) {
        await DeliveryPartner.findOneAndUpdate(
          { _id: partnerId, activeOrderIds: state.orderId },
          {
            $inc: { activeOrderCount: -1 },
            $pull: { activeOrderIds: state.orderId },
          }
        );
      }
      if (state.assignmentLocked) {
        const terminalFailure = err.code === 'ORDER_NOT_ASSIGNABLE';
        const cleanedAssignment = await DeliveryAssignment.findOneAndUpdate(
          {
            _id: assignmentId,
            attempts: { $elemMatch: { partner: partnerId, status: 'OFFERED' } },
            $or: [
              { status: 'ASSIGNED', assignedPartner: partnerId },
              { status: 'OFFERED', currentCandidate: partnerId },
            ],
          },
          {
            $set: {
              status: terminalFailure ? 'FAILED' : 'SEARCHING',
              assignedPartner: null,
              currentCandidate: null,
              currentOfferExpiresAt: null,
              'attempts.$.status': 'CANCELLED',
              'attempts.$.respondedAt': new Date(),
            },
          },
          { new: true }
        );
        if (err.code === 'PARTNER_UNAVAILABLE' && cleanedAssignment) {
          await offerToNextCandidate(assignmentId);
        }
      }

      throw err;
    }

    if (ioInstance) {
      const assignedPayload = {
        orderId: order._id,
        orderNumber: order.orderNumber,
        partner: {
          id: partner._id,
          fullName: partner.fullName,
          phone: partner.phone,
          vehicleType: partner.vehicleType,
          vehicleNumber: partner.vehicleNumber,
          currentLocation: partner.currentLocation,
        },
        trackingMeta: order.trackingMeta,
      };
      ioInstance.to(`order:${order._id}`).emit('order:delivery_assigned', assignedPayload);
      ioInstance.to(`order:${order._id}`).emit('RIDER_ASSIGNED', assignedPayload);
      ioInstance.to(`order:${order._id}`).emit('delivery:request:accepted', assignedPayload);
      ioInstance.to(`order:${order._id}`).emit('delivery:rider:assigned', assignedPayload);
      ioInstance.to(`store:${order.store?._id || order.store}`).emit('order:updated', {
        orderId: order._id,
        dispatchStatus: 'ASSIGNED',
        trackingMeta: order.trackingMeta,
      });
      ioInstance.to(`store:${order.store?._id || order.store}`).emit('delivery:rider:assigned', assignedPayload);
    }

    if (partner.currentLocation?.coordinates) {
      updateOrderTrackingTelemetry({
        order,
        riderCoords: partner.currentLocation.coordinates,
        updatedAt: partner.locationUpdatedAt || new Date(),
      }).catch((err) => {
        console.error('[Dispatch] Initial tracking update failed:', err.message);
      });
    }

    await emitDomainEvent({
      eventType: 'DELIVERY_ASSIGNED',
      aggregateType: 'QuickOrder',
      aggregateId: order._id,
      payload: { partnerId: partner._id, partnerName: partner.fullName },
    });

    sendNotification({
      recipientId: order.customer,
      eventType: 'DELIVERY_PARTNER_ASSIGNED',
      title: `Delivery partner assigned for #${order.orderNumber}`,
      body: `${partner.fullName} is heading to the store to pick up your order.`,
      metadata: { orderId: order._id },
    }).catch(() => {});

    return { assignment: lockedAssignment, order };
  }

  // REJECT path
  const rejectedAssignment = await DeliveryAssignment.findOneAndUpdate(
    {
      _id: assignmentId,
      currentCandidate: partnerId,
      status: 'OFFERED',
      currentOfferExpiresAt: { $gt: new Date() },
      attempts: { $elemMatch: { _id: latestAttempt._id, status: 'OFFERED' } },
    },
    {
      $set: {
        status: 'SEARCHING',
        currentCandidate: null,
        currentOfferExpiresAt: null,
        'attempts.$.status': 'REJECTED',
        'attempts.$.rejectionReason': rejectionReason || 'Partner declined request',
        'attempts.$.respondedAt': new Date(),
      },
    },
    { new: true }
  );
  if (!rejectedAssignment) {
    const err = new Error('Delivery offer already expired or responded to');
    err.status = 409;
    throw err;
  }

  await DeliveryPartner.findByIdAndUpdate(partnerId, { $inc: { 'metrics.rejectedCount': 1 } });
  if (ioInstance) {
    ioInstance.to(`delivery:${partnerId}`).emit('delivery:request:rejected', {
      assignmentId: rejectedAssignment._id,
      orderId: rejectedAssignment.order,
      dispatchRound: rejectedAssignment.dispatchRound || latestAttempt?.round || 1,
      offerId: latestAttempt?.offerId || '',
      respondedAt: new Date(),
    });
    ioInstance.to(`store:${rejectedAssignment.store}`).emit('delivery:request:rejected', {
      assignmentId: rejectedAssignment._id,
      orderId: rejectedAssignment.order,
      status: 'SEARCHING',
      respondedAt: new Date(),
    });
  }
  await offerToNextCandidate(rejectedAssignment._id);

  return { assignment: rejectedAssignment, order: await QuickOrder.findById(rejectedAssignment.order) };
}

async function manualAssignPartner({ orderId, partnerId, adminUserId }) {
  const partner = await DeliveryPartner.findById(partnerId);
  const freshCutoff = new Date(Date.now() - env.deliveryGpsGracePeriodMs);
  if (!partner || partner.status !== 'ACTIVE' || !partner.isOnline || !isPartnerKycEligible(partner) || partner.gpsPermissionGranted !== true ||
      !hasValidGeoPoint(partner.currentLocation) || !partner.locationUpdatedAt || partner.locationUpdatedAt < freshCutoff ||
      !Number.isFinite(Number(partner.lastLocationAccuracy)) || Number(partner.lastLocationAccuracy) > env.deliveryGpsAccuracyThresholdMeters) {
    const err = new Error('Selected delivery partner must be verified (or active in test mode), online, and sharing fresh GPS');
    err.status = 400;
    err.code = 'PARTNER_UNAVAILABLE';
    throw err;
  }

  const order = await QuickOrder.findById(orderId);
  if (!order) {
    const err = new Error('Order not found');
    err.status = 404;
    throw err;
  }

  const store = await Store.findById(order.store).select('location cityZone status addressVerified address serviceRadiusKm').lean();
  if (!store || store.status !== 'ACTIVE' || !store.addressVerified) {
    const err = new Error('Store must be active and GPS-verified before rider assignment');
    err.status = 409;
    err.code = 'STORE_NOT_DISPATCHABLE';
    throw err;
  }
  const storeCoverage = await getStoreDeliveryCoverage(store);
  const zoneId = storeCoverage.zone?._id;
  const partnerCoordinates = partner.currentLocation?.coordinates;
  const distanceKm = haversineDistanceKm(store.location.coordinates, partnerCoordinates);
  const { maxRadiusKm } = await getDispatchSettings(store.address?.city, store.address?.state);
  if (!zoneContainsCoordinates(storeCoverage.zone, partnerCoordinates) || !partner.operatingZones?.some((id) => String(id) === String(zoneId)) || distanceKm > maxRadiusKm) {
    const err = new Error('Selected delivery partner is outside the store service zone or configured city radius');
    err.status = 409;
    err.code = 'PARTNER_OUTSIDE_SERVICE_AREA';
    throw err;
  }
  if (order.preferredVehicleType && order.preferredVehicleType !== 'ANY' && partner.vehicleType !== order.preferredVehicleType && !partner.supportedVehicles?.includes(order.preferredVehicleType)) {
    const err = new Error('Selected delivery partner does not support the required vehicle type');
    err.status = 409;
    err.code = 'PARTNER_VEHICLE_MISMATCH';
    throw err;
  }

  const alreadyAssignedToSelectedPartner = String(order.deliveryPartner || '') === String(partnerId);
  const reservedPartner = alreadyAssignedToSelectedPartner ? partner : await DeliveryPartner.findOneAndUpdate({
    _id: partnerId, status: 'ACTIVE', isOnline: true, ...(env.deliveryTestMode ? {} : { 'documents.verified': true }),
    gpsPermissionGranted: true, activeOrderCount: { $lt: 1 }, activeOrderIds: { $size: 0 },
    locationUpdatedAt: { $gte: freshCutoff }, lastLocationAccuracy: { $lte: env.deliveryGpsAccuracyThresholdMeters }, operatingZones: zoneId,
  }, {
    $inc: { activeOrderCount: 1 },
    $addToSet: { activeOrderIds: order._id },
  }, { new: true });
  if (!reservedPartner) {
    const err = new Error('Delivery partner became unavailable before assignment');
    err.status = 409;
    err.code = 'PARTNER_UNAVAILABLE';
    throw err;
  }

  if (order.deliveryPartner && !alreadyAssignedToSelectedPartner) {
    await DeliveryPartner.findByIdAndUpdate(order.deliveryPartner, {
      $inc: { activeOrderCount: -1 },
      $pull: { activeOrderIds: order._id },
    });
  }

  const assignment = await DeliveryAssignment.findOneAndUpdate(
    { order: order._id },
    {
      $setOnInsert: { store: order.store },
      $set: {
        assignedPartner: partner._id,
        status: 'ASSIGNED',
        currentCandidate: null,
        currentOfferExpiresAt: null,
        manualOverrideBy: adminUserId,
      },
    },
    { new: true, upsert: true }
  );

  order.deliveryPartner = partner._id;
  order.dispatchStatus = 'ASSIGNED';
  order.timeline.push({
    status: 'MANUAL_DISPATCH_ASSIGNED',
    note: `Admin assigned ${partner.fullName} (${partner.vehicleNumber})`,
    actorRole: 'ADMIN',
    actorId: adminUserId,
  });
  await order.save();
  await order.populate('store', 'location name address prepTimeMinutes');

  if (ioInstance) {
    const storeRoomId = order.store?._id || order.store;
    const assignedPayload = {
      orderId: order._id,
      orderNumber: order.orderNumber,
      partner: {
        id: partner._id,
        fullName: partner.fullName,
        phone: partner.phone,
        vehicleType: partner.vehicleType,
        vehicleNumber: partner.vehicleNumber,
        currentLocation: partner.currentLocation,
      },
      trackingMeta: order.trackingMeta,
    };
    ioInstance.to(`delivery:${partner._id}`).emit('dispatch:manual_assigned', { orderId: order._id, orderNumber: order.orderNumber });
    ioInstance.to(`order:${order._id}`).emit('order:delivery_assigned', assignedPayload);
    if (storeRoomId) {
      ioInstance.to(`store:${storeRoomId}`).emit('order:updated', {
        orderId: order._id,
        dispatchStatus: 'ASSIGNED',
        trackingMeta: order.trackingMeta,
      });
      ioInstance.to(`store:${storeRoomId}`).emit('delivery:rider:assigned', assignedPayload);
    }
  }

  if (partner.currentLocation?.coordinates) {
    updateOrderTrackingTelemetry({
      order,
      riderCoords: partner.currentLocation.coordinates,
      updatedAt: partner.locationUpdatedAt || new Date(),
    }).catch((err) => {
      console.error('[Dispatch] Manual assignment tracking update failed:', err.message);
    });
  }

  return { assignment, order };
}

async function expireDispatchOffer({ assignmentId, attemptId, force = false }) {
  const timedOutAt = new Date();
  const assignment = await DeliveryAssignment.findOneAndUpdate(
    {
      _id: assignmentId,
      status: 'OFFERED',
      currentOfferExpiresAt: force ? { $gt: timedOutAt } : { $lte: timedOutAt },
      attempts: { $elemMatch: { _id: attemptId, status: 'OFFERED' } },
    },
    {
      $set: {
        status: 'SEARCHING',
        currentCandidate: null,
        currentOfferExpiresAt: null,
        'attempts.$.status': force ? 'CANCELLED' : 'TIMED_OUT',
        'attempts.$.respondedAt': timedOutAt,
      },
    },
    { new: true }
  );
  if (!assignment) return;

  const attempt = assignment.attempts.id(attemptId);
  if (ioInstance) {
    ioInstance.to(`delivery:${attempt.partner}`).emit('delivery:request:expired', {
      assignmentId: assignment._id,
      orderId: assignment.order,
      dispatchRound: attempt.round || assignment.dispatchRound || 1,
      offerId: attempt.offerId || '',
      expiresAt: attempt.expiresAt,
      reason: force ? 'PARTNER_UNAVAILABLE' : 'OFFER_EXPIRED',
    });
    ioInstance.to(`store:${assignment.store}`).emit('order:updated', {
      orderId: assignment.order,
      dispatchStatus: 'SEARCHING',
    });
  }

  await offerToNextCandidate(assignment._id);
}

registerJobHandler('DISPATCH_OFFER_TIMEOUT', expireDispatchOffer);

let dispatchRecoveryRunning = false;
async function recoverDispatchOffers() {
  if (dispatchRecoveryRunning) return;
  dispatchRecoveryRunning = true;
  try {
    const now = new Date();
    const staleCutoff = new Date(now.getTime() - env.deliveryGpsGracePeriodMs);
    const staleRiders = await DeliveryPartner.updateMany(
      { isOnline: true, $or: [{ locationUpdatedAt: null }, { locationUpdatedAt: { $lt: staleCutoff } }] },
      { $set: { isOnline: false } }
    );
    if (staleRiders.modifiedCount) {
      console.warn('[Delivery GPS] Riders set offline after GPS grace period', JSON.stringify({
        count: staleRiders.modifiedCount,
        gracePeriodMs: env.deliveryGpsGracePeriodMs,
        transitionReason: 'GPS fix unavailable or stale beyond configured grace period',
      }));
    }
    const assignments = await DeliveryAssignment.find({
      $or: [
        { status: 'OFFERED' },
        { assignmentLock: true, assignmentLockAt: { $lt: new Date(now.getTime() - 60000) } },
      ],
    })
      .select('store order currentCandidate currentOfferExpiresAt attempts assignmentLock assignmentLockAt status')
      .populate(
        'currentCandidate',
        'status isOnline documents.verified gpsPermissionGranted locationUpdatedAt lastLocationAccuracy activeOrderCount activeOrderIds'
      )
      .sort({ currentOfferExpiresAt: 1 })
      .limit(100)
      .lean();

    await Promise.all(
      assignments.map(async (assignment) => {
        const attempt = assignment.attempts?.[assignment.attempts.length - 1];
        if (assignment.assignmentLock && assignment.assignmentLockAt && now - new Date(assignment.assignmentLockAt) >= 60000 && assignment.status !== 'OFFERED') {
          await DeliveryAssignment.updateOne({ _id: assignment._id, assignmentLockAt: assignment.assignmentLockAt }, { $set: { assignmentLock: false, assignmentLockAt: null } });
          await offerToNextCandidate(assignment._id);
          return;
        }
        if (!attempt || attempt.status !== 'OFFERED') return;
        const expired = !assignment.currentOfferExpiresAt || assignment.currentOfferExpiresAt <= now;
        const partner = assignment.currentCandidate;
        const locationIsFresh =
          partner?.locationUpdatedAt && now.getTime() - new Date(partner.locationUpdatedAt).getTime() <= env.deliveryGpsGracePeriodMs;
        const accuracyOk =
          Number.isFinite(Number(partner?.lastLocationAccuracy)) &&
          Number(partner.lastLocationAccuracy) <= env.deliveryGpsAccuracyThresholdMeters;
        const unavailable =
          !partner ||
          partner.status !== 'ACTIVE' ||
          !partner.isOnline ||
          !isPartnerKycEligible(partner) ||
          !partner.gpsPermissionGranted ||
          !locationIsFresh ||
          !accuracyOk ||
          partner.activeOrderCount !== 0 ||
          (partner.activeOrderIds?.length || 0) !== 0;

        if (expired || unavailable) {
          await expireDispatchOffer({
            assignmentId: assignment._id,
            attemptId: attempt._id,
            force: !expired,
          });
        }
      })
    );
  } finally {
    dispatchRecoveryRunning = false;
  }
}

function startDispatchRecovery() {
  if (dispatchRecoveryTimer) return;
  const run = () =>
    recoverDispatchOffers().catch((err) => {
      console.error('[Dispatch] Persistent offer recovery failed:', err.message);
    });
  run();
  dispatchRecoveryTimer = setInterval(run, env.dispatchRecoveryIntervalMs);
  if (typeof dispatchRecoveryTimer.unref === 'function') dispatchRecoveryTimer.unref();
}

function stopDispatchRecovery() {
  if (dispatchRecoveryTimer) clearInterval(dispatchRecoveryTimer);
  dispatchRecoveryTimer = null;
}

function getDispatchRuntimeStatus() {
  return {
    geoIndex: { ...dispatchGeoIndexStatus },
    expiryRecovery: dispatchRecoveryTimer ? 'MONGODB_POLLING_ACTIVE' : 'STOPPED',
    radiusMeters: DEFAULT_DISPATCH_RADIUS_KM * 1000,
    defaultRadiusMeters: DEFAULT_DISPATCH_RADIUS_KM * 1000,
  };
}

async function ensureDispatchGeoIndex() {
  let indexes = [];
  try {
    indexes = await DeliveryPartner.collection.indexes();
  } catch (err) {
    if (err.code !== 26 && err.codeName !== 'NamespaceNotFound') throw err;
  }
  const geoIndex = indexes.find((index) => index.key?.currentLocation === '2dsphere');
  if (geoIndex) {
    dispatchGeoIndexStatus = { status: 'VERIFIED', name: geoIndex.name };
    return { created: false, name: geoIndex.name };
  }
  const name = await DeliveryPartner.collection.createIndex(
    { currentLocation: '2dsphere' },
    { name: 'currentLocation_2dsphere' }
  );
  dispatchGeoIndexStatus = { status: 'CREATED', name };
  return { created: true, name };
}

module.exports = {
  setDispatchSocketIo,
  initiateAutoDispatch,
  offerToNextCandidate,
  respondToAssignment,
  manualAssignPartner,
  findEligibleCandidates,
  buildOfferPayload,
  hasVerifiedDeliveryKyc,
  isPartnerKycEligible,
  ensureDispatchGeoIndex,
  startDispatchRecovery,
  stopDispatchRecovery,
  recoverDispatchOffers,
  getDispatchRuntimeStatus,
};
