const { startServer } = require('./src/server');

startServer().catch((err) => {
  console.error('[WayneMart Backend] Startup failed:', err);
  process.exit(1);
});
