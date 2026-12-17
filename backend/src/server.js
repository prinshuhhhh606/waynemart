const http = require('http');
const env = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const { closeRedis } = require('./config/redis');
const { createApp } = require('./app');
const { initSocketServer } = require('./sockets/socketServer');
const { initQueueInfrastructure, shutdownQueue } = require('./services/queueService');
const { setSocketIo } = require('./services/notificationService');
const { setDispatchSocketIo } = require('./services/dispatchService');
const { setStoreSocketIo } = require('./controllers/storeController');
const { setDeliverySocketIo } = require('./controllers/deliveryController');
const { setTrackingSocketIo } = require('./services/trackingService');
const { seedIfEmpty } = require('./seed/seedData');

const dns = require("node:dns");

if (process.platform === "win32") {
  dns.setServers(["8.8.8.8", "8.8.4.4"]);
}


async function startServer() {
  await connectDB();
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

  httpServer.listen(env.port, () => {
    console.log(`[WayneMart Backend] Running on http://localhost:${env.port} (${env.nodeEnv}) | Queue: ${queueStatus.mode}`);
  });

  const gracefulShutdown = async (signal) => {
    console.log(`\n[WayneMart Backend] Received ${signal}, shutting down gracefully...`);
    httpServer.close(async () => {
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
  startServer().catch((err) => {
    console.error('[WayneMart Backend] Startup failed:', err);
    process.exit(1);
  });
}

module.exports = { startServer };
