const CityLaunch = require('../models/CityLaunch');
const CityZone = require('../models/CityZone');
const { cityKey, pointInGeometry, zoneContainsCoordinates, findMatchingActiveZone } = require('./storeZoneService');

function createCoverageError(status, code, message) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

function isValidPolygonGeometry(geometry) {
  if (!geometry || !['Polygon', 'MultiPolygon'].includes(geometry.type)) return false;
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  if (!Array.isArray(polygons) || !polygons.length) return false;
  return polygons.every((polygon) => Array.isArray(polygon) && polygon.length > 0 && polygon.every((ring) =>
    Array.isArray(ring) && ring.length >= 4 &&
    ring.every((point) => Array.isArray(point) && point.length === 2 && Number.isFinite(point[0]) && Number.isFinite(point[1]) && point[0] >= -180 && point[0] <= 180 && point[1] >= -90 && point[1] <= 90) &&
    new Set(ring.slice(0, -1).map((point) => `${point[0]},${point[1]}`)).size >= 3 &&
    ring[0][0] === ring[ring.length - 1][0] &&
    ring[0][1] === ring[ring.length - 1][1]
  ));
}

async function findCityLaunch(city, state = '') {
  if (!String(city || '').trim()) return null;
  const key = cityKey(city, state);
  let launch = await CityLaunch.findOne({ cityKey: key }).lean();
  if (!launch) {
    const query = { city: new RegExp(`^${String(city).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') };
    if (state) query.state = new RegExp(`^${String(state).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    launch = await CityLaunch.findOne(query).lean();
  }
  return launch;
}

async function findCityForCoordinates(coordinates) {
  const geoPoint = { type: 'Point', coordinates };
  const launches = await CityLaunch.find({ boundary: { $geoIntersects: { $geometry: geoPoint } } }).lean();
  const matchingBoundary = launches
    .filter((launch) => launch.boundary && pointInGeometry(launch.boundary, coordinates))
    .sort((a, b) => Number(Boolean(b.isQuickCommerceActive)) - Number(Boolean(a.isQuickCommerceActive)))[0];
  if (matchingBoundary) return matchingBoundary;

  const zones = await CityZone.find({
    $or: [
      { geofencePolygon: { $geoIntersects: { $geometry: geoPoint } } },
      { center: { $geoWithin: { $centerSphere: [coordinates, 50 / 6378.1] } } },
    ],
  }).lean();
  const zone = zones
    .filter((candidate) => zoneContainsCoordinates(candidate, coordinates))
    .sort((a, b) => Number(a.radiusKm || Infinity) - Number(b.radiusKm || Infinity))[0];
  if (!zone) return null;
  // A city launch can be active with service zones but no city boundary yet.
  // In that case it is absent from the boundary-intersection query above.
  const matchingLaunch = launches.find((launch) => cityKey(launch.city, launch.state) === cityKey(zone.city, zone.state))
    || await findCityLaunch(zone.city, zone.state);
  if (matchingLaunch) return matchingLaunch;
  if (zone) return { city: zone.city, state: zone.state, cityKey: cityKey(zone.city, zone.state), isQuickCommerceActive: false };
  return null;
}

async function findLaunchedCityForCoordinates(coordinates) {
  const city = await findCityForCoordinates(coordinates);
  return city?.isQuickCommerceActive ? city : null;
}

async function getCustomerDeliveryCoverage({ coordinates, city = '', state = '', pincode = '' }) {
  if (!Array.isArray(coordinates) || coordinates.length !== 2) {
    if (String(city).trim() && /^\d{6}$/.test(String(pincode))) {
      const cityLaunch = await findCityLaunch(city, state);
      if (!cityLaunch?.isQuickCommerceActive) {
        const cityName = cityLaunch?.city || city;
        throw createCoverageError(400, 'CITY_NOT_LAUNCHED', `Quick Commerce has not launched in ${cityName}${cityLaunch?.state ? `, ${cityLaunch.state}` : ''}.`);
      }
      const cityZones = await CityZone.find({ isActive: true, pincodes: pincode }).lean();
      const zone = cityZones.find((candidate) => cityKey(candidate.city, candidate.state) === cityKey(cityLaunch.city, cityLaunch.state));
      if (zone) return { launch: cityLaunch, zone, locationSource: 'PINCODE' };
      throw createCoverageError(400, 'CUSTOMER_OUTSIDE_SERVICE_ZONE', 'This pincode is outside active delivery coverage. Choose an in-service pincode.');
    }
    throw createCoverageError(400, 'CUSTOMER_GPS_REQUIRED', 'Choose your delivery location on the map or allow location access before checkout.');
  }
  let launch = await findCityForCoordinates(coordinates);
  if (!launch && city) launch = await findCityLaunch(city, state);
  if (!launch || !launch.isQuickCommerceActive) {
    const cityName = launch?.city || city;
    const stateName = launch?.state || state;
    throw createCoverageError(400, 'CITY_NOT_LAUNCHED', cityName ? `Quick Commerce has not launched in ${cityName}${stateName ? `, ${stateName}` : ''}.` : 'Quick Commerce is not available at this location yet.');
  }
  if (launch.boundary && !pointInGeometry(launch.boundary, coordinates)) {
    throw createCoverageError(400, 'CUSTOMER_OUTSIDE_CITY', 'Your selected GPS pin is outside the launched city boundary.');
  }
  const zone = await findMatchingActiveZone({ coordinates, city: launch.city });
  const matchingZone = zone && (!zone.state || cityKey(zone.city, zone.state) === cityKey(launch.city, launch.state)) ? zone : null;
  if (!matchingZone) {
    throw createCoverageError(400, 'CUSTOMER_OUTSIDE_SERVICE_ZONE', 'Your selected location is outside active delivery service coverage. Choose another map pin or address.');
  }
  return { launch, zone: matchingZone };
}

async function getStoreDeliveryCoverage(store) {
  const coordinates = store?.location?.coordinates;
  if (!Array.isArray(coordinates) || coordinates.length !== 2) {
    throw createCoverageError(400, 'STORE_GPS_REQUIRED', 'Store GPS is missing or invalid.');
  }
  const launch = await findCityLaunch(store.address?.city, store.address?.state);
  if (!launch || !launch.isQuickCommerceActive) {
    throw createCoverageError(400, 'CITY_NOT_LAUNCHED', `Quick Commerce is not launched in ${store.address?.city || 'this city'}. The seller can still use marketplace features.`);
  }
  if (launch.boundary && !pointInGeometry(launch.boundary, coordinates)) {
    throw createCoverageError(400, 'STORE_OUTSIDE_CITY', 'Store GPS pin is outside the configured city boundary.');
  }
  const zone = store.cityZone
    ? await CityZone.findOne({ _id: store.cityZone, isActive: true }).lean()
    : null;
  if (!zone || cityKey(zone.city, zone.state) !== cityKey(launch.city, launch.state) || !zoneContainsCoordinates(zone, coordinates)) {
    throw createCoverageError(400, 'STORE_OUTSIDE_SERVICE_ZONE', 'Store GPS is not covered by an active service zone in its launched city.');
  }
  return { launch, zone };
}

module.exports = {
  createCoverageError,
  isValidPolygonGeometry,
  findCityLaunch,
  findCityForCoordinates,
  findLaunchedCityForCoordinates,
  getCustomerDeliveryCoverage,
  getStoreDeliveryCoverage,
};
