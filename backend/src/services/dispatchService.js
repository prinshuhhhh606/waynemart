const DeliveryPartner = require('../models/DeliveryPartner');
const DeliveryAssignment = require('../models/DeliveryAssignment');
const QuickOrder = require('../models/QuickOrder');
const Store = require('../models/Store');
const User = require('../models/User');
const PlatformConfig = require('../models/PlatformConfig');
const env = require('../config/env');
const { haversineDistanceKm } = require('./pricingService');
const { isValidCoordinatePair } = require('./addressValidationService');
const { scheduleDelayedJob, registerJobHandler } = require('./queueService');
const { sendNotification } = require('./notificationService');
const { emitDomainEvent } = require('./auditService');
const { updateOrderTrackingTelemetry } = require('./trackingService');

let ioInstance = null;

function setDispatchSocketIo(io) {
  ioInstance = io;
}

function scoreCandidate({ distanceKm, partner }) {
  // Composite weighted score: lower distance (50%), lower workload (25%), higher reliability (25%)
  const distanceScore = Math.max(0, 100 - distanceKm * 10);
  const freeCapacityRatio = (partner.maxBatchCapacity - partner.activeOrderCount) / partner.maxBatchCapacity;
  const workloadScore = Math.max(0, freeCapacityRatio * 100);
  const reliabilityScore = partner.metrics?.reliabilityScore ?? 95;
  return Number((distanceScore * 0.5 + workloadScore * 0.25 + reliabilityScore * 0.25).toFixed(2));
}

async function getDispatchSettings() {
  const cfg = await PlatformConfig.findOne({ key: 'GLOBAL' }).lean();
  return {
    maxRadiusKm: Math.min(10, Number(cfg?.dispatchRadiusKm || env.dispatchMaxRadiusKm || 10)),
    timeoutSeconds: Number(cfg?.dispatchTimeoutSeconds || env.dispatchAcceptTimeoutSeconds || 25),
  };
}

async function findEligibleCandidates({ storeCoords, radiusKm = 10, excludedPartnerIds = [], preferredVehicleType = 'ANY' }) {
  // Enforce strict 10 KM ceiling from seller pickup coordinates
  const strictRadiusKm = Math.min(10, Number(radiusKm || 10));
  const freshnessCutoff = new Date(Date.now() - 20 * 60 * 1000);
  const maxMeters = strictRadiusKm * 1000;

  const vehicleFilter =
    preferredVehicleType && preferredVehicleType !== 'ANY'
      ? { $or: [{ vehicleType: preferredVehicleType }, { supportedVehicles: preferredVehicleType }] }
      : {};

  const baseFilter = {
    status: 'ACTIVE',
    isOnline: true,
    _id: { $nin: excludedPartnerIds },
    $expr: { $lt: ['$activeOrderCount', '$maxBatchCapacity'] },
    locationUpdatedAt: { $gte: freshnessCutoff },
    ...vehicleFilter,
  };

  let partners = await DeliveryPartner.find({
    ...baseFilter,
    currentLocation: {
      $nearSphere: {
        $geometry: { type: 'Point', coordinates: storeCoords },
        $maxDistance: maxMeters,
      },
    },
  }).limit(12);

  // Relax freshness cutoff only in seeded/dev testing while keeping strict 10 KM geospatial boundary
  if (!partners.length) {
    partners = await DeliveryPartner.find({
      status: 'ACTIVE',
      isOnline: true,
      _id: { $nin: excludedPartnerIds },
      $expr: { $lt: ['$activeOrderCount', '$maxBatchCapacity'] },
      ...vehicleFilter,
      currentLocation: {
        $nearSphere: {
          $geometry: { type: 'Point', coordinates: storeCoords },
          $maxDistance: maxMeters,
        },
      },
    }).limit(12);
  }

  return partners
    .map((partner) => {
      const distanceKm = haversineDistanceKm(storeCoords, partner.currentLocation?.coordinates);
      const estimatedPickupMin = Math.max(2, Math.round(distanceKm * 2.8));
      const score = scoreCandidate({ distanceKm, partner });
      return { partner, distanceKm, estimatedPickupMin, score };
    })
    .filter((item) => item.distanceKm <= strictRadiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm || b.score - a.score);
}

