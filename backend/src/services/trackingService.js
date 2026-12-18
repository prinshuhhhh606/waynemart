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
 * Computes realistic road route polyline & duration using Google Directions (if configured),
 * OSRM public router, or road-tortuosity fallback when offline/sandboxed.
 */
async function computeRouteStats(fromCoords, toCoords) {
  if (!isValidCoordinates(fromCoords) || !isValidCoordinates(toCoords)) {
    return null;
  }

  const [lng1, lat1] = fromCoords.map(Number);
  const [lng2, lat2] = toCoords.map(Number);
  const routeKey = `route:${lat1.toFixed(3)},${lng1.toFixed(3)}:${lat2.toFixed(3)},${lng2.toFixed(3)}`;
  const cachedRoute = await cacheGet(routeKey).catch(() => null);
  if (cachedRoute) return cachedRoute;

  // 1. Google Maps Directions API if key is configured
  if (env.googleMapsApiKey) {
    try {
      const url = `https://maps.googleapis.com/maps/api/directions/json?origin=${lat1},${lng1}&destination=${lat2},${lng2}&departure_time=now&key=${env.googleMapsApiKey}`;
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 3500);
      const res = await fetch(url, { signal: ctrl.signal });
      clearTimeout(t);
      const json = await res.json();
      const leg = json?.routes?.[0]?.legs?.[0];
      if (leg) {
        const distanceKm = Number(((leg.distance?.value || 1000) / 1000).toFixed(2));
        const durationSec = leg.duration_in_traffic?.value || leg.duration?.value || 600;
        const etaMinutes = Math.max(1, Math.round(durationSec / 60));
        const polyline = [
          [lat1, lng1],
          ...((leg.steps || []).map((s) => [s.end_location.lat, s.end_location.lng])),
        ];
        const out = { distanceKm, etaMinutes, polyline, provider: 'GOOGLE_MAPS' };
        await cacheSet(routeKey, out, 30).catch(() => {});
        return out;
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
      if (route) {
        const distanceKm = Number((route.distance / 1000).toFixed(2));
        const etaMinutes = Math.max(1, Math.round(route.duration / 60));
        const polyline = (route.geometry?.coordinates || []).map(([lng, lat]) => [lat, lng]);
        const out = { distanceKm, etaMinutes, polyline, provider: 'OSRM' };
        await cacheSet(routeKey, out, 30).catch(() => {});
        return out;
      }
    }
  } catch {
    // offline/sandbox fallback below
  }

  // 3. Realistic urban road factor fallback (1.32x haversine at ~22 km/h urban speed)
  const straightKm = haversineDistanceKm([lng1, lat1], [lng2, lat2]);
  const distanceKm = Number((straightKm * 1.32).toFixed(2));
  const etaMinutes = Math.max(2, Math.round((distanceKm / 22) * 60));
  const midLat = (lat1 + lat2) / 2 + (lng2 - lng1) * 0.08;
  const midLng = (lng1 + lng2) / 2 - (lat2 - lat1) * 0.08;
  const fallback = {
    distanceKm,
    etaMinutes,
    polyline: [
      [lat1, lng1],
      [Number(midLat.toFixed(6)), Number(midLng.toFixed(6))],
      [lat2, lng2],
    ],
    provider: 'ROAD_ESTIMATE',
  };
  await cacheSet(routeKey, fallback, 20).catch(() => {});
  return fallback;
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
    isValidCoordinates(riderCoords) && isValidCoordinates(custCoords)
      ? computeRouteStats(riderCoords, custCoords)
      : isValidCoordinates(storeCoords) && isValidCoordinates(custCoords)
      ? computeRouteStats(storeCoords, custCoords)
      : null,
  ]);

  const riderToStoreKm = toStore?.distanceKm ?? order.trackingMeta?.riderToStoreKm ?? null;
  const riderToStoreEtaMin = toStore?.etaMinutes ?? order.trackingMeta?.riderToStoreEtaMin ?? null;
  const riderToCustomerKm = toCustomer?.distanceKm ?? order.trackingMeta?.riderToCustomerKm ?? null;
  const totalEtaMin = isPostPickup
    ? riderToCustomerEtaOrDefault(toCustomer?.etaMinutes, order.estimatedMinutes)
    : (riderToStoreEtaMin || 4) + (store?.prepTimeMinutes || 5) + (toCustomer?.etaMinutes || 8);

  const trackingPhase = deriveTrackingPhase(order, riderToStoreKm, riderToCustomerKm);
  const activeRoute = isPostPickup ? toCustomer?.polyline : toStore?.polyline || toCustomer?.polyline || [];
  const expectedArrivalAt = new Date(Date.now() + totalEtaMin * 60 * 1000);
  const isDelayed = order.estimatedDeliveryAt ? Date.now() > new Date(order.estimatedDeliveryAt).getTime() + 5 * 60 * 1000 : false;

  order.trackingMeta = {
    trackingPhase,
    riderLocation: isValidCoordinates(riderCoords) ? { type: 'Point', coordinates: riderCoords } : order.trackingMeta?.riderLocation,
    lastLocationUpdatedAt: updatedAt,
    riderToStoreKm,
    riderToStoreEtaMin,
    riderToCustomerKm,
    riderToCustomerEtaMin: toCustomer?.etaMinutes ?? totalEtaMin,
    distanceTravelledKm: Number(((order.trackingMeta?.distanceTravelledKm || 0) + travelledDelta).toFixed(2)),
    routePolyline: activeRoute || [],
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
    ioInstance.to(`order:${order._id}`).emit('delivery:location_update', payload);
    ioInstance.to(`order:${order._id}`).emit('RIDER_LOCATION_UPDATED', payload);
    ioInstance.to(`store:${order.store?._id || order.store}`).emit('RIDER_LOCATION_UPDATED', payload);
  }

  return order.trackingMeta;
}

