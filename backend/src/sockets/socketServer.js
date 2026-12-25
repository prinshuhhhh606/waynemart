const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const env = require('../config/env');
const User = require('../models/User');
const Store = require('../models/Store');
const QuickOrder = require('../models/QuickOrder');
const DeliveryPartner = require('../models/DeliveryPartner');
const DeliveryAssignment = require('../models/DeliveryAssignment');
const { ADMIN_ROLES } = require('../middleware/authorizeRole');
const { isValidCoordinates, updateOrderTrackingTelemetry, reverseGeocodeWithMapbox } = require('../services/trackingService');
const { buildOfferPayload } = require('../services/dispatchService');
const { classifyGpsAccuracy, normalizeLocationSource, validateLiveGpsInput } = require('../services/gpsTelemetryHelper');

function initSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: (origin, cb) => {
        if (env.isOriginAllowed(origin)) {
          cb(null, true);
        } else {
          cb(new Error('Socket CORS blocked origin'));
        }
      },
      credentials: true,
      methods: ['GET', 'POST'],
      allowedHeaders: ['Authorization', 'Content-Type'],
    },
    pingTimeout: 60000,
    pingInterval: 25000,
    upgradeTimeout: 30000,
    transports: ['polling', 'websocket'],
  });
  console.info('[Socket.IO] Server initialized (transports: polling, websocket | pingTimeout: 60000ms)');
  io.engine.on('connection_error', (err) => {
    console.warn('[Socket.IO] Connection handshake failed', {
      code: err.code,
      message: err.message,
    });
  });

  // Authenticate every Socket.IO connection via JWT
  io.use(async (socket, next) => {
    try {
      const rawToken =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization || '').replace(/^Bearer\s+/i, '');
      if (!rawToken) return next(new Error('Socket authentication token required'));

      const decoded = jwt.verify(rawToken, env.jwtSecret);
      const user = await User.findById(decoded.sub).select('-password');
      if (!user || !user.isActive) return next(new Error('Socket user unauthorized'));

      socket.user = user;
      return next();
    } catch {
      return next(new Error('Invalid Socket.IO token'));
    }
  });

  io.on('connection', async (socket) => {
    const userId = String(socket.user._id);
    const role = socket.user.role;
    socket.join(`user:${userId}`);
    console.info('[Socket.IO] Client connected', { socketId: socket.id, userId, role });
    socket.on('disconnect', (reason) => {
      console.info('[Socket.IO] Client disconnected', { socketId: socket.id, userId, role, reason });
    });

    if (ADMIN_ROLES.includes(role)) {
      socket.join('admin:ops');
    }

    let linkedPartnerId = null;

    // Register all client-to-server listeners synchronously before async room lookups
    socket.on('order:subscribe', async ({ orderId }) => {
      try {
        const order = await QuickOrder.findById(orderId).select('customer store deliveryPartner');
        if (!order) return;

        const isAdmin = ADMIN_ROLES.includes(role);
        const isCustomer = String(order.customer) === userId;
        let isAuthorized = isAdmin || isCustomer;

        if (!isAuthorized && (role === 'SELLER' || role === 'SELLER_STAFF')) {
          const store = await Store.findById(order.store).select('owner staff');
          isAuthorized =
            store &&
            (String(store.owner) === userId || (store.staff || []).some((m) => String(m.user) === userId));
        }

        if (!isAuthorized && role === 'DELIVERY_PARTNER') {
          const partner = await DeliveryPartner.findOne({ user: socket.user._id }).select('_id');
          isAuthorized = partner && String(order.deliveryPartner) === String(partner._id);
        }

        if (isAuthorized) {
          socket.join(`order:${order._id}`);
          socket.emit('order:subscribed', { orderId: order._id });
        } else {
          socket.emit('error:forbidden', { message: 'Not authorized for this order channel' });
        }
      } catch {
        // ignore invalid ids
      }
    });

    socket.on('order:unsubscribe', ({ orderId }) => {
      if (typeof orderId === 'string' && /^[a-f\d]{24}$/i.test(orderId)) {
        socket.leave(`order:${orderId}`);
      }
    });

    socket.on('delivery:request:ack', async ({ assignmentId }, acknowledge) => {
      const ack = typeof acknowledge === 'function' ? acknowledge : () => {};
      let partnerIdForAck = linkedPartnerId;
      if (!partnerIdForAck && (role === 'DELIVERY_PARTNER' || ADMIN_ROLES.includes(role))) {
        const p = await DeliveryPartner.findOne({ user: socket.user._id }).select('_id').lean();
        if (p) {
          partnerIdForAck = String(p._id);
          linkedPartnerId = partnerIdForAck;
        }
      }
      if (!partnerIdForAck || !assignmentId) {
        ack({ ok: false });
        return;
      }
      try {
        const now = new Date();
        const updated = await DeliveryAssignment.findOneAndUpdate(
          {
            _id: assignmentId,
            currentCandidate: partnerIdForAck,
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
        if (updated?.attempts?.length) {
          const lastAttempt = updated.attempts[updated.attempts.length - 1];
          if (String(lastAttempt.partner) === partnerIdForAck && lastAttempt.status === 'OFFERED') {
            lastAttempt.receivedViaSocket = true;
            lastAttempt.receivedAt = lastAttempt.receivedAt || now;
            await updated.save();
          }
          io.to('admin:ops').emit('dispatch:monitor_update', {
            assignmentId: updated._id,
            orderId: updated.order,
            requestReceivedResult: 'RECEIVED',
            requestReceivedAt: now,
          });
        }
        ack({ ok: Boolean(updated), receivedAt: now });
      } catch {
        ack({ ok: false });
      }
    });

    socket.on('delivery:location_ping', async ({ riderId, lat, lng, accuracy, heading, speedKmh, source, capturedAt, timestamp }, acknowledge) => {
      const ack = typeof acknowledge === 'function' ? acknowledge : () => {};
      let partnerExists = Boolean(linkedPartnerId);
      if (!partnerExists && (role === 'DELIVERY_PARTNER' || ADMIN_ROLES.includes(role))) {
        const p = await DeliveryPartner.findOne({ user: socket.user._id }).select('_id').lean();
        if (p) {
          partnerExists = true;
          linkedPartnerId = String(p._id);
        }
      }
      if (role !== 'DELIVERY_PARTNER' && !partnerExists) {
        ack({ ok: false, code: 'FORBIDDEN' });
        return;
      }
      if (riderId && linkedPartnerId && String(riderId) !== String(linkedPartnerId)) {
        ack({ ok: false, code: 'RIDER_ID_MISMATCH' });
        return;
      }

      try {
        const gpsCheck = validateLiveGpsInput({
          lat,
          lng,
          accuracy,
          heading,
          speedKmh,
          capturedAt,
          timestamp,
          gracePeriodMs: env.deliveryGpsGracePeriodMs,
          acceptedLimitMeters: env.deliveryGpsAccuracyThresholdMeters,
        });
        if (!gpsCheck.ok) {
          ack({ ok: false, code: gpsCheck.code, message: gpsCheck.message });
          return;
        }

        const coords = gpsCheck.coords;
        const accuracyMeters = gpsCheck.accuracy;
        const updatedAt = new Date();
        const normalizedSource = normalizeLocationSource(source, 'SOCKET_PING');
        const gpsClass = classifyGpsAccuracy(accuracyMeters, env.deliveryGpsAccuracyThresholdMeters);
        const hasDispatchAccuracy = gpsClass.isDispatchEligible;

        const setFields = {
          gpsPermissionGranted: true,
          lastHeartbeatAt: updatedAt,
          locationSource: normalizedSource,
          gpsConfidenceLevel: gpsClass.confidence,
          latestGpsReading: {
            coordinates: coords,
            accuracy: accuracyMeters,
            confidence: gpsClass.confidence,
            source: normalizedSource,
            capturedAt: updatedAt,
          },
          ...(heading !== undefined && Number.isFinite(Number(heading)) ? { heading: Number(heading) } : {}),
          ...(speedKmh !== undefined && Number.isFinite(Number(speedKmh)) ? { speedKmh: Number(speedKmh) } : {}),
        };
        if (hasDispatchAccuracy) {
          setFields.currentLocation = { type: 'Point', coordinates: coords };
          setFields.locationUpdatedAt = updatedAt;
          setFields.lastLocationAccuracy = accuracyMeters;
          setFields.lastVerifiedLocation = {
            coordinates: coords,
            accuracy: accuracyMeters,
            confidence: gpsClass.confidence,
            source: normalizedSource,
            verifiedAt: updatedAt,
          };
        }

        const partner = await DeliveryPartner.findOneAndUpdate(
          { user: socket.user._id, status: 'ACTIVE' },
          { $set: setFields },
          { new: true }
        );
        if (!partner) {
          ack({ ok: false, code: 'PARTNER_NOT_ACTIVE' });
          return;
        }

        console.info('[Delivery GPS Socket]', JSON.stringify({
          partnerId: String(partner._id),
          latitude: coords[1],
          longitude: coords[0],
          accuracyMeters,
          confidence: gpsClass.confidence,
          source: normalizedSource,
          gpsLastUpdatedAt: partner.locationUpdatedAt,
          isOnline: partner.isOnline,
          transitionReason: hasDispatchAccuracy
            ? `${gpsClass.confidence} accuracy socket GPS stored`
            : `weak GPS (${accuracyMeters}m > ${env.deliveryGpsAccuracyThresholdMeters}m); retained previous verified location`,
        }));
        if (hasDispatchAccuracy) {
          io.to('admin:ops').emit('fleet:location_update', {
            partnerId: partner._id,
            fullName: partner.fullName,
            status: partner.status,
            isOnline: partner.isOnline,
            lastLocationAccuracy: partner.lastLocationAccuracy,
            gpsConfidenceLevel: partner.gpsConfidenceLevel,
            locationSource: partner.locationSource,
            coordinates: partner.currentLocation?.coordinates,
            updatedAt: partner.locationUpdatedAt,
          });
        }
        const resolvedAddress = env.mapboxApiKey
          ? await Promise.race([
              reverseGeocodeWithMapbox(coords[1], coords[0]),
              new Promise((r) => setTimeout(() => r(null), 900)),
            ]).catch(() => null)
          : null;
        ack({
          ok: true,
          updatedAt,
          gpsDispatchEligible: hasDispatchAccuracy,
          gpsConfidenceLevel: gpsClass.confidence,
          gpsTierLabel: gpsClass.tierLabel,
          accuracyThresholdMeters: env.deliveryGpsAccuracyThresholdMeters,
          preferredAccuracyMeters: 50,
          mapboxConfigured: Boolean(env.mapboxApiKey),
          resolvedAddress,
          latestGpsReading: partner.latestGpsReading,
          lastVerifiedLocation: partner.lastVerifiedLocation,
          locationUpdatedAt: partner.locationUpdatedAt,
        });
        const verifiedCoords = hasDispatchAccuracy ? coords : partner.currentLocation?.coordinates;
        if (isValidCoordinates(verifiedCoords)) {
          const activeOrders = await QuickOrder.find({
            $or: [{ _id: { $in: partner.activeOrderIds || [] } }, { deliveryPartner: partner._id }],
            status: { $nin: ['DELIVERED', 'CANCELLED', 'REJECTED', 'REFUNDED'] },
          })
            .select('store deliveryAddress deliveryPartner status trackingMeta estimatedMinutes estimatedDeliveryAt orderNumber')
            .populate('store', 'location name address prepTimeMinutes');

          if (activeOrders.length) {
            Promise.all(
              activeOrders.map((activeOrder) =>
                updateOrderTrackingTelemetry({
                  order: activeOrder,
                  riderCoords: verifiedCoords,
                  updatedAt: hasDispatchAccuracy ? updatedAt : partner.locationUpdatedAt || updatedAt,
                })
              )
            ).catch((err) => {
              console.error('[Socket.IO] Delivery tracking update failed:', err.message);
            });
          }
        }
      } catch (err) {
        console.error('[Socket.IO] Delivery location update failed:', err.message);
        ack({ ok: false, code: 'LOCATION_UPDATE_FAILED' });
      }
    });

    if (role === 'SELLER' || role === 'SELLER_STAFF') {
      const stores = await Store.find({
        $or: [{ owner: socket.user._id }, { 'staff.user': socket.user._id }],
      }).select('_id');
      stores.forEach((s) => socket.join(`store:${s._id}`));
    }

    if (role === 'DELIVERY_PARTNER' || ADMIN_ROLES.includes(role)) {
      const partner = await DeliveryPartner.findOne({ user: socket.user._id }).select('_id').lean();
      if (partner) {
        linkedPartnerId = String(partner._id);
        const partnerRoom = `delivery:${linkedPartnerId}`;
        socket.join(partnerRoom);
        socket.emit('delivery:connected', {
          partnerId: linkedPartnerId,
          room: partnerRoom,
          connectedAt: new Date().toISOString(),
        });
        console.info('[Socket.IO] Delivery partner room joined', { socketId: socket.id, partnerId: linkedPartnerId, room: partnerRoom });

        // Push any still-valid pending offer immediately upon Socket.IO connect/reconnect
        const pendingOffer = await DeliveryAssignment.findOne({
          currentCandidate: partner._id,
          status: 'OFFERED',
          currentOfferExpiresAt: { $gt: new Date() },
        })
          .populate({ path: 'order', select: 'orderNumber priceSnapshot deliveryAddress preferredVehicleType estimatedMinutes store' })
          .populate('store', 'name address location')
          .lean();
        if (pendingOffer?.order) {
          const latestAttempt = pendingOffer.attempts?.[pendingOffer.attempts.length - 1];
          const offerPayload = buildOfferPayload({
            assignment: pendingOffer,
            order: pendingOffer.order,
            store: pendingOffer.store,
            distanceKm: latestAttempt?.distanceKm ?? null,
            dropDistKm: latestAttempt?.deliveryDistanceKm ?? null,
            estimatedPickupMin: latestAttempt?.estimatedPickupMin ?? null,
            roadDistanceKm: latestAttempt?.roadDistanceKm ?? null,
            expiresAt: pendingOffer.currentOfferExpiresAt,
            timeoutSeconds: Math.max(
              1,
              Math.floor((new Date(pendingOffer.currentOfferExpiresAt).getTime() - Date.now()) / 1000)
            ),
            offerId: latestAttempt?.offerId || pendingOffer.currentOfferId || '',
            dispatchRound: pendingOffer.dispatchRound || latestAttempt?.round || 1,
          });
          socket.emit('delivery:request:new', offerPayload);
          await DeliveryAssignment.updateOne(
            { _id: pendingOffer._id, currentCandidate: partner._id, status: 'OFFERED' },
            { $set: { socketSendResult: 'SENT', socketRecipientCount: 1 } }
          ).catch(() => {});
        }
      }
    }
  });

  return io;
}

module.exports = { initSocketServer };
