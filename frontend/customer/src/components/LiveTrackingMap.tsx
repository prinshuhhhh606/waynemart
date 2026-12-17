import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

interface MapPoint {
  lat: number;
  lng: number;
  label?: string;
}

interface Props {
  storeLocation: MapPoint;
  customerLocation: MapPoint;
  riderLocation: MapPoint | null;
  routePolyline: Array<[number, number]>;
  heightClass?: string;
}

function createPinIcon(emoji: string, bg: string) {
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
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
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

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const boundsPoints: L.LatLngExpression[] = [];

    // Store Pickup Marker
    const storePos: L.LatLngExpression = [storeLocation.lat, storeLocation.lng];
    L.marker(storePos, { icon: createPinIcon('🏪', '#3a2218') })
      .bindPopup(`<strong>Pickup Store:</strong><br/>${storeLocation.label || 'WayneMart Hub'}`)
      .addTo(group);
    boundsPoints.push(storePos);

    // Customer Destination Marker
    const custPos: L.LatLngExpression = [customerLocation.lat, customerLocation.lng];
    L.marker(custPos, { icon: createPinIcon('🏠', '#15803d') })
      .bindPopup(`<strong>Delivery Destination</strong>`)
      .addTo(group);
    boundsPoints.push(custPos);

    // Moving Rider GPS Marker
    if (riderLocation) {
      const rPos: L.LatLngExpression = [riderLocation.lat, riderLocation.lng];
      L.marker(rPos, { icon: createPinIcon('🛵', '#ea580c') })
        .bindPopup(`<strong>Delivery Partner (Live GPS)</strong>`)
        .addTo(group);
      boundsPoints.push(rPos);
    }

    // Route Polyline
    const lineCoords: L.LatLngExpression[] =
      routePolyline && routePolyline.length >= 2
        ? routePolyline.map(([lat, lng]) => [lat, lng])
        : [storePos, ...(riderLocation ? ([[riderLocation.lat, riderLocation.lng]] as L.LatLngExpression[]) : []), custPos];

    L.polyline(lineCoords, { color: '#ea580c', weight: 4, opacity: 0.85, dashArray: '8 6' }).addTo(group);

    if (boundsPoints.length >= 2) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [36, 36], maxZoom: 16 });
    }
  }, [storeLocation.lat, storeLocation.lng, customerLocation.lat, customerLocation.lng, riderLocation?.lat, riderLocation?.lng, routePolyline]);

  return <div ref={containerRef} className={`w-full ${heightClass} rounded-[24px] overflow-hidden border z-10`} style={{ borderColor: 'var(--border-subtle)' }} />;
}
