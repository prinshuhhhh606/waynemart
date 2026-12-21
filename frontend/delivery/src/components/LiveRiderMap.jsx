import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

function createMarkerIcon(emoji, bg) {
  return L.divIcon({
    className: 'waynemart-rider-pin',
    html: `<div style="width:32px;height:32px;border-radius:9999px;background:${bg};color:#fff;display:flex;align-items:center;justify-content:center;font-size:15px;border:2.5px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,0.32);">${emoji}</div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });
}

export default function LiveRiderMap({
  riderCoords,
  accuracyMeters,
  gpsConfidence,
  isStaleLocation = false,
  locationLabel = '',
  isOnline,
  activeOrder,
}) {
  const mapHostRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);

  const hasRider =
    Array.isArray(riderCoords) &&
    riderCoords.length === 2 &&
    Number.isFinite(Number(riderCoords[0])) &&
    Number.isFinite(Number(riderCoords[1])) &&
    !(Number(riderCoords[0]) === 0 && Number(riderCoords[1]) === 0);

  useEffect(() => {
    if (!hasRider || !mapHostRef.current) return undefined;
    if (!mapRef.current) {
      mapRef.current = L.map(mapHostRef.current, { zoomControl: true, attributionControl: false }).setView(
        [Number(riderCoords[1]), Number(riderCoords[0])],
        15
      );
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(mapRef.current);
      layerGroupRef.current = L.layerGroup().addTo(mapRef.current);
    }

    const group = layerGroupRef.current;
    group.clearLayers();
    const boundsPoints = [];
    const lat = Number(riderCoords[1]);
    const lng = Number(riderCoords[0]);
    boundsPoints.push([lat, lng]);

    const markerColor = isStaleLocation
      ? '#6b7280'
      : gpsConfidence === 'WEAK'
      ? '#dc2626'
      : gpsConfidence === 'MODERATE'
      ? '#d97706'
      : isOnline
      ? '#15803d'
      : '#ea580c';

    L.marker([lat, lng], {
      icon: createMarkerIcon('🛵', markerColor),
    })
      .bindPopup(
        `<strong>${locationLabel || (isOnline ? 'Live Rider GPS' : 'Rider Position')}</strong><br/>${lat.toFixed(5)}, ${lng.toFixed(5)}<br/>Accuracy: ${
          Number.isFinite(Number(accuracyMeters)) ? `${Math.round(accuracyMeters)}m` : 'N/A'
        }${isStaleLocation ? '<br/><em>Stale / previous verified location</em>' : ''}`
      )
      .addTo(group);

    if (Number.isFinite(Number(accuracyMeters)) && Number(accuracyMeters) > 0) {
      L.circle([lat, lng], {
        radius: Math.min(Number(accuracyMeters), 5000),
        color: markerColor,
        fillColor: markerColor,
        fillOpacity: 0.14,
        weight: 1.5,
        dashArray: gpsConfidence === 'WEAK' || isStaleLocation ? '5, 5' : undefined,
      }).addTo(group);
    }

    const storeCoords = activeOrder?.store?.location?.coordinates;
    if (Array.isArray(storeCoords) && storeCoords.length === 2) {
      const sPt = [Number(storeCoords[1]), Number(storeCoords[0])];
      boundsPoints.push(sPt);
      L.marker(sPt, { icon: createMarkerIcon('🏪', '#4e2f21') })
        .bindPopup(`<strong>Pickup:</strong> ${activeOrder.store.name || 'Store'}`)
        .addTo(group);
    }

    const custCoords = activeOrder?.deliveryAddress?.location?.coordinates;
    if (Array.isArray(custCoords) && custCoords.length === 2) {
      const cPt = [Number(custCoords[1]), Number(custCoords[0])];
      boundsPoints.push(cPt);
      L.marker(cPt, { icon: createMarkerIcon('📍', '#2563eb') })
        .bindPopup(`<strong>Customer:</strong> ${activeOrder.deliveryAddress?.line1 || 'Drop'}`)
        .addTo(group);
    }

    if (boundsPoints.length > 1) {
      mapRef.current.fitBounds(boundsPoints, { padding: [28, 28], maxZoom: 16 });
    } else {
      mapRef.current.setView([lat, lng], 15);
    }
  }, [hasRider, riderCoords?.[0], riderCoords?.[1], accuracyMeters, isOnline, activeOrder?._id]);

  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerGroupRef.current = null;
      }
    };
  }, []);

  if (!hasRider) {
    return (
      <div className="h-52 rounded-2xl border flex items-center justify-center text-center p-4 text-xs opacity-75" style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
        Live GPS map will display your real position once browser location permission is granted and GPS coordinates are captured.
      </div>
    );
  }

  return (
    <div
      ref={mapHostRef}
      className="h-56 w-full rounded-2xl overflow-hidden border z-0"
      style={{ borderColor: 'var(--border-subtle)' }}
      aria-label="Live delivery partner GPS map"
    />
  );
}
