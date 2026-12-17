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
    },
    pingTimeout: 60000,
    pingInterval: 25000,
    transports: ['websocket', 'polling'],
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

    socket.on('delivery:location_ping', async ({ lat, lng, accuracy, heading, speedKmh }) => {
      if (role !== 'DELIVERY_PARTNER') return;
      const coords = [Number(lng), Number(lat)];
      if (!isValidCoordinates(coords)) return;

      const partner = await DeliveryPartner.findOneAndUpdate(
        { user: socket.user._id },
        {
          $set: {
            currentLocation: { type: 'Point', coordinates: coords },
            locationUpdatedAt: new Date(),
            gpsPermissionGranted: true,
            ...(accuracy !== undefined ? { lastLocationAccuracy: Number(accuracy) } : {}),
            ...(heading !== undefined ? { heading: Number(heading) } : {}),
            ...(speedKmh !== undefined ? { speedKmh: Number(speedKmh) } : {}),
          },
        },
        { new: true }
      );
      if (partner) {
        const activeOrders = await QuickOrder.find({
          _id: { $in: partner.activeOrderIds || [] },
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
    });
  });

  return io;
}

module.exports = { initSocketServer };
