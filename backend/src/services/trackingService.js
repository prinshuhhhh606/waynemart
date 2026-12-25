const env = require('../config/env');
const QuickOrder = require('../models/QuickOrder');
const Store = require('../models/Store');
const { haversineDistanceKm } = require('./pricingService');
const { cacheGet, cacheSet } = require('../config/redis');

let ioInstance = null;

function setTrackingSocketIo(io) {
  ioInstance = io;
}

function isValidCoordinates(coords) {
  if (!Array.isArray(coords) || coords.length !== 2) return false;
  const [lng, lat] = coords.map(Number);
  if (Number.isNaN(lat) || Number.isNaN(lng)) return false;
  if (lat === 0 && lng === 0) return false;
  return lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

/**
 * Computes road route polyline and duration from Mapbox Directions (preferred),
 * Google Directions, or OSRM fallback.
 */
async function computeRouteStats(fromCoords, toCoords) {
  if (!isValidCoordinates(fromCoords) || !isValidCoordinates(toCoords)) {
    return null;
  }

  const [lng1, lat1] = fromCoords.map(Number);
  const [lng2, lat2] = toCoords.map(Number);
  const routeKey = `route:${lat1.toFixed(3)},${lng1.toFixed(3)}:${lat2.toFixed(3)},${lng2.toFixed(3)}`;
  const cachedRoute = await cacheGet(routeKey).catch(() => null);
  if (cachedRoute?.unavailable) return null;
  if (['MAPBOX', 'GOOGLE_MAPS', 'OSRM'].includes(cachedRoute?.provider)) return cachedRoute;

  // 1. Mapbox Directions API (driving-traffic with driving fallback)
  if (env.mapboxApiKey) {
    for (const profile of ['driving-traffic', 'driving']) {
      try {
        const url = `https://api.mapbox.com/directions/v5/mapbox/${profile}/${lng1},${lat1};${lng2},${lat2}?geometries=geojson&overview=full&access_token=${encodeURIComponent(
          env.mapboxApiKey
        )}`;
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 3500);
        const res = await fetch(url, { signal: ctrl.signal });
        clearTimeout(t);
        if (!res.ok) continue;
        const json = await res.json();
        const route = json?.routes?.[0];
        if (
          route &&
          Number.isFinite(route.distance) &&
          route.distance > 0 &&
          Number.isFinite(route.duration) &&
          route.duration > 0 &&
          route.geometry?.coordinates?.length >= 2
        ) {
          const distanceKm = Number((route.distance / 1000).toFixed(2));
          const etaMinutes = Math.max(1, Math.round(route.duration / 60));
          const polyline = (route.geometry?.coordinates || []).map(([lng, lat]) => [lat, lng]);
          const out = { distanceKm, etaMinutes, polyline, provider: 'MAPBOX' };
          await cacheSet(routeKey, out, 30).catch(() => {});
          return out;
        }
      } catch {
        // try driving fallback or next provider
      }
    }
  }

  // 2. Google Maps Directions API if key is configured
  if (env.googleMapsApiKey) {
    try {
      const url = `https://maps.googleapis.com/maps/api/directions/json?origin=${lat1},${lng1}&destination=${lat2},${lng2}&departure_time=now&key=${env.googleMapsApiKey}`;
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 3500);
      const res = await fetch(url, { signal: ctrl.signal });
      clearTimeout(t);
      const json = await res.json();
      const leg = json?.routes?.[0]?.legs?.[0];
      const distanceMeters = Number(leg?.distance?.value);
      const durationSec = Number(leg?.duration_in_traffic?.value ?? leg?.duration?.value);
      if (leg && Number.isFinite(distanceMeters) && distanceMeters > 0 && Number.isFinite(durationSec) && durationSec > 0) {
        const distanceKm = Number((distanceMeters / 1000).toFixed(2));
        const etaMinutes = Math.max(1, Math.round(durationSec / 60));
        const polyline = [
          [lat1, lng1],
          ...((leg.steps || []).map((s) => [s.end_location.lat, s.end_location.lng])),
        ];
        if (polyline.length >= 2) {
          const out = { distanceKm, etaMinutes, polyline, provider: 'GOOGLE_MAPS' };
          await cacheSet(routeKey, out, 30).catch(() => {});
          return out;
        }
      }
    } catch {
      // fall through cleanly to OSRM / road estimate
    }
  }

  // 2. OSRM route lookup with short timeout
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${lng1},${lat1};${lng2},${lat2}?overview=full&geometries=geojson`;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 1600);
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(t);
    if (res.ok) {
      const json = await res.json();
      const route = json?.routes?.[0];
      if (
        route &&
        Number.isFinite(route.distance) &&
        route.distance > 0 &&
        Number.isFinite(route.duration) &&
        route.duration > 0 &&
        route.geometry?.coordinates?.length >= 2
      ) {
        const distanceKm = Number((route.distance / 1000).toFixed(2));
        const etaMinutes = Math.max(1, Math.round(route.duration / 60));
        const polyline = (route.geometry?.coordinates || []).map(([lng, lat]) => [lat, lng]);
        const out = { distanceKm, etaMinutes, polyline, provider: 'OSRM' };
        await cacheSet(routeKey, out, 30).catch(() => {});
        return out;
      }
    }
  } catch {
    // No route provider is available.
  }

  await cacheSet(routeKey, { unavailable: true }, 10).catch(() => {});
  return null;
}

function deriveTrackingPhase(order, riderToStoreKm, riderToCustomerKm) {
  if (order.status === 'DELIVERED') return 'DELIVERED';
  if (order.status === 'CANCELLED' || order.status === 'REJECTED') return 'CANCELLED';
  if (order.status === 'OUT_FOR_DELIVERY' || order.status === 'PICKED_UP') {
    if (riderToCustomerKm !== null && riderToCustomerKm <= 0.15) return 'ARRIVED_AT_CUSTOMER';
    if (riderToCustomerKm !== null && riderToCustomerKm <= 0.8) return 'NEAR_CUSTOMER';
    return 'ON_THE_WAY';
  }
  if (order.deliveryPartner) {
    if (riderToStoreKm !== null && riderToStoreKm <= 0.18) return 'RIDER_ARRIVED_AT_SELLER';
    return 'RIDER_HEADING_TO_SELLER';
  }
  if (order.dispatchStatus === 'SEARCHING' || order.dispatchStatus === 'OFFERED' || order.dispatchStatus === 'UNASSIGNED_QUEUE') {
    return 'RIDER_SEARCH_PENDING';
  }
  if (order.status === 'READY_FOR_PICKUP') return 'READY_FOR_PICKUP';
  if (order.status === 'PREPARING' || order.status === 'PACKED') return 'PREPARING';
  if (order.status === 'ACCEPTED') return 'SELLER_ACCEPTED';
  return 'ORDER_PLACED';
}

/**
 * Updates live tracking telemetry on an active order whenever a rider sends a real GPS update
 * or when status changes, and broadcasts securely to order:<id> and store:<id> rooms.
 */
async function updateOrderTrackingTelemetry({ order, riderCoords, updatedAt = new Date() }) {
  const store = order.store?._id ? order.store : await Store.findById(order.store).select('location name address').lean();
  const storeCoords = store?.location?.coordinates;
  const custCoords = order.deliveryAddress?.location?.coordinates;
  const prevCoords = order.trackingMeta?.riderLocation?.coordinates;

  let travelledDelta = 0;
  if (isValidCoordinates(prevCoords) && isValidCoordinates(riderCoords)) {
    const stepKm = haversineDistanceKm(prevCoords, riderCoords);
    if (stepKm > 0.01 && stepKm < 25) {
      travelledDelta = stepKm;
    }
  }

  const isPostPickup = ['PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(order.status);
  const [toStore, toCustomer] = await Promise.all([
    !isPostPickup && isValidCoordinates(riderCoords) && isValidCoordinates(storeCoords)
      ? computeRouteStats(riderCoords, storeCoords)
      : null,
    isPostPickup && isValidCoordinates(riderCoords) && isValidCoordinates(custCoords)
      ? computeRouteStats(riderCoords, custCoords)
      : isValidCoordinates(storeCoords) && isValidCoordinates(custCoords)
      ? computeRouteStats(storeCoords, custCoords)
      : null,
  ]);

  const riderToStoreKm = toStore?.distanceKm ?? null;
  const riderToStoreEtaMin = toStore?.etaMinutes ?? null;
  const riderToCustomerKm = toCustomer?.distanceKm ?? null;
  const riderToCustomerEtaMin = toCustomer?.etaMinutes ?? null;
  const totalEtaMin = isPostPickup
    ? riderToCustomerEtaMin
    : riderToStoreEtaMin !== null && riderToCustomerEtaMin !== null
    ? riderToStoreEtaMin + (store?.prepTimeMinutes || 0) + riderToCustomerEtaMin
    : null;

  const previousTrackingPhase = order.trackingMeta?.trackingPhase;
  const isMarkedAtStore =
    order.status === 'READY_FOR_PICKUP' &&
    previousTrackingPhase === 'RIDER_ARRIVED_AT_SELLER' &&
    isValidCoordinates(riderCoords) &&
    isValidCoordinates(storeCoords) &&
    haversineDistanceKm(riderCoords, storeCoords) <= 0.25;
  const trackingPhase = isMarkedAtStore
    ? 'RIDER_ARRIVED_AT_SELLER'
    : deriveTrackingPhase(order, riderToStoreKm, riderToCustomerKm);
  const activeRoute = isPostPickup ? toCustomer?.polyline : toStore?.polyline || toCustomer?.polyline || [];
  const routeProvider = isPostPickup
    ? toCustomer?.provider || ''
    : toStore?.provider || toCustomer?.provider || '';
  const expectedArrivalAt = Number.isFinite(totalEtaMin) ? new Date(Date.now() + totalEtaMin * 60 * 1000) : null;
  const isDelayed = expectedArrivalAt
    ? Date.now() > expectedArrivalAt.getTime() + 5 * 60 * 1000
    : false;

  order.trackingMeta = {
    trackingPhase,
    riderLocation: isValidCoordinates(riderCoords) ? { type: 'Point', coordinates: riderCoords } : order.trackingMeta?.riderLocation,
    lastLocationUpdatedAt: updatedAt,
    riderToStoreKm,
    riderToStoreEtaMin,
    riderToCustomerKm,
    riderToCustomerEtaMin,
    distanceTravelledKm: Number(((order.trackingMeta?.distanceTravelledKm || 0) + travelledDelta).toFixed(2)),
    routePolyline: activeRoute || [],
    routeProvider,
    expectedArrivalAt,
    isDelayed,
  };
  order.estimatedMinutes = totalEtaMin;
  await order.save();

  if (ioInstance) {
    const payload = {
      orderId: String(order._id),
      orderNumber: order.orderNumber,
      status: order.status,
      coordinates: riderCoords,
      updatedAt,
      trackingMeta: order.trackingMeta,
      estimatedMinutes: totalEtaMin,
    };
    const storeRoomId = order.store?._id || order.store;
    const riderRoomId = order.deliveryPartner?._id || order.deliveryPartner;
    ioInstance.to(`order:${order._id}`).emit('delivery:location_update', payload);
    ioInstance.to(`order:${order._id}`).emit('delivery:rider:location', payload);
    ioInstance.to(`order:${order._id}`).emit('RIDER_LOCATION_UPDATED', payload);
    if (storeRoomId) {
      ioInstance.to(`store:${storeRoomId}`).emit('delivery:location_update', payload);
      ioInstance.to(`store:${storeRoomId}`).emit('delivery:rider:location', payload);
      ioInstance.to(`store:${storeRoomId}`).emit('RIDER_LOCATION_UPDATED', payload);
    }
    if (riderRoomId) {
      ioInstance.to(`delivery:${riderRoomId}`).emit('delivery:location_update', payload);
    }
    if (trackingPhase === 'RIDER_ARRIVED_AT_SELLER' && previousTrackingPhase !== trackingPhase) {
      const arrivedPayload = { orderId: String(order._id), orderNumber: order.orderNumber, updatedAt };
      ioInstance.to(`order:${order._id}`).emit('delivery:pickup:arrived', arrivedPayload);
      if (storeRoomId) {
        ioInstance.to(`store:${storeRoomId}`).emit('delivery:pickup:arrived', arrivedPayload);
      }
      if (riderRoomId) {
        ioInstance.to(`delivery:${riderRoomId}`).emit('delivery:pickup:arrived', arrivedPayload);
      }
    }
  }

  return order.trackingMeta;
}

/**
 * Builds complete sanitized tracking snapshot for Customer or Seller live tracking screen.
 */
async function getOrderTrackingSnapshot(orderDoc) {
  const order = orderDoc.toObject ? orderDoc.toObject() : orderDoc;
  const store = order.store?._id ? order.store : await Store.findById(order.store).select('name address location prepTimeMinutes phone').lean();
  const rider = order.deliveryPartner;

  const storeCoords = store?.location?.coordinates || null;
  const custCoords = order.deliveryAddress?.location?.coordinates || null;
  const riderCoords = rider?.currentLocation?.coordinates || order.trackingMeta?.riderLocation?.coordinates || null;

  const isPostPickup = ['PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(order.status);
  let routeProvider = order.trackingMeta?.routeProvider || '';
  const hasVerifiedRoute = ['MAPBOX', 'GOOGLE_MAPS', 'OSRM'].includes(routeProvider);
  let riderToStoreKm = hasVerifiedRoute ? order.trackingMeta?.riderToStoreKm ?? null : null;
  let riderToStoreEtaMin = hasVerifiedRoute ? order.trackingMeta?.riderToStoreEtaMin ?? null : null;
  let riderToCustomerKm = hasVerifiedRoute ? order.trackingMeta?.riderToCustomerKm ?? null : null;
  let riderToCustomerEtaMin = hasVerifiedRoute ? order.trackingMeta?.riderToCustomerEtaMin ?? null : null;
  let routePolyline = ['MAPBOX', 'GOOGLE_MAPS', 'OSRM'].includes(routeProvider) ? order.trackingMeta?.routePolyline || [] : [];

  const lastUpdateMs = rider?.locationUpdatedAt
    ? new Date(rider.locationUpdatedAt).getTime()
    : order.trackingMeta?.lastLocationUpdatedAt
    ? new Date(order.trackingMeta.lastLocationUpdatedAt).getTime()
    : null;
  const isTerminal = ['DELIVERED', 'CANCELLED', 'REJECTED', 'REFUNDED'].includes(order.status);
  const storedRiderCoords = order.trackingMeta?.riderLocation?.coordinates;
  const hasFreshStoredRoute =
    routePolyline.length >= 2 &&
    (isTerminal ||
      (isValidCoordinates(storedRiderCoords) &&
        isValidCoordinates(riderCoords) &&
        haversineDistanceKm(storedRiderCoords, riderCoords) < 0.04));

  if (!hasFreshStoredRoute) {
    if (isValidCoordinates(riderCoords) && !isTerminal) {
      const [leg1, leg2] = await Promise.all([
        !isPostPickup && isValidCoordinates(storeCoords) ? computeRouteStats(riderCoords, storeCoords) : null,
        isPostPickup && isValidCoordinates(custCoords)
          ? computeRouteStats(riderCoords, custCoords)
          : isValidCoordinates(storeCoords) && isValidCoordinates(custCoords)
          ? computeRouteStats(storeCoords, custCoords)
          : null,
      ]);
      if (leg1) {
        riderToStoreKm = leg1.distanceKm;
        riderToStoreEtaMin = leg1.etaMinutes;
        if (!isPostPickup && !routePolyline.length) {
          routePolyline = leg1.polyline;
          routeProvider = leg1.provider;
        }
      }
      if (leg2) {
        riderToCustomerKm = leg2.distanceKm;
        riderToCustomerEtaMin = leg2.etaMinutes;
        if (isPostPickup || !routePolyline.length) {
          routePolyline = leg2.polyline;
          routeProvider = leg2.provider;
        }
      }
    } else if (!routePolyline.length && isValidCoordinates(storeCoords) && isValidCoordinates(custCoords)) {
      const fallbackRoute = await computeRouteStats(storeCoords, custCoords);
      if (fallbackRoute) {
        routePolyline = fallbackRoute.polyline;
        routeProvider = fallbackRoute.provider;
        riderToCustomerKm = fallbackRoute.distanceKm;
        riderToCustomerEtaMin = fallbackRoute.etaMinutes;
      }
    }
  }

  const staleGps = lastUpdateMs ? Date.now() - lastUpdateMs > 120 * 1000 : false;
  const isMarkedAtStore =
    order.status === 'READY_FOR_PICKUP' &&
    order.trackingMeta?.trackingPhase === 'RIDER_ARRIVED_AT_SELLER' &&
    lastUpdateMs &&
    Date.now() - lastUpdateMs <= 120 * 1000 &&
    isValidCoordinates(riderCoords) &&
    isValidCoordinates(storeCoords) &&
    haversineDistanceKm(riderCoords, storeCoords) <= 0.25;
  const trackingPhase = isMarkedAtStore
    ? 'RIDER_ARRIVED_AT_SELLER'
    : deriveTrackingPhase(order, riderToStoreKm, riderToCustomerKm);
  const estimatedMinutes = isPostPickup
    ? riderToCustomerEtaMin
    : riderToStoreEtaMin !== null && riderToCustomerEtaMin !== null
    ? riderToStoreEtaMin + (store?.prepTimeMinutes || 0) + riderToCustomerEtaMin
    : null;
  const expectedArrivalAt = Number.isFinite(estimatedMinutes)
    ? new Date(Date.now() + estimatedMinutes * 60 * 1000)
    : null;
  const isDelayed =
    order.status !== 'DELIVERED' && expectedArrivalAt
      ? Date.now() > expectedArrivalAt.getTime() + 5 * 60 * 1000
      : false;

  return {
    orderId: order._id,
    orderNumber: order.orderNumber,
    status: order.status,
    dispatchStatus: order.dispatchStatus,
    trackingPhase,
    estimatedMinutes,
    expectedArrivalAt,
    isDelayed,
    staleGps,
    lastLocationUpdatedAt: lastUpdateMs ? new Date(lastUpdateMs).toISOString() : null,
    distanceTravelledKm: order.trackingMeta?.distanceTravelledKm || 0,
    riderToStoreKm,
    riderToStoreEtaMin,
    riderToCustomerKm,
    riderToCustomerEtaMin,
    routeProvider,
    storeLocation: {
      lat: isValidCoordinates(storeCoords) ? storeCoords[1] : null,
      lng: isValidCoordinates(storeCoords) ? storeCoords[0] : null,
      name: store?.name,
      address: store?.address,
    },
    customerLocation: {
      lat: isValidCoordinates(custCoords) ? custCoords[1] : null,
      lng: isValidCoordinates(custCoords) ? custCoords[0] : null,
      city: order.deliveryAddress?.city,
      pincode: order.deliveryAddress?.pincode,
    },
    riderLocation: isValidCoordinates(riderCoords) ? { lat: riderCoords[1], lng: riderCoords[0] } : null,
    routePolyline,
    timeline: order.timeline || [],
  };
}

async function reverseGeocodeWithMapbox(lat, lng) {
  const numLat = Number(lat);
  const numLng = Number(lng);
  if (!env.mapboxApiKey || !isValidCoordinates([numLng, numLat])) {
    return null;
  }
  const cacheKey = `geocode:mb:${numLat.toFixed(4)}:${numLng.toFixed(4)}`;
  const cached = await cacheGet(cacheKey).catch(() => null);
  if (cached) return cached.unavailable ? null : cached;

  try {
    const url = `https://api.mapbox.com/search/geocode/v6/reverse?longitude=${encodeURIComponent(
      numLng
    )}&latitude=${encodeURIComponent(numLat)}&limit=1&access_token=${encodeURIComponent(env.mapboxApiKey)}`;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 2800);
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(t);
    if (!res.ok) {
      await cacheSet(cacheKey, { unavailable: true }, 60).catch(() => {});
      return null;
    }
    const json = await res.json();
    const feature = json?.features?.[0];
    const props = feature?.properties || {};
    const ctx = props?.context || {};
    const fullAddress =
      props.full_address ||
      [props.name, ctx.locality?.name || ctx.neighborhood?.name, ctx.place?.name, ctx.postcode?.name]
        .filter(Boolean)
        .join(', ');
    if (!fullAddress) return null;
    const out = {
      fullAddress,
      street: props.name || '',
      area: ctx.locality?.name || ctx.neighborhood?.name || '',
      city: ctx.place?.name || '',
      pincode: ctx.postcode?.name || '',
      provider: 'MAPBOX',
    };
    await cacheSet(cacheKey, out, 300).catch(() => {});
    return out;
  } catch {
    return null;
  }
}

module.exports = {
  setTrackingSocketIo,
  isValidCoordinates,
  computeRouteStats,
  reverseGeocodeWithMapbox,
  updateOrderTrackingTelemetry,
  getOrderTrackingSnapshot,
  deriveTrackingPhase,
};
