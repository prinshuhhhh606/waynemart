const http = require('http');
const env = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const { closeRedis } = require('./config/redis');
const { createApp } = require('./app');
const { initSocketServer } = require('./sockets/socketServer');
const { initQueueInfrastructure, shutdownQueue } = require('./services/queueService');
const { setSocketIo } = require('./services/notificationService');
const {
  setDispatchSocketIo,
  ensureDispatchGeoIndex,
  startDispatchRecovery,
  stopDispatchRecovery,
} = require('./services/dispatchService');
const { setStoreSocketIo } = require('./controllers/storeController');
const { setDeliverySocketIo } = require('./controllers/deliveryController');
const { setTrackingSocketIo } = require('./services/trackingService');
const { seedIfEmpty } = require('./seed/seedData');
const { getPlatformPricingConfig } = require('./services/pricingService');
const { getActiveStoreIds, PUBLIC_PRODUCT_FILTER, addProductAvailability } = require('./services/productVisibilityService');
const Product = require('./models/Product');
const CityZone = require('./models/CityZone');
const { cacheSet } = require('./config/redis');

const dns = require('node:dns');

if (process.platform === 'win32') {
  dns.setServers(['8.8.8.8', '8.8.4.4']);
}

async function warmPublicCaches() {
  try {
    const [, activeStoreIds, zones] = await Promise.all([
      getPlatformPricingConfig(),
      getActiveStoreIds(),
      CityZone.find({ isActive: true }).sort({ city: 1 }).lean(),
    ]);
    await cacheSet('zones:active:v1', zones, 60).catch(() => {});
    if (activeStoreIds.length) {
      const products = await Product.find({ ...PUBLIC_PRODUCT_FILTER, store: { $in: activeStoreIds } })
        .select(
          'name brand sku slug category subCategory condition unitLabel images sellingPrice mrp discountPercent gstPercent availableStock minStockAlert isAvailable isOutOfStock isFeatured store ratingAverage ratingCount totalSold viewsCount variants expiryDate'
        )
        .populate({ path: 'store', select: 'name slug deliveryTimeMinutes storeCategory address isPaused status ratingAverage owner', populate: { path: 'owner', select: 'sellerApprovalStatus isActive' } })
        .sort({ totalSold: -1, ratingAverage: -1 })
        .limit(16)
        .lean();
      const total = await Product.countDocuments({ ...PUBLIC_PRODUCT_FILTER, store: { $in: activeStoreIds } });
      await cacheSet(
        'products:all:ALL:::::::ALL:popular:1:16',
        { data: products.map((product) => addProductAvailability(product, product.store)), meta: { total, page: 1, limit: 16, totalPages: Math.ceil(total / 16) } },
        20
      ).catch(() => {});
    }
  } catch {
    // non-fatal warm-up
  }
}

async function startServer() {
  await connectDB();
  const dispatchGeoIndex = await ensureDispatchGeoIndex();
  console.log(
    `[WayneMart Backend] Delivery-partner 2dsphere index ${dispatchGeoIndex.created ? 'created' : 'verified'} (${dispatchGeoIndex.name})`
  );
  const seedResult = await seedIfEmpty();
  if (!seedResult.skipped) {
    console.log(`[WayneMart Backend] Auto-seeded database (${seedResult.storesCount} stores, ${seedResult.productsCount} products)`);
  }
  const queueStatus = initQueueInfrastructure();

  const app = createApp();
  const httpServer = http.createServer(app);
  const io = initSocketServer(httpServer);

  setSocketIo(io);
  setDispatchSocketIo(io);
  setStoreSocketIo(io);
  setDeliverySocketIo(io);
  setTrackingSocketIo(io);
  startDispatchRecovery();

  httpServer.listen(env.port, () => {
    console.log(`[WayneMart Backend] Running on http://localhost:${env.port} (${env.nodeEnv}) | Queue: ${queueStatus.mode}`);
    warmPublicCaches();
  });

  const gracefulShutdown = async (signal) => {
    console.log(`\n[WayneMart Backend] Received ${signal}, shutting down gracefully...`);
    httpServer.close(async () => {
      stopDispatchRecovery();
      await shutdownQueue();
      await closeRedis();
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
}

if (require.main === module) {
  process.on('unhandledRejection', (reason) => {
    console.error('[WayneMart Backend] Unhandled Promise Rejection:', reason);
  });

  startServer().catch((err) => {
    console.error('[WayneMart Backend] Startup failed:', err);
    process.exit(1);
  });
}

module.exports = { startServer };
