const CityZone = require('../models/CityZone');
const CityLaunch = require('../models/CityLaunch');
const { hasValidGeoPoint } = require('./addressValidationService');
const { haversineDistanceKm } = require('./pricingService');

function cityKey(city, state = '') {
  return `${String(city || '').trim().toLocaleLowerCase().replace(/\s+/g, ' ')}|${String(state || '').trim().toLocaleLowerCase().replace(/\s+/g, ' ')}`;
}

function pointInRing(point, ring) {
  const [x, y] = point;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]; const [xj, yj] = ring[j];
    const crosses = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / ((yj - yi) || Number.EPSILON) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

function validRing(ring) {
  return Array.isArray(ring) && ring.length >= 4 &&
    ring.every((point) => Array.isArray(point) && point.length === 2 &&
      Number.isFinite(Number(point[0])) && Number.isFinite(Number(point[1])) &&
      Number(point[0]) >= -180 && Number(point[0]) <= 180 && Number(point[1]) >= -90 && Number(point[1]) <= 90) &&
    ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1];
}

function pointInPolygon(coordinates, point) {
  if (!Array.isArray(coordinates) || !validRing(coordinates[0]) || !pointInRing(point, coordinates[0])) return false;
  return !coordinates.slice(1).some((ring) => validRing(ring) && pointInRing(point, ring));
}

function pointInGeometry(geometry, point) {
  if (!geometry || !Array.isArray(point) || point.length !== 2) return false;
  if (geometry.type === 'Polygon') return pointInPolygon(geometry.coordinates, point);
  if (geometry.type === 'MultiPolygon') return Array.isArray(geometry.coordinates) && geometry.coordinates.some((polygon) => pointInPolygon(polygon, point));
  return false;
}

function zoneContainsCoordinates(zone, coordinates) {
  if (!zone || !Array.isArray(coordinates) || coordinates.length !== 2) return false;
  const polygon = zone.geofencePolygon;
  if (polygon?.type && ['Polygon', 'MultiPolygon'].includes(polygon.type)) return pointInGeometry(polygon, coordinates);
  if (!hasValidGeoPoint(zone.center) || !Number.isFinite(Number(zone.radiusKm)) || Number(zone.radiusKm) <= 0) return false;
  return haversineDistanceKm(zone.center.coordinates, coordinates) <= Number(zone.radiusKm);
}

async function findMatchingActiveZone({ coordinates, pincode, city, session }) {
  if (!Array.isArray(coordinates) || coordinates.length !== 2) return null;
  const geoPoint = { type: 'Point', coordinates };
  const zoneQuery = CityZone.find({
    isActive: true,
    $or: [
      { geofencePolygon: { $geoIntersects: { $geometry: geoPoint } } },
      { center: { $geoWithin: { $centerSphere: [coordinates, 50 / 6378.1] } } },
    ],
  }).lean();
  const launchQuery = CityLaunch.find({ isQuickCommerceActive: true }).lean();
  if (session) { zoneQuery.session(session); launchQuery.session(session); }
  const [zones, launches] = await Promise.all([zoneQuery, launchQuery]);
  const liveCityKeys = new Set(launches.map((launch) => cityKey(launch.city, launch.state)));
  return zones.filter((zone) => liveCityKeys.has(cityKey(zone.city, zone.state)) && (!city || String(zone.city).trim().toLowerCase() === String(city).trim().toLowerCase()) && (!pincode || !zone.pincodes?.length || zone.pincodes.includes(String(pincode))) && zoneContainsCoordinates(zone, coordinates)).sort((a, b) => {
    const aCity = city && String(a.city).trim().toLowerCase() === String(city).trim().toLowerCase() ? 1 : 0;
    const bCity = city && String(b.city).trim().toLowerCase() === String(city).trim().toLowerCase() ? 1 : 0;
    if (aCity !== bCity) return bCity - aCity;
    const aPolygon = a.geofencePolygon?.type === 'Polygon' ? 1 : 0;
    const bPolygon = b.geofencePolygon?.type === 'Polygon' ? 1 : 0;
    if (aPolygon !== bPolygon) return bPolygon - aPolygon;
    return Number(a.radiusKm || Infinity) - Number(b.radiusKm || Infinity) || String(a._id).localeCompare(String(b._id));
  })[0] || null;
}

module.exports = { cityKey, pointInRing, pointInPolygon, pointInGeometry, zoneContainsCoordinates, findMatchingActiveZone };
