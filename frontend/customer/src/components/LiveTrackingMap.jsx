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
  routePolyline,
  heightClass = 'h-72',
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);
  const hasMapCoordinates =
    Number.isFinite(storeLocation?.lat) &&
    Number.isFinite(storeLocation?.lng) &&
    Number.isFinite(customerLocation?.lat) &&
    Number.isFinite(customerLocation?.lng);

  useEffect(() => {
    if (!hasMapCoordinates || !containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [storeLocation.lat, storeLocation.lng],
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
    };
  }, [hasMapCoordinates]);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerRef.current;
    if (!hasMapCoordinates || !map || !group) return;

    group.clearLayers();
    const boundsPoints = [];

    const storePos = [storeLocation.lat, storeLocation.lng];
    L.marker(storePos, { icon: createPinIcon('🏪', '#3a2218') })
      .bindPopup(`<strong>Pickup Store:</strong><br/>${storeLocation.label || 'WayneMart Hub'}`)
      .addTo(group);
    boundsPoints.push(storePos);

    const custPos = [customerLocation.lat, customerLocation.lng];
    L.marker(custPos, { icon: createPinIcon('🏠', '#15803d') })
      .bindPopup('<strong>Delivery Destination</strong>')
      .addTo(group);
    boundsPoints.push(custPos);

    if (riderLocation) {
      const rPos = [riderLocation.lat, riderLocation.lng];
      L.marker(rPos, { icon: createPinIcon('🛵', '#ea580c') })
        .bindPopup('<strong>Delivery Partner (Live GPS)</strong>')
        .addTo(group);
      boundsPoints.push(rPos);
    }

    if (routePolyline && routePolyline.length >= 2) {
      const lineCoords = routePolyline.map(([lat, lng]) => [lat, lng]);
      L.polyline(lineCoords, { color: '#ea580c', weight: 4, opacity: 0.85, dashArray: '8 6' }).addTo(group);
    }

    if (boundsPoints.length >= 2) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [36, 36], maxZoom: 16 });
    }
  }, [hasMapCoordinates, storeLocation?.lat, storeLocation?.lng, customerLocation?.lat, customerLocation?.lng, riderLocation?.lat, riderLocation?.lng, routePolyline]);

  if (!hasMapCoordinates) {
    return (
      <div
        className={`w-full ${heightClass} rounded-[24px] overflow-hidden border flex items-center justify-center p-6 text-center text-sm`}
        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
      >
        Store and customer GPS coordinates are required to show the live map.
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`w-full ${heightClass} rounded-[24px] overflow-hidden border z-10`}
      style={{ borderColor: 'var(--border-subtle)' }}
    />
  );
}