function riderToCustomerEtaOrDefault(eta, fallback) {
  return eta && eta > 0 ? eta : Math.max(3, fallback || 12);
}

/**
 * Builds complete sanitized tracking snapshot for Customer or Seller live tracking screen.
 */
async function getOrderTrackingSnapshot(orderDoc) {
  const order = orderDoc.toObject ? orderDoc.toObject() : orderDoc;
  const store = order.store?._id ? order.store : await Store.findById(order.store).select('name address location prepTimeMinutes phone').lean();
  const rider = order.deliveryPartner;

  const storeCoords = store?.location?.coordinates || [77.6408, 12.9784];
  const custCoords = order.deliveryAddress?.location?.coordinates || [77.6412, 12.9718];
  const riderCoords = rider?.currentLocation?.coordinates || order.trackingMeta?.riderLocation?.coordinates || null;

  const isPostPickup = ['PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(order.status);
  let riderToStoreKm = order.trackingMeta?.riderToStoreKm ?? null;
  let riderToStoreEtaMin = order.trackingMeta?.riderToStoreEtaMin ?? null;
  let riderToCustomerKm = order.trackingMeta?.riderToCustomerKm ?? null;
  let riderToCustomerEtaMin = order.trackingMeta?.riderToCustomerEtaMin ?? null;
  let routePolyline = order.trackingMeta?.routePolyline || [];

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
        isValidCoordinates(custCoords) ? computeRouteStats(riderCoords, custCoords) : null,
      ]);
      if (leg1) {
        riderToStoreKm = leg1.distanceKm;
        riderToStoreEtaMin = leg1.etaMinutes;
        if (!routePolyline.length) routePolyline = leg1.polyline;
      }
      if (leg2) {
        riderToCustomerKm = leg2.distanceKm;
        riderToCustomerEtaMin = leg2.etaMinutes;
        if (isPostPickup || !routePolyline.length) routePolyline = leg2.polyline;
      }
    } else if (!routePolyline.length && isValidCoordinates(storeCoords) && isValidCoordinates(custCoords)) {
      const fallbackRoute = await computeRouteStats(storeCoords, custCoords);
      if (fallbackRoute) {
        routePolyline = fallbackRoute.polyline;
        riderToCustomerKm = fallbackRoute.distanceKm;
        riderToCustomerEtaMin = fallbackRoute.etaMinutes;
      }
    }
  }

  const staleGps = lastUpdateMs ? Date.now() - lastUpdateMs > 120 * 1000 : false;
  const trackingPhase = deriveTrackingPhase(order, riderToStoreKm, riderToCustomerKm);
  const isDelayed = order.estimatedDeliveryAt
    ? Date.now() > new Date(order.estimatedDeliveryAt).getTime() + 5 * 60 * 1000 && order.status !== 'DELIVERED'
    : false;

  return {
    orderId: order._id,
    orderNumber: order.orderNumber,
    status: order.status,
    dispatchStatus: order.dispatchStatus,
    trackingPhase,
    estimatedMinutes: isPostPickup ? riderToCustomerEtaMin || order.estimatedMinutes : order.estimatedMinutes,
    expectedArrivalAt: order.trackingMeta?.expectedArrivalAt || order.estimatedDeliveryAt,
    isDelayed,
    staleGps,
    lastLocationUpdatedAt: lastUpdateMs ? new Date(lastUpdateMs).toISOString() : null,
    distanceTravelledKm: order.trackingMeta?.distanceTravelledKm || 0,
    riderToStoreKm,
    riderToStoreEtaMin,
    riderToCustomerKm,
    riderToCustomerEtaMin,
    storeLocation: { lat: storeCoords[1], lng: storeCoords[0], name: store?.name, address: store?.address },
    customerLocation: { lat: custCoords[1], lng: custCoords[0], city: order.deliveryAddress?.city, pincode: order.deliveryAddress?.pincode },
    riderLocation: isValidCoordinates(riderCoords) ? { lat: riderCoords[1], lng: riderCoords[0] } : null,
    routePolyline,
    timeline: order.timeline || [],
  };
}

module.exports = {
  setTrackingSocketIo,
  isValidCoordinates,
  computeRouteStats,
  updateOrderTrackingTelemetry,
  getOrderTrackingSnapshot,
  deriveTrackingPhase,
};
