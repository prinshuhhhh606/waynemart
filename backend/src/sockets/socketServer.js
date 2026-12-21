const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const env = require('../config/env');
const User = require('../models/User');
const Store = require('../models/Store');
const QuickOrder = require('../models/QuickOrder');
const DeliveryPartner = require('../models/DeliveryPartner');
const { ADMIN_ROLES } = require('../middleware/authorizeRole');
const { isValidCoordinates, updateOrderTrackingTelemetry } = require('../services/trackingService');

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
    transports: ['websocket', 'polling'],
  });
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

    if (ADMIN_ROLES.includes(role)) {
      socket.join('admin:ops');
    }

    if (role === 'SELLER' || role === 'SELLER_STAFF') {
      const stores = await Store.find({
        $or: [{ owner: socket.user._id }, { 'staff.user': socket.user._id }],
      }).select('_id');
      stores.forEach((s) => socket.join(`store:${s._id}`));
    }

    if (role === 'DELIVERY_PARTNER') {
      const partner = await DeliveryPartner.findOne({ user: socket.user._id }).select('_id');
      if (partner) socket.join(`delivery:${partner._id}`);
    }

    // Room-level authorization before subscribing to an order room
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

    socket.on('delivery:location_ping', async ({ lat, lng, accuracy, heading, speedKmh }, acknowledge) => {
      const ack = typeof acknowledge === 'function' ? acknowledge : () => {};
      if (role !== 'DELIVERY_PARTNER') {
        ack({ ok: false, code: 'FORBIDDEN' });
        return;
      }

      try {
        const coords = [Number(lng), Number(lat)];
        if (!isValidCoordinates(coords)) {
          ack({ ok: false, code: 'INVALID_COORDINATES' });
          return;
        }

        const accuracyMeters = Number(accuracy);
        if (!Number.isFinite(accuracyMeters) || accuracyMeters < 0 || accuracyMeters > 5000) {
          ack({ ok: false, code: 'INVALID_GPS_ACCURACY' });
          return;
        }

        const updatedAt = new Date();
        const hasDispatchAccuracy = accuracyMeters <= env.deliveryGpsAccuracyThresholdMeters;
        const partner = await DeliveryPartner.findOneAndUpdate(
          { user: socket.user._id, status: 'ACTIVE' },
          {
            $set: {
              gpsPermissionGranted: true,
              lastHeartbeatAt: updatedAt,
              ...(hasDispatchAccuracy ? {
                currentLocation: { type: 'Point', coordinates: coords },
                locationUpdatedAt: updatedAt,
                lastLocationAccuracy: accuracyMeters,
              } : {}),
              ...(heading !== undefined ? { heading: Number(heading) } : {}),
              ...(speedKmh !== undefined ? { speedKmh: Number(speedKmh) } : {}),
            },
          },
          { new: true }
        );
        if (!partner) {
          ack({ ok: false, code: 'PARTNER_NOT_ACTIVE' });
          return;
        }

        console.info('[Delivery GPS Socket]', JSON.stringify({
          partnerId: String(partner._id), latitude: coords[1], longitude: coords[0],
          accuracyMeters, gpsLastUpdatedAt: partner.locationUpdatedAt,
          isOnline: partner.isOnline,
          transitionReason: hasDispatchAccuracy ? 'fresh accurate socket GPS stored' : `accuracy exceeds ${env.deliveryGpsAccuracyThresholdMeters}m; previous good fix retained`,
        }));
        ack({ ok: true, updatedAt, gpsDispatchEligible: hasDispatchAccuracy });
        if (partner.activeOrderIds?.length) {
          const activeOrders = await QuickOrder.find({
            _id: { $in: partner.activeOrderIds },
            status: { $nin: ['DELIVERED', 'CANCELLED', 'REJECTED'] },
          })
            .select('store deliveryAddress status trackingMeta estimatedMinutes estimatedDeliveryAt orderNumber')
            .populate('store', 'location name address prepTimeMinutes');

          Promise.all(
            activeOrders.map((activeOrder) =>
              updateOrderTrackingTelemetry({
                order: activeOrder,
                riderCoords: coords,
                updatedAt,
              })
            )
          ).catch((err) => {
            console.error('[Socket.IO] Delivery tracking update failed:', err.message);
          });
        }
      } catch (err) {
        console.error('[Socket.IO] Delivery location update failed:', err.message);
        ack({ ok: false, code: 'LOCATION_UPDATE_FAILED' });
      }
    });
  });

  return io;
}

module.exports = { initSocketServer };
