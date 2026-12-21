const memoryCache = new Map();
const inFlightRequests = new Map();

const STORAGE_PREFIX = 'wm_swr_v3_';
export const DEFAULT_STALE_MS = 60 * 1000;
export const DEFAULT_GC_MS = 24 * 60 * 60 * 1000;

function prunePersistentCache(gcTimeMs = DEFAULT_GC_MS) {
  try {
    const now = Date.now();
    const entries = [];
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith(STORAGE_PREFIX)) continue;
      try {
        const parsed = JSON.parse(localStorage.getItem(k) || 'null');
        if (!parsed || typeof parsed.ts !== 'number' || now - parsed.ts > gcTimeMs) {
          localStorage.removeItem(k);
        } else {
          entries.push({ key: k, ts: parsed.ts });
        }
      } catch {
        localStorage.removeItem(k);
      }
    }
    if (entries.length > 40) {
      entries.sort((a, b) => a.ts - b.ts);
      const overflow = entries.length - 40;
      for (let i = 0; i < overflow; i += 1) {
        localStorage.removeItem(entries[i].key);
      }
    }
  } catch {
    // ignore storage access issues in restricted contexts
  }
}

export function getCacheEntry(key, staleTimeMs = DEFAULT_STALE_MS, gcTimeMs = DEFAULT_GC_MS) {
  const now = Date.now();
  const mem = memoryCache.get(key);
  if (mem) {
    const age = now - mem.ts;
    if (age < gcTimeMs) {
      return { data: mem.data, ts: mem.ts, isFresh: age < staleTimeMs, isStale: age >= staleTimeMs };
    }
    memoryCache.delete(key);
  }
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.ts === 'number') {
      const age = now - parsed.ts;
      if (age < gcTimeMs) {
        memoryCache.set(key, parsed);
        return { data: parsed.data, ts: parsed.ts, isFresh: age < staleTimeMs, isStale: age >= staleTimeMs };
      }
      localStorage.removeItem(`${STORAGE_PREFIX}${key}`);
    }
  } catch {
    // ignore corrupted or restricted storage entries
  }
  return null;
}

export function getInstantCache(key, maxAgeMs = DEFAULT_GC_MS) {
  const entry = getCacheEntry(key, maxAgeMs, maxAgeMs);
  return entry ? entry.data : null;
}

export function setInstantCache(key, data) {
  const entry = { ts: Date.now(), data };
  memoryCache.set(key, entry);
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(entry));
  } catch {
    prunePersistentCache(60 * 1000);
    try {
      localStorage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(entry));
    } catch {
      // ignore storage quota overflow
    }
  }
}

export function invalidateCachePrefix(prefix) {
  for (const k of Array.from(memoryCache.keys())) {
    if (k.startsWith(prefix)) memoryCache.delete(k);
  }
  try {
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(`${STORAGE_PREFIX}${prefix}`)) {
        localStorage.removeItem(k);
      }
    }
    for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith(`wm_cache_${prefix}`)) {
        sessionStorage.removeItem(k);
      }
    }
  } catch {
    // ignore storage cleanup errors
  }
}

export async function dedupedFetch(key, fetcher) {
  if (inFlightRequests.has(key)) {
    return inFlightRequests.get(key);
  }
  const promise = Promise.resolve()
    .then(fetcher)
    .then((result) => {
      setInstantCache(key, result);
      return result;
    })
    .finally(() => {
      inFlightRequests.delete(key);
    });
  inFlightRequests.set(key, promise);
  return promise;
}

export function prefetchProductDetail(api, productId) {
  if (!api || !productId) return;
  const cacheKey = `product_detail:${productId}`;
  const entry = getCacheEntry(cacheKey, DEFAULT_STALE_MS, DEFAULT_GC_MS);
  if (entry?.isFresh) return;
  dedupedFetch(cacheKey, async () => {
    const res = await api.get(`/quick-commerce/products/${productId}`);
    return res.data.data;
  }).catch(() => {});
}

export function prefetchPopularCategories(api, categoryIds = [], activeCategory = 'ALL') {
  if (!api || !Array.isArray(categoryIds) || categoryIds.length === 0) return;
  const run = () => {
    const targets = categoryIds.filter((c) => c && c !== activeCategory).slice(0, 4);
    targets.forEach((catId, idx) => {
      const queryStr = `category=${encodeURIComponent(catId)}&sort=popular&page=1&limit=16`;
      const cacheKey = `catalog:${queryStr}`;
      const existing = getCacheEntry(cacheKey, DEFAULT_STALE_MS, DEFAULT_GC_MS);
      if (existing?.isFresh) return;
      setTimeout(() => {
        dedupedFetch(cacheKey, async () => {
          const res = await api.get(`/quick-commerce/products?${queryStr}`);
          return {
            items: res.data.data || [],
            totalPages: res.data.meta?.totalPages || 1,
            total: res.data.meta?.total ?? (res.data.data?.length || 0),
          };
        }).catch(() => {});
      }, idx * 180);
    });
  };
  if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(run, { timeout: 1500 });
  } else {
    setTimeout(run, 350);
  }
}

export function optimizeImageUrl(url, width = 480, quality = 75) {
  if (!url) return '';
  if (url.includes('images.unsplash.com')) {
    const cleanBase = url.split('?')[0];
    return `${cleanBase}?auto=format&fit=crop&w=${width}&fm=webp&q=${quality}`;
  }
  return url;
}
