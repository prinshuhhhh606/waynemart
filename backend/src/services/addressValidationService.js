/**
 * Dynamic Address & Geospatial Coordinate Validation Helpers.
 * Enforces strict backend validation with zero hardcoded city, pincode, or GPS defaults.
 */

function normalizePincode(pincode) {
  const cleaned = String(pincode ?? '').replace(/\s+/g, '').trim();
  if (!/^\d{6}$/.test(cleaned)) {
    const err = new Error('Please enter a valid 6-digit PIN code');
    err.status = 400;
    err.code = 'INVALID_PINCODE';
    throw err;
  }
  return cleaned;
}

function normalizePhoneNumber(phone, { required = false } = {}) {
  const raw = String(phone ?? '').trim();
  if (!raw) {
    if (required) {
      const err = new Error('Valid 10-digit mobile number is required');
      err.status = 400;
      err.code = 'INVALID_PHONE';
      throw err;
    }
    return '';
  }
  const digits = raw.replace(/\D/g, '');
  const normalized = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  if (!/^\d{10}$/.test(normalized)) {
    const err = new Error('Please enter a valid 10-digit mobile number');
    err.status = 400;
    err.code = 'INVALID_PHONE';
    throw err;
  }
  return normalized;
}

function isValidCoordinatePair(lat, lng) {
  if (lat === undefined || lat === null || lat === '' || lng === undefined || lng === null || lng === '') {
    return false;
  }
  const latNum = Number(lat);
  const lngNum = Number(lng);
  if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) return false;
  if (latNum < -90 || latNum > 90 || lngNum < -180 || lngNum > 180) return false;
  if (latNum === 0 && lngNum === 0) return false;
  return true;
}

function hasValidGeoPoint(location) {
  if (!location || location.type !== 'Point' || !Array.isArray(location.coordinates) || location.coordinates.length !== 2) {
    return false;
  }
  const [lng, lat] = location.coordinates;
  return isValidCoordinatePair(lat, lng);
}

/**
 * Validates optional [lat, lng] without inventing fake coordinates when omitted.
 * Returns [lng, lat] (GeoJSON Point order) or null if omitted.
 */
function parseOptionalCoordinates(lat, lng) {
  const hasLat = lat !== undefined && lat !== null && String(lat).trim() !== '';
  const hasLng = lng !== undefined && lng !== null && String(lng).trim() !== '';
  if (!hasLat && !hasLng) return null;

  if (hasLat !== hasLng || !isValidCoordinatePair(lat, lng)) {
    const err = new Error('Invalid GPS coordinates provided. Please re-select your location on the map.');
    err.status = 400;
    err.code = 'INVALID_COORDINATES';
    throw err;
  }

  return [Number(Number(lng).toFixed(6)), Number(Number(lat).toFixed(6))];
}

function buildStructuredAddress(raw = {}, { isStore = false } = {}) {
  if (!raw || typeof raw !== 'object') {
    const err = new Error('Address details are required');
    err.status = 400;
    err.code = 'ADDRESS_REQUIRED';
    throw err;
  }

  const unitKey = isStore ? 'shopNumber' : 'houseNumber';
  const unitVal = String(raw[unitKey] ?? raw.houseNumber ?? raw.shopNumber ?? '').trim();
  const street = String(raw.street ?? '').trim();
  const area = String(raw.area ?? raw.line2 ?? '').trim();
  const landmark = String(raw.landmark ?? '').trim();
  const city = String(raw.city ?? '').trim();
  const state = String(raw.state ?? '').trim();
  const line1Input = String(raw.line1 ?? '').trim();

  const composedLine1 = line1Input || [unitVal, street, area].filter(Boolean).join(', ');
  if (!composedLine1 || composedLine1.length < 2) {
    const err = new Error(isStore ? 'Shop/Building number or street address is required' : 'House/Flat number or street address is required');
    err.status = 400;
    err.code = 'INVALID_ADDRESS_LINE';
    throw err;
  }

  if (!city || city.length < 2) {
    const err = new Error('City is required');
    err.status = 400;
    err.code = 'INVALID_CITY';
    throw err;
  }

  const pincode = normalizePincode(raw.pincode);

  return {
    ...(isStore ? { shopNumber: unitVal } : { houseNumber: unitVal }),
    street,
    area,
    line1: composedLine1,
    line2: String(raw.line2 ?? area).trim(),
    landmark,
    city,
    state,
    pincode,
  };
}

function areCoordsEquivalent(coordsA, coordsB) {
  const aValid = Array.isArray(coordsA) && coordsA.length === 2 && isValidCoordinatePair(coordsA[1], coordsA[0]);
  const bValid = Array.isArray(coordsB) && coordsB.length === 2 && isValidCoordinatePair(coordsB[1], coordsB[0]);
  if (!aValid && !bValid) return true;
  if (aValid !== bValid) return false;
  return Math.abs(Number(coordsA[0]) - Number(coordsB[0])) < 0.0001 && Math.abs(Number(coordsA[1]) - Number(coordsB[1])) < 0.0001;
}

function didStoreLocationChange(prevStore, nextAddress, nextCoords) {
  if (nextAddress) {
    const prev = prevStore.address || {};
    const fields = ['shopNumber', 'street', 'area', 'line1', 'landmark', 'city', 'state', 'pincode'];
    for (const key of fields) {
      if (String(prev[key] || '').trim() !== String(nextAddress[key] || '').trim()) {
        return true;
      }
    }
  }
  if (nextCoords !== undefined) {
    const prevCoords = prevStore.location?.coordinates;
    if (!areCoordsEquivalent(prevCoords, nextCoords)) {
      return true;
    }
  }
  return false;
}

module.exports = {
  normalizePincode,
  normalizePhoneNumber,
  isValidCoordinatePair,
  hasValidGeoPoint,
  parseOptionalCoordinates,
  buildStructuredAddress,
  didStoreLocationChange,
};
