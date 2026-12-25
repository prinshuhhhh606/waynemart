import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

function createPinIcon(emoji, bg) {
  return L.divIcon({
    className: 'waynemart-custom-pin',
    html: `<div style="width:34px;height:34px;border-radius:9999px;background:${bg};color:#fff;display:flex;align-items:center;justify-content:center;font-size:16px;border:2px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,0.35);">${emoji}</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
}

export function LiveTrackingMap({
  storeLocation,
  customerLocation,
  riderLocation,
  lastLocationUpdatedAt,
  routePolyline,
  heightClass = 'h-72',
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);
  const fittedScopeRef = useRef('');
  const latestBoundsRef = useRef(null);

  const hasStore =
    storeLocation?.lat != null &&
    storeLocation?.lng != null &&
    Number.isFinite(Number(storeLocation.lat)) &&
    Number.isFinite(Number(storeLocation.lng));
  const hasCustomer =
    customerLocation?.lat != null &&
    customerLocation?.lng != null &&
    Number.isFinite(Number(customerLocation.lat)) &&
    Number.isFinite(Number(customerLocation.lng));
  const hasRider =
    riderLocation?.lat != null &&
    riderLocation?.lng != null &&
    Number.isFinite(Number(riderLocation.lat)) &&
    Number.isFinite(Number(riderLocation.lng));
  const hasMapCoordinates = hasStore || hasCustomer || hasRider;

  useEffect(() => {
    if (!hasMapCoordinates || !containerRef.current || mapRef.current) return;
    const initialCenter = hasRider
      ? [Number(riderLocation.lat), Number(riderLocation.lng)]
      : hasStore
      ? [Number(storeLocation.lat), Number(storeLocation.lng)]
      : [Number(customerLocation.lat), Number(customerLocation.lng)];

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: 14,
      zoomControl: true,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const resizeTimer = setTimeout(() => map.invalidateSize(), 240);
    const onResize = () => map.invalidateSize();
    window.addEventListener('resize', onResize);

    return () => {
      clearTimeout(resizeTimer);
      window.removeEventListener('resize', onResize);
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
      fittedScopeRef.current = '';
      latestBoundsRef.current = null;
    };
  }, [hasMapCoordinates]);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerRef.current;
    if (!hasMapCoordinates || !map || !group) return;

    group.clearLayers();
    const boundsPoints = [];

    if (hasStore) {
      const storePos = [Number(storeLocation.lat), Number(storeLocation.lng)];
      L.marker(storePos, { icon: createPinIcon('🏪', '#3a2218') })
        .bindPopup(`<strong>Pickup Store:</strong><br/>${storeLocation.label || storeLocation.name || 'WayneMart Hub'}`)
        .addTo(group);
      boundsPoints.push(storePos);
    }

    if (hasCustomer) {
      const custPos = [Number(customerLocation.lat), Number(customerLocation.lng)];
      L.marker(custPos, { icon: createPinIcon('🏠', '#15803d') })
        .bindPopup('<strong>Delivery Destination</strong>')
        .addTo(group);
      boundsPoints.push(custPos);
    }

    if (hasRider) {
      const rPos = [Number(riderLocation.lat), Number(riderLocation.lng)];
      const updatedLabel = lastLocationUpdatedAt
        ? `<br/><span style="font-size:11px;opacity:0.75;">Updated: ${new Date(lastLocationUpdatedAt).toLocaleTimeString()}</span>`
        : '';
      L.marker(rPos, { icon: createPinIcon('🛵', '#ea580c') })
        .bindPopup(`<strong>Delivery Partner (Live GPS)</strong><br/>${Number(rPos[0]).toFixed(5)}, ${Number(rPos[1]).toFixed(5)}${updatedLabel}`)
        .addTo(group);
      boundsPoints.push(rPos);
    }

    if (routePolyline && routePolyline.length >= 2) {
      const lineCoords = routePolyline.map(([lat, lng]) => [lat, lng]);
      L.polyline(lineCoords, { color: '#ea580c', weight: 4, opacity: 0.85, dashArray: '8 6' }).addTo(group);
    }

    if (boundsPoints.length >= 2) {
      const bounds = L.latLngBounds(boundsPoints);
      latestBoundsRef.current = bounds;
      const scopeKey = `${hasStore ? `${Number(storeLocation.lat).toFixed(4)},${Number(storeLocation.lng).toFixed(4)}` : 'no-store'}:${hasCustomer ? `${Number(customerLocation.lat).toFixed(4)},${Number(customerLocation.lng).toFixed(4)}` : 'no-cust'}:${hasRider ? 'rider' : 'no-rider'}`;
      if (fittedScopeRef.current !== scopeKey) {
        fittedScopeRef.current = scopeKey;
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 16 });
      }
    } else if (boundsPoints.length === 1) {
      latestBoundsRef.current = L.latLngBounds([boundsPoints[0], boundsPoints[0]]);
      map.setView(boundsPoints[0], 15);
    }
  }, [
    hasMapCoordinates,
    hasStore,
    hasCustomer,
    hasRider,
    storeLocation?.lat,
    storeLocation?.lng,
    customerLocation?.lat,
    customerLocation?.lng,
    riderLocation?.lat,
    riderLocation?.lng,
    lastLocationUpdatedAt,
    routePolyline,
  ]);

  if (!hasMapCoordinates) {
    return (
      <div
        className={`w-full ${heightClass} rounded-[24px] overflow-hidden border flex items-center justify-center p-6 text-center text-sm`}
        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
      >
        GPS coordinates are not saved for this order yet (add a map pin to your delivery address or wait for rider assignment).
      </div>
    );
  }

  return (
    <div className={`relative w-full ${heightClass} rounded-[24px] overflow-hidden border z-10`} style={{ borderColor: 'var(--border-subtle)' }}>
      <div ref={containerRef} className="w-full h-full" />
      {(!hasCustomer || !hasStore) && (
        <div className="pointer-events-none absolute bottom-2.5 left-2.5 z-[450] px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-950/85 text-amber-100">
          {!hasCustomer ? 'Customer address has no GPS pin (showing available pins)' : 'Store GPS pin missing (showing available pins)'}
        </div>
      )}
      <button
        type="button"
        onClick={() => {
          if (mapRef.current && latestBoundsRef.current) {
            mapRef.current.fitBounds(latestBoundsRef.current, { padding: [36, 36], maxZoom: 16 });
          }
        }}
        className="absolute top-2.5 right-2.5 z-[450] px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-black/75 text-white hover:bg-black cursor-pointer"
      >
        Center Map
      </button>
    </div>
  );
}
