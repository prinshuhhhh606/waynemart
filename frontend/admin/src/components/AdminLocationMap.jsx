import { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const colors = { CUSTOMER: '#2563eb', STORE: '#16a34a', RIDER: '#f97316', OFFLINE: '#6b7280' };
const markerIcon = (color) => L.divIcon({
  className: 'admin-location-marker',
  html: `<span style="display:block;width:18px;height:18px;border-radius:50%;background:${color};border:3px solid white;box-shadow:0 1px 7px #0008"></span>`,
  iconSize: [18, 18], iconAnchor: [9, 9],
});

function FitMarkers({ locations }) {
  const map = useMap();
  useEffect(() => {
    const points = locations.map(x => x.coordinates || x.lastKnownCoordinates).filter(p => Array.isArray(p) && p.length === 2);
    if (points.length === 1) map.setView([points[0][1], points[0][0]], 13);
    else if (points.length > 1) map.fitBounds(points.map(p => [p[1], p[0]]), { padding: [36, 36], maxZoom: 14 });
  }, [locations, map]);
  return null;
}

export default function AdminLocationMap({ locations }) {
  return <div className="h-[520px] overflow-hidden rounded-2xl border shadow-sm">
    <MapContainer center={[20, 0]} zoom={2} scrollWheelZoom className="h-full w-full">
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <FitMarkers locations={locations} />
      {locations.map(item => {
        const coords = item.coordinates || item.lastKnownCoordinates;
        if (!Array.isArray(coords) || coords.length !== 2) return null;
        const stale = item.type === 'RIDER' && !item.gpsFresh;
        const lat = Number(coords[1]); const lng = Number(coords[0]);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
        return <Marker key={`${item.type}-${item.id}`} position={[lat, lng]} icon={markerIcon(stale ? colors.OFFLINE : colors[item.type])}>
          <Popup><div className="min-w-48 space-y-1"><strong>{item.name}</strong><div>{item.type} · {item.status}{stale ? ' · STALE / LAST KNOWN' : ''}</div><div>{item.address?.line1 || item.address?.street || item.address?.city || item.address?.area || 'Address unavailable'}</div><div>Lat {lat.toFixed(6)}, Lng {lng.toFixed(6)}</div>{item.type === 'RIDER' && <div>GPS accuracy: {item.accuracyMeters ?? 'unknown'} m<br/>Last GPS: {item.updatedAt ? new Date(item.updatedAt).toLocaleString() : 'unknown'}</div>}{item.orderNumber && <div>Order #{item.orderNumber}</div>}</div></Popup>
        </Marker>;
      })}
    </MapContainer>
  </div>;
}