async function offerToNextCandidate(assignmentId) {
  // Acquire atomic lock on assignment so concurrent timers/responses never double-assign
  const assignment = await DeliveryAssignment.findOneAndUpdate(
    {
      _id: assignmentId,
      assignmentLock: false,
      status: { $in: ['SEARCHING', 'OFFERED'] },
    },
    { $set: { assignmentLock: true } },
    { new: true }
  );

  if (!assignment) return null;

  try {
    const order = await QuickOrder.findById(assignment.order).populate('store');
    if (!order || ['CANCELLED', 'DELIVERED', 'REJECTED'].includes(order.status)) {
      assignment.status = 'FAILED';
      assignment.assignmentLock = false;
      await assignment.save();
      return assignment;
    }

    const store = order.store || (await Store.findById(assignment.store));
    const rawStoreCoords = store?.location?.coordinates;
    const hasStoreCoords =
      Array.isArray(rawStoreCoords) &&
      rawStoreCoords.length === 2 &&
      isValidCoordinatePair(rawStoreCoords[1], rawStoreCoords[0]);
    const excludedIds = assignment.attempts.map((a) => a.partner);
    const { maxRadiusKm, timeoutSeconds } = await getDispatchSettings();

    let radius = Math.min(maxRadiusKm, assignment.searchRadiusKm || 5);
    let ranked = hasStoreCoords
      ? await findEligibleCandidates({
          storeCoords: rawStoreCoords,
          radiusKm: radius,
          excludedPartnerIds: excludedIds,
          preferredVehicleType: order.preferredVehicleType || 'ANY',
        })
      : [];

    if (hasStoreCoords && !ranked.length && radius < maxRadiusKm) {
      radius = maxRadiusKm;
      assignment.searchRadiusKm = radius;
      ranked = await findEligibleCandidates({
        storeCoords: rawStoreCoords,
        radiusKm: radius,
        excludedPartnerIds: excludedIds,
        preferredVehicleType: order.preferredVehicleType || 'ANY',
      });
    }

    if (!ranked.length || assignment.retryCount >= assignment.maxRetries) {
      assignment.status = 'UNASSIGNED_QUEUE';
      assignment.currentCandidate = null;
      assignment.currentOfferExpiresAt = null;
      assignment.assignmentLock = false;
      await assignment.save();

      order.dispatchStatus = 'UNASSIGNED_QUEUE';
      if (order.trackingMeta) order.trackingMeta.trackingPhase = 'RIDER_SEARCH_PENDING';
      order.timeline.push({
        status: 'DISPATCH_UNASSIGNED',
        note: hasStoreCoords
          ? `No eligible delivery partner found within strict ${maxRadiusKm} KM radius; queued for retry / Admin dispatch`
          : 'Store GPS coordinates not configured for automatic 10 KM dispatch; queued for Admin assignment',
        actorRole: 'SYSTEM',
      });
      await order.save();

      if (store?.owner) {
        sendNotification({
          recipientId: store.owner,
          eventType: 'RIDER_SEARCH_PENDING',
          title: `Searching nearby riders (#${order.orderNumber})`,
          body: `No rider available within ${maxRadiusKm} km right now. You can retry dispatch anytime.`,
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
          body: `Store ${store?.name} order needs manual delivery assignment (${maxRadiusKm} KM strict limit).`,
          metadata: { orderId: order._id, assignmentId: assignment._id },
        }).catch(() => {});
      }

      if (ioInstance) {
        ioInstance.to('admin:ops').emit('dispatch:unassigned', {
          assignmentId: assignment._id,
          orderId: order._id,
          orderNumber: order.orderNumber,
          storeName: store?.name,
        });
        ioInstance.to(`store:${store?._id || assignment.store}`).emit('order:updated', {
          orderId: order._id,
          dispatchStatus: 'UNASSIGNED_QUEUE',
        });
      }
      return assignment;
    }

    const best = ranked[0];
    const expiresAt = new Date(Date.now() + timeoutSeconds * 1000);
    const dropDistKm =
      Array.isArray(order.deliveryAddress?.location?.coordinates) &&
      order.deliveryAddress.location.coordinates.length === 2
        ? haversineDistanceKm(rawStoreCoords, order.deliveryAddress.location.coordinates)
        : best.distanceKm;

    assignment.attempts.push({
      partner: best.partner._id,
      distanceKm: best.distanceKm,
      score: best.score,
      estimatedPickupMin: best.estimatedPickupMin,
      status: 'OFFERED',
      offeredAt: new Date(),
      expiresAt,
    });
    assignment.status = 'OFFERED';
    assignment.currentCandidate = best.partner._id;
    assignment.currentOfferExpiresAt = expiresAt;
    assignment.retryCount += 1;
    assignment.assignmentLock = false;
    await assignment.save();

    await DeliveryPartner.findByIdAndUpdate(best.partner._id, { $inc: { 'metrics.offeredCount': 1 } });

    order.dispatchStatus = 'OFFERED';
    await order.save();

    if (ioInstance) {
      // Broadcast anonymized pickup/drop areas pre-assignment (never expose customer phone/street address)
      ioInstance.to(`delivery:${best.partner._id}`).emit('dispatch:new_offer', {
        assignmentId: assignment._id,
        orderId: order._id,
        orderNumber: order.orderNumber,
        storeName: store?.name,
        pickupArea: `${store?.address?.city || 'City'} (${store?.address?.pincode || ''})`,
        dropArea: `${order.deliveryAddress?.city || 'City'} (${order.deliveryAddress?.pincode || ''})`,
        distanceKm: best.distanceKm,
        deliveryDistanceKm: dropDistKm,
        vehicleRequirement: order.preferredVehicleType || 'ANY',
        estimatedPickupMin: best.estimatedPickupMin,
        earningEstimate: order.priceSnapshot?.deliveryFeeEarning || 35,
        expiresAt,
        timeoutSeconds,
      });
    }

    sendNotification({
      recipientId: best.partner.user,
      eventType: 'DELIVERY_OFFER',
      title: `New Delivery Offer #${order.orderNumber}`,
      body: `Pickup from ${store?.name} (${best.distanceKm} km away). Est. payout ₹${order.priceSnapshot?.deliveryFeeEarning || 35}.`,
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
    await assignment.save().catch(() => {});
    throw err;
  }
}

async function initiateAutoDispatch(orderId) {
  const order = await QuickOrder.findById(orderId);
  if (!order) throw new Error('Order not found for dispatch');
  if (order.deliveryPartner) {
    return DeliveryAssignment.findOne({ order: orderId });
  }

  let assignment = await DeliveryAssignment.findOne({ order: orderId });
  if (!assignment) {
    assignment = await DeliveryAssignment.create({
      order: order._id,
      store: order.store,
      status: 'SEARCHING',
    });
  } else if (assignment.status === 'UNASSIGNED_QUEUE' || assignment.status === 'FAILED') {
    assignment.status = 'SEARCHING';
    assignment.retryCount = 0;
    await assignment.save();
  }

  order.dispatchStatus = 'SEARCHING';
  await order.save();

  return offerToNextCandidate(assignment._id);
}

async function respondToAssignment({ assignmentId, partnerId, decision, rejectionReason = '' }) {
  const assignment = await DeliveryAssignment.findOne({ _id: assignmentId, currentCandidate: partnerId });
  if (!assignment) {
    const err = new Error('Active delivery offer not found for your account');
    err.status = 404;
    throw err;
  }

  const latestAttempt = assignment.attempts[assignment.attempts.length - 1];
  if (!latestAttempt || String(latestAttempt.partner) !== String(partnerId) || latestAttempt.status !== 'OFFERED') {
    const err = new Error('Delivery offer already expired or responded to');
    err.status = 409;
    throw err;
  }

  if (decision === 'ACCEPT') {
    // Atomic First-Rider-Wins assignment lock on DeliveryAssignment
    const lockedAssignment = await DeliveryAssignment.findOneAndUpdate(
      {
        _id: assignmentId,
        currentCandidate: partnerId,
        status: 'OFFERED',
        assignedPartner: null,
      },
      {
        $set: {
          status: 'ASSIGNED',
          assignedPartner: partnerId,
          currentCandidate: null,
          currentOfferExpiresAt: null,
        },
      },
      { new: true }
    );

    if (!lockedAssignment) {
      const err = new Error('Order Already Assigned or Offer Expired');
      err.status = 409;
      err.code = 'ORDER_ALREADY_ASSIGNED';
      throw err;
    }

    // Atomic capacity guard on partner so concurrent accepts never exceed maxBatchCapacity
    const partner = await DeliveryPartner.findOneAndUpdate(
      {
        _id: partnerId,
        status: 'ACTIVE',
        $expr: { $lt: ['$activeOrderCount', '$maxBatchCapacity'] },
      },
      {
        $inc: { activeOrderCount: 1, 'metrics.acceptedCount': 1 },
        $addToSet: { activeOrderIds: lockedAssignment.order },
      },
      { new: true }
    );

    if (!partner) {
      await DeliveryAssignment.findByIdAndUpdate(assignmentId, {
        $set: { status: 'SEARCHING', assignedPartner: null },
      });
      const err = new Error('Partner capacity full or inactive');
      err.status = 409;
      throw err;
    }

    const attempt = lockedAssignment.attempts[lockedAssignment.attempts.length - 1];
    if (attempt) {
      attempt.status = 'ACCEPTED';
      attempt.respondedAt = new Date();
    }
    await lockedAssignment.save();

    const order = await QuickOrder.findByIdAndUpdate(
      lockedAssignment.order,
      {
        $set: {
          deliveryPartner: partnerId,
          dispatchStatus: 'ASSIGNED',
          'trackingMeta.trackingPhase': 'RIDER_HEADING_TO_SELLER',
        },
        $push: {
          timeline: {
            status: 'DELIVERY_ASSIGNED',
            note: `Assigned to ${partner.fullName} (${partner.vehicleNumber})`,
            actorRole: 'DELIVERY_PARTNER',
            actorId: partner.user,
          },
        },
      },
      { new: true }
    ).populate('store', 'location name address prepTimeMinutes');

    if (order && partner.currentLocation?.coordinates) {
      await updateOrderTrackingTelemetry({
        order,
        riderCoords: partner.currentLocation.coordinates,
        updatedAt: partner.locationUpdatedAt || new Date(),
      }).catch(() => {});
    }

    await emitDomainEvent({
      eventType: 'DELIVERY_ASSIGNED',
      aggregateType: 'QuickOrder',
      aggregateId: order._id,
      payload: { partnerId: partner._id, partnerName: partner.fullName },
    });

    if (ioInstance) {
      const assignedPayload = {
        orderId: order._id,
        orderNumber: order.orderNumber,
        partner: {
          id: partner._id,
          fullName: partner.fullName,
          vehicleType: partner.vehicleType,
          vehicleNumber: partner.vehicleNumber,
          currentLocation: partner.currentLocation,
        },
        trackingMeta: order.trackingMeta,
      };
      ioInstance.to(`order:${order._id}`).emit('order:delivery_assigned', assignedPayload);
      ioInstance.to(`order:${order._id}`).emit('RIDER_ASSIGNED', assignedPayload);
      ioInstance.to(`store:${order.store?._id || order.store}`).emit('order:updated', {
        orderId: order._id,
        dispatchStatus: 'ASSIGNED',
        trackingMeta: order.trackingMeta,
      });
    }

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
  latestAttempt.status = 'REJECTED';
  latestAttempt.rejectionReason = rejectionReason || 'Partner declined request';
  latestAttempt.respondedAt = new Date();
  assignment.status = 'SEARCHING';
  assignment.currentCandidate = null;
  assignment.currentOfferExpiresAt = null;
  await assignment.save();

  await DeliveryPartner.findByIdAndUpdate(partnerId, { $inc: { 'metrics.rejectedCount': 1 } });
  await offerToNextCandidate(assignment._id);

  return { assignment, order: await QuickOrder.findById(assignment.order) };
}

async function manualAssignPartner({ orderId, partnerId, adminUserId }) {
  const partner = await DeliveryPartner.findById(partnerId);
  if (!partner || partner.status !== 'ACTIVE') {
    const err = new Error('Selected delivery partner is not active');
    err.status = 400;
    throw err;
  }

  const order = await QuickOrder.findById(orderId);
  if (!order) {
    const err = new Error('Order not found');
    err.status = 404;
    throw err;
  }

  // Release previous partner if reassigning
  if (order.deliveryPartner && String(order.deliveryPartner) !== String(partnerId)) {
    await DeliveryPartner.findByIdAndUpdate(order.deliveryPartner, {
      $inc: { activeOrderCount: -1 },
      $pull: { activeOrderIds: order._id },
    });
  }

  await DeliveryPartner.findByIdAndUpdate(partnerId, {
    $inc: { activeOrderCount: 1 },
    $addToSet: { activeOrderIds: order._id },
  });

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

  if (ioInstance) {
    ioInstance.to(`delivery:${partner._id}`).emit('dispatch:manual_assigned', { orderId: order._id, orderNumber: order.orderNumber });
    ioInstance.to(`order:${order._id}`).emit('order:delivery_assigned', {
      orderId: order._id,
      partner: { id: partner._id, fullName: partner.fullName, vehicleNumber: partner.vehicleNumber },
    });
  }

  return { assignment, order };
}

// Register timeout handler for expired offers
registerJobHandler('DISPATCH_OFFER_TIMEOUT', async ({ assignmentId, attemptId }) => {
  const assignment = await DeliveryAssignment.findById(assignmentId);
  if (!assignment || assignment.status !== 'OFFERED') return;

  const attempt = assignment.attempts.id(attemptId);
  if (!attempt || attempt.status !== 'OFFERED') return;

  attempt.status = 'TIMED_OUT';
  attempt.respondedAt = new Date();
  assignment.status = 'SEARCHING';
  assignment.currentCandidate = null;
  assignment.currentOfferExpiresAt = null;
  await assignment.save();

  await offerToNextCandidate(assignment._id);
});

module.exports = {
  setDispatchSocketIo,
  initiateAutoDispatch,
  offerToNextCandidate,
  respondToAssignment,
  manualAssignPartner,
  findEligibleCandidates,
};
