import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Navigation, MapPin, Loader2, X } from 'lucide-react';

function createPinMarkerIcon() {
  return L.divIcon({
    className: 'waynemart-address-pin',
    html: `<div style="width:32px;height:32px;border-radius:9999px;background:#e1561f;color:#fff;display:flex;align-items:center;justify-content:center;font-size:15px;border:2.5px solid #fff;box-shadow:0 6px 14px rgba(0,0,0,0.35);">📍</div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 32],
  });
}

async function reverseGeocodeCoords(lat, lng) {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`,
      { headers: { Accept: 'application/json' } }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const addr = data?.address || {};
    const city = addr.city || addr.town || addr.village || addr.municipality || addr.state_district || '';
    const area = addr.suburb || addr.neighbourhood || addr.residential || addr.city_district || '';
    const street = addr.road || addr.pedestrian || addr.footway || '';
    const houseNumber = addr.house_number || '';
    const state = addr.state || '';
    const pincode = String(addr.postcode || '').replace(/\D/g, '').slice(0, 6);
    return {
      houseNumber,
      street,
      area,
      city,
      state,
      pincode: /^\d{6}$/.test(pincode) ? pincode : '',
      displayName: data.display_name || '',
    };
  } catch {
    return null;
  }
}

export function AddressMapPicker({
  lat,
  lng,
  onChangeCoordinates,
  onReverseGeocoded,
  heightClass = 'h-48',
  compact = false,
  buttonLabel = 'Use My Current Location',
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const [locating, setLocating] = useState(false);
  const [geoNote, setGeoNote] = useState('');

  const hasCoords =
    lat !== null &&
    lat !== undefined &&
    lng !== null &&
    lng !== undefined &&
    lat !== '' &&
    lng !== '' &&
    Number.isFinite(Number(lat)) &&
    Number.isFinite(Number(lng));

  const handlePinUpdate = async (nextLat, nextLng, shouldReverse = true) => {
    const cleanLat = Number(Number(nextLat).toFixed(6));
    const cleanLng = Number(Number(nextLng).toFixed(6));
    onChangeCoordinates?.(cleanLat, cleanLng);
    if (shouldReverse && onReverseGeocoded) {
      const resolved = await reverseGeocodeCoords(cleanLat, cleanLng);
      if (resolved) {
        onReverseGeocoded(resolved);
        setGeoNote('Address details pre-filled from pinned location. You can edit any field manually.');
      }
    }
  };

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter = hasCoords ? [Number(lat), Number(lng)] : [22.5937, 78.9629];
    const initialZoom = hasCoords ? 15 : 4;

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: initialZoom,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    map.on('click', (e) => {
      handlePinUpdate(e.latlng.lat, e.latlng.lng, true);
    });

    mapRef.current = map;

    const resizeTimer = setTimeout(() => map.invalidateSize(), 240);
    const onResize = () => map.invalidateSize();
    window.addEventListener('resize', onResize);

    return () => {
      clearTimeout(resizeTimer);
      window.removeEventListener('resize', onResize);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (hasCoords) {
      const pos = [Number(lat), Number(lng)];
      if (!markerRef.current) {
        const marker = L.marker(pos, { icon: createPinMarkerIcon(), draggable: true }).addTo(map);
        marker.on('dragend', () => {
          const ll = marker.getLatLng();
          handlePinUpdate(ll.lat, ll.lng, true);
        });
        markerRef.current = marker;
      } else {
        markerRef.current.setLatLng(pos);
      }
      map.setView(pos, Math.max(map.getZoom(), 15));
    } else if (markerRef.current) {
      map.removeLayer(markerRef.current);
      markerRef.current = null;
      map.setView([22.5937, 78.9629], 4);
    }
  }, [lat, lng, hasCoords]);

  const handleUseCurrentLocation = async () => {
    if (!navigator.geolocation) {
      setGeoNote('GPS is unavailable in this browser. Click on the map or enter a manual delivery address with a supported pincode.');
      return;
    }
    try {
      const permission = await navigator.permissions?.query({ name: 'geolocation' });
      if (permission?.state === 'denied') {
        setGeoNote('Browser GPS is blocked. Allow Location from Page Info, or continue with the manual address and pincode.');
        return;
      }
    } catch { /* Permissions API is optional. */ }
    setLocating(true);
    setGeoNote('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await handlePinUpdate(pos.coords.latitude, pos.coords.longitude, true);
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        setGeoNote('GPS unavailable. You can pin manually on the map or use a manual address with a supported pincode.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleUseCurrentLocation}
          disabled={locating}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold border bg-white cursor-pointer disabled:opacity-60"
        >
          {locating ? <Loader2 className="w-3.5 h-3.5 animate-spin text-orange-600" /> : <Navigation className="w-3.5 h-3.5 text-orange-600" />}
          {locating ? 'Detecting GPS...' : buttonLabel}
        </button>

        {hasCoords ? (
          <div className="flex items-center gap-2 text-[10px] font-semibold">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900">
              <MapPin className="w-3 h-3" /> {Number(lat).toFixed(4)}, {Number(lng).toFixed(4)}
            </span>
            <button
              type="button"
              onClick={() => {
                onChangeCoordinates?.(null, null);
                setGeoNote('GPS pin cleared. You can proceed with manual address or pick a new pin.');
              }}
              className="p-1 rounded-full hover:bg-black/10 cursor-pointer"
              title="Clear coordinates"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ) : (
          <span className="text-[10px] opacity-70">Optional: Click map or drag pin to set location</span>
        )}
      </div>

      <div
        ref={containerRef}
        className={`w-full ${heightClass} rounded-2xl overflow-hidden border z-0`}
        style={{ borderColor: 'var(--border-subtle)' }}
      />

      {!compact && !geoNote && (
        <p className="text-[10px] opacity-65">
          GPS is optional. Enter a full delivery address and supported pincode, or click the map to pin an exact location.
        </p>
      )}
      {geoNote && <p className="text-[11px] font-medium text-amber-800 bg-amber-50 px-2.5 py-1.5 rounded-xl">{geoNote}</p>}
    </div>
  );
}
