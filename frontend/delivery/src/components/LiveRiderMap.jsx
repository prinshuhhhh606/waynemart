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

function getTileLayerConfig(mapboxToken) {
  const token = String(mapboxToken || '').trim();
  if (token.startsWith('pk.')) {
    return {
      provider: 'MAPBOX',
      url: `https://api.mapbox.com/styles/v1/mapbox/streets-v12/tiles/256/{z}/{x}/{y}@2x?access_token=${encodeURIComponent(token)}`,
      options: {
        maxZoom: 19,
        tileSize: 256,
        attribution: '© Mapbox © OpenStreetMap',
      },
    };
  }
  return {
    provider: 'OSM',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    options: { maxZoom: 19, attribution: '© OpenStreetMap' },
  };
}

export default function LiveRiderMap({
  riderCoords,
  accuracyMeters,
  gpsConfidence,
  isStaleLocation = false,
  locationLabel = '',
  resolvedAddress = null,
  mapboxToken = '',
  isOnline,
  activeOrder,
  onPickFallbackLocation = null,
}) {
  const mapHostRef = useRef(null);
  const mapRef = useRef(null);
  const tileLayerRef = useRef(null);
  const tileProviderRef = useRef('');
  const layerGroupRef = useRef(null);
  const pickHandlerRef = useRef(onPickFallbackLocation);

  useEffect(() => {
    pickHandlerRef.current = onPickFallbackLocation;
  }, [onPickFallbackLocation]);

  const hasRider =
    Array.isArray(riderCoords) &&
    riderCoords.length === 2 &&
    Number.isFinite(Number(riderCoords[0])) &&
    Number.isFinite(Number(riderCoords[1])) &&
    !(Number(riderCoords[0]) === 0 && Number(riderCoords[1]) === 0);

  useEffect(() => {
    if (!hasRider || !mapHostRef.current) return undefined;
    if (!mapRef.current) {
      mapRef.current = L.map(mapHostRef.current, { zoomControl: true, attributionControl: true }).setView(
        [Number(riderCoords[1]), Number(riderCoords[0])],
        15
      );
      layerGroupRef.current = L.layerGroup().addTo(mapRef.current);
      mapRef.current.on('click', (evt) => {
        if (typeof pickHandlerRef.current === 'function' && evt?.latlng) {
          pickHandlerRef.current(Number(evt.latlng.lat.toFixed(6)), Number(evt.latlng.lng.toFixed(6)));
        }
      });
    }

    const nextTile = getTileLayerConfig(mapboxToken);
    if (!tileLayerRef.current || tileProviderRef.current !== nextTile.provider) {
      if (tileLayerRef.current) {
        mapRef.current.removeLayer(tileLayerRef.current);
      }
      const nextLayer = L.tileLayer(nextTile.url, nextTile.options);
      if (nextTile.provider === 'MAPBOX') {
        nextLayer.once('tileerror', () => {
          if (!mapRef.current || tileLayerRef.current !== nextLayer) return;
          mapRef.current.removeLayer(nextLayer);
          const osmFallback = getTileLayerConfig('');
          const osmLayer = L.tileLayer(osmFallback.url, osmFallback.options).addTo(mapRef.current);
          tileLayerRef.current = osmLayer;
          tileProviderRef.current = 'OSM';
        });
      }
      nextLayer.addTo(mapRef.current);
      tileLayerRef.current = nextLayer;
      tileProviderRef.current = nextTile.provider;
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

    const addressLine = resolvedAddress?.fullAddress
      ? `<br/><span>${resolvedAddress.fullAddress}</span>`
      : '';

    L.marker([lat, lng], {
      icon: createMarkerIcon('🛵', markerColor),
    })
      .bindPopup(
        `<strong>${locationLabel || (isOnline ? 'Live Rider GPS' : 'Rider Position')}</strong><br/>${lat.toFixed(5)}, ${lng.toFixed(5)}${addressLine}<br/>Accuracy: ${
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

    const polyline = activeOrder?.trackingMeta?.routePolyline;
    if (Array.isArray(polyline) && polyline.length >= 2) {
      const isOutForDelivery = ['PICKED_UP', 'OUT_FOR_DELIVERY'].includes(activeOrder?.status);
      L.polyline(polyline, {
        color: isOutForDelivery ? '#2563eb' : '#ea580c',
        weight: 4,
        opacity: 0.85,
      }).addTo(group);
      polyline.forEach((pt) => {
        if (Array.isArray(pt) && pt.length === 2) boundsPoints.push(pt);
      });
    }

    if (boundsPoints.length > 1) {
      mapRef.current.fitBounds(boundsPoints, { padding: [28, 28], maxZoom: 16 });
    } else {
      mapRef.current.setView([lat, lng], 15);
    }
  }, [
    hasRider,
    riderCoords?.[0],
    riderCoords?.[1],
    accuracyMeters,
    gpsConfidence,
    isStaleLocation,
    locationLabel,
    resolvedAddress?.fullAddress,
    mapboxToken,
    isOnline,
    activeOrder?._id,
    activeOrder?.status,
    activeOrder?.trackingMeta?.routePolyline?.length,
  ]);

  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        tileLayerRef.current = null;
        tileProviderRef.current = '';
        layerGroupRef.current = null;
      }
    };
  }, []);

  if (!hasRider) {
    return (
      <div
        className="h-52 rounded-2xl border flex items-center justify-center text-center p-4 text-xs opacity-75"
        style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
      >
        Live {String(mapboxToken || '').startsWith('pk.') ? 'Mapbox' : 'GPS'} map will display your real position once browser location permission is granted and GPS coordinates are captured.
      </div>
    );
  }

  return (
    <div className="relative h-56 w-full rounded-2xl overflow-hidden border z-0" style={{ borderColor: 'var(--border-subtle)' }}>
      <div ref={mapHostRef} className="h-full w-full" aria-label="Live delivery partner GPS map" />
      <div className="pointer-events-none absolute top-2 right-2 z-[400] flex flex-wrap gap-1.5">
        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-black/75 text-white backdrop-blur-xs">
          {String(mapboxToken || '').startsWith('pk.') ? 'Mapbox Streets Live' : 'Map Tiles'}
        </span>
        {activeOrder?.trackingMeta?.routeProvider && (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-700/90 text-white">
            {activeOrder.trackingMeta.routeProvider} Route
          </span>
        )}
      </div>
    </div>
  );
}
