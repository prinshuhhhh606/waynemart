const memoryCache = new Map();
const inFlightRequests = new Map();

export function getInstantCache(key, maxAgeMs = 90000) {
  const mem = memoryCache.get(key);
  if (mem && Date.now() - mem.ts < maxAgeMs) {
    return mem.data;
  }
  try {
    const raw = sessionStorage.getItem(`wm_cache_${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Date.now() - parsed.ts < maxAgeMs) {
      memoryCache.set(key, parsed);
      return parsed.data;
    }
  } catch {
    // ignore storage quota errors
  }
  return null;
}

export function setInstantCache(key, data) {
  const entry = { ts: Date.now(), data };
  memoryCache.set(key, entry);
  try {
    sessionStorage.setItem(`wm_cache_${key}`, JSON.stringify(entry));
  } catch {
    // ignore storage quota errors
  }
}

export function invalidateCachePrefix(prefix) {
  for (const k of Array.from(memoryCache.keys())) {
    if (k.startsWith(prefix)) memoryCache.delete(k);
  }
  try {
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

export function optimizeImageUrl(url, width = 480, quality = 75) {
  if (!url) return '';
  if (url.includes('images.unsplash.com')) {
    const cleanBase = url.split('?')[0];
    return `${cleanBase}?auto=format&fit=crop&w=${width}&fm=webp&q=${quality}`;
  }
  return url;
}
