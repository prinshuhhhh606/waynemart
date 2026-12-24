const IORedis = require('ioredis');
const env = require('./env');

let redisClient = null;
const memoryCache = new Map();

/**
 * Lazily initializes Redis if REDIS_URL is configured; otherwise provides in-memory TTL cache fallback.
 */
function getRedisClient() {
  if (!env.redisUrl) {
    return null;
  }
  if (!redisClient) {
    redisClient = new IORedis(env.redisUrl, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      lazyConnect: true,
    });
    redisClient.on('error', (err) => {
      console.warn('[Redis] Connection warning:', err.message);
    });
  }
  return redisClient;
}

async function cacheGet(key) {
  const client = getRedisClient();
  if (client && client.status === 'ready') {
    const val = await client.get(key);
    return val ? JSON.parse(val) : null;
  }
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  // Refresh insertion order for lightweight LRU eviction
  memoryCache.delete(key);
  memoryCache.set(key, entry);
  return entry.value;
}

async function cacheSet(key, value, ttlSeconds = 60) {
  const client = getRedisClient();
  if (client && client.status === 'ready') {
    await client.set(key, JSON.stringify(value), 'EX', ttlSeconds);
    return;
  }
  if (memoryCache.has(key)) memoryCache.delete(key);
  while (memoryCache.size >= 500) {
    const oldestKey = memoryCache.keys().next().value;
    if (!oldestKey) break;
    memoryCache.delete(oldestKey);
  }
  memoryCache.set(key, {
    value,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
}

async function cacheDel(prefixOrKey) {
  const client = getRedisClient();
  if (client && client.status === 'ready') {
    const stream = client.scanStream({ match: `${prefixOrKey}*`, count: 100 });
    const batch = [];
    await new Promise((resolve) => {
      stream.on('data', (keys) => {
        if (keys.length) batch.push(...keys);
      });
      stream.on('end', resolve);
      stream.on('error', resolve);
    });
    if (batch.length) {
      await (typeof client.unlink === 'function' ? client.unlink(...batch) : client.del(...batch));
    }
    return;
  }
  for (const key of memoryCache.keys()) {
    if (key.startsWith(prefixOrKey)) {
      memoryCache.delete(key);
    }
  }
}

async function invalidateCatalogCaches(productId = null) {
  const prefixes = ['products:', 'stores:', 'nearby:', 'categories:', 'zones:', 'admin:overview:'];
  if (productId) {
    prefixes.push(`product:${productId}`);
  } else {
    prefixes.push('product:');
  }
  await Promise.all(prefixes.map((prefix) => cacheDel(prefix).catch(() => {})));
}

async function invalidateConfigCaches() {
  await Promise.all(
    ['platform_config:', 'zone:', 'categories:', 'zones:'].map((prefix) => cacheDel(prefix).catch(() => {}))
  );
}

async function invalidateAdminCaches() {
  await cacheDel('admin:overview:').catch(() => {});
}

async function closeRedis() {
  if (redisClient) {
    await redisClient.quit().catch(() => {});
    redisClient = null;
  }
}

module.exports = {
  getRedisClient,
  cacheGet,
  cacheSet,
  cacheDel,
  invalidateCatalogCaches,
  invalidateConfigCaches,
  invalidateAdminCaches,
  closeRedis,
};
