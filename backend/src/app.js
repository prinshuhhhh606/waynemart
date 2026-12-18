const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const swaggerUi = require('swagger-ui-express');
const env = require('./config/env');
const swaggerSpec = require('./config/swagger');
const { uploadsDir } = require('./middleware/upload');
const { apiLimiter } = require('./middleware/rateLimiter');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const { getQueueStats } = require('./services/queueService');
const { getDispatchRuntimeStatus } = require('./services/dispatchService');

const authRoutes = require('./routes/authRoutes');
const customerRoutes = require('./routes/customerRoutes');
const quickCommerceRoutes = require('./routes/quickCommerceRoutes');
const cartRoutes = require('./routes/cartRoutes');
const quickOrderRoutes = require('./routes/quickOrderRoutes');
const storeRoutes = require('./routes/storeRoutes');
const productRoutes = require('./routes/productRoutes');
const inventoryRoutes = require('./routes/inventoryRoutes');
const deliveryRoutes = require('./routes/deliveryRoutes');
const dispatchRoutes = require('./routes/dispatchRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const quickCommerceAdminRoutes = require('./routes/quickCommerceAdminRoutes');
const supportRoutes = require('./routes/supportRoutes');
const notificationRoutes = require('./routes/notificationRoutes');

function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin: (origin, cb) => {
        if (env.isOriginAllowed(origin)) {
          cb(null, true);
        } else {
          cb(new Error('CORS blocked origin'));
        }
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'x-portal', 'x-razorpay-signature'],
    })
  );
  app.use((req, _res, next) => {
    const raw = req.headers.cookie || '';
    const cookies = {};
    if (raw) {
      raw.split(';').forEach((part) => {
        const idx = part.indexOf('=');
        if (idx > 0) {
          const k = part.slice(0, idx).trim();
          const v = part.slice(idx + 1).trim();
          try {
            cookies[k] = decodeURIComponent(v);
          } catch {
            cookies[k] = v;
          }
        }
      });
    }
    req.cookies = cookies;
    next();
  });
  app.use(compression());
  app.use(express.json({ limit: '4mb' }));
  app.use(express.urlencoded({ extended: true }));
  if (env.nodeEnv !== 'test') {
    app.use(morgan('dev'));
  }

  app.get('/', (_req, res) => {
    res.json({
      success: true,
      name: 'WayneMart QuickCommerce API',
      status: 'running',
      apiBase: '/api/v1',
      health: '/api/v1/health',
      docs: '/api-docs',
    });
  });

  app.get('/favicon.ico', (_req, res) => res.status(204).end());

  app.use('/uploads', express.static(uploadsDir));
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

  app.get('/api/v1/health', (_req, res) => {
    res.json({
      success: true,
      service: 'WayneMart Quick Commerce MVC API',
      status: 'HEALTHY',
      uptimeSeconds: Math.round(process.uptime()),
      queue: getQueueStats(),
      dispatch: getDispatchRuntimeStatus(),
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/v1', apiLimiter);
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/customer', customerRoutes);
  app.use('/api/v1/quick-commerce', quickCommerceRoutes);
  app.use('/api/v1/cart', cartRoutes);
  app.use('/api/v1/orders', quickOrderRoutes);
  app.use('/api/v1/seller/stores', storeRoutes);
  app.use('/api/v1/seller/products', productRoutes);
  app.use('/api/v1/seller/inventory', inventoryRoutes);
  app.use('/api/v1/delivery', deliveryRoutes);
  app.use('/api/v1/dispatch', dispatchRoutes);
  app.use('/api/v1/payments', paymentRoutes);
  app.use('/api/v1/admin', quickCommerceAdminRoutes);
  app.use('/api/v1/support', supportRoutes);
  app.use('/api/v1/notifications', notificationRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
