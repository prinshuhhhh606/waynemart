const { MAX_GPS_ACCURACY_METERS } = require('../config/env');

const PREFERRED_GPS_ACCURACY_METERS = 50;
const MODERATE_GPS_ACCURACY_METERS = MAX_GPS_ACCURACY_METERS;
const MAX_REPORTED_ACCURACY_METERS = 50000;
const ALLOWED_LOCATION_SOURCES = new Set([
  'BROWSER_WATCH',
  'BROWSER_SYNC',
  'SOCKET_PING',
  'AVAILABILITY_TOGGLE',
  'REGISTRATION',
  'MANUAL_FALLBACK',
]);
const ALLOWED_DEVICE_TYPES = new Set([
  'ANDROID_MOBILE',
  'IOS_MOBILE',
  'LAPTOP_WIFI',
  'DESKTOP_BROWSER',
  'UNKNOWN',
]);

function normalizeLocationSource(source, fallback = 'BROWSER_SYNC') {
  const clean = String(source || '').trim().toUpperCase();
  return ALLOWED_LOCATION_SOURCES.has(clean) ? clean : fallback;
}

function normalizeDeviceType(deviceType) {
  const clean = String(deviceType || '').trim().toUpperCase();
  return ALLOWED_DEVICE_TYPES.has(clean) ? clean : 'UNKNOWN';
}

function parseStrictFiniteNumber(value) {
  if (value === undefined || value === null || typeof value === 'boolean' || Array.isArray(value)) {
    return NaN;
  }
  if (typeof value === 'string' && value.trim() === '') {
    return NaN;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : NaN;
}

/**
 * Independently validates incoming partner coordinates, GPS accuracy in meters,
 * reading freshness, heading, and speed without trusting client-claimed confidence flags.
 */
function validateLiveGpsInput({
  lat,
  lng,
  accuracy,
  heading,
  speedKmh,
  capturedAt,
  timestamp,
  gracePeriodMs = 120000,
  acceptedLimitMeters = MODERATE_GPS_ACCURACY_METERS,
} = {}) {
  const parsedLat = parseStrictFiniteNumber(lat);
  const parsedLng = parseStrictFiniteNumber(lng);
  if (
    !Number.isFinite(parsedLat) ||
    !Number.isFinite(parsedLng) ||
    parsedLat < -90 ||
    parsedLat > 90 ||
    parsedLng < -180 ||
    parsedLng > 180 ||
    (parsedLat === 0 && parsedLng === 0)
  ) {
    return {
      ok: false,
      code: 'INVALID_COORDINATES',
      message: 'Invalid GPS coordinates received',
    };
  }

  const parsedAccuracy = parseStrictFiniteNumber(accuracy);
  const maxCeilingMeters = Math.max(MAX_REPORTED_ACCURACY_METERS, Number(acceptedLimitMeters) || MODERATE_GPS_ACCURACY_METERS);
  if (!Number.isFinite(parsedAccuracy) || parsedAccuracy <= 0 || parsedAccuracy > maxCeilingMeters) {
    return {
      ok: false,
      code: 'INVALID_GPS_ACCURACY',
      message: 'GPS accuracy reading is invalid',
    };
  }

  if (heading !== undefined && heading !== null && heading !== '') {
    const parsedHeading = parseStrictFiniteNumber(heading);
    if (!Number.isFinite(parsedHeading) || parsedHeading < 0 || parsedHeading >= 360) {
      return { ok: false, code: 'INVALID_HEADING', message: 'Invalid GPS heading' };
    }
  }

  if (speedKmh !== undefined && speedKmh !== null && speedKmh !== '') {
    const parsedSpeed = parseStrictFiniteNumber(speedKmh);
    if (!Number.isFinite(parsedSpeed) || parsedSpeed < 0 || parsedSpeed > 250) {
      return { ok: false, code: 'INVALID_SPEED', message: 'Invalid GPS speed' };
    }
  }

  const effectiveTimestamp = capturedAt !== undefined && capturedAt !== null && capturedAt !== '' ? capturedAt : timestamp;
  if (effectiveTimestamp !== undefined && effectiveTimestamp !== null && effectiveTimestamp !== '') {
    const capturedMs = typeof effectiveTimestamp === 'number' ? effectiveTimestamp : new Date(effectiveTimestamp).getTime();
    const nowMs = Date.now();
    if (!Number.isFinite(capturedMs) || capturedMs > nowMs + 30000) {
      return { ok: false, code: 'INVALID_GPS_TIMESTAMP', message: 'GPS reading timestamp is invalid' };
    }
    if (nowMs - capturedMs > Math.max(30000, Number(gracePeriodMs) || 120000)) {
      return {
        ok: false,
        code: 'STALE_GPS_READING',
        message: 'GPS reading is stale; acquire a fresh location fix',
      };
    }
  }

  return {
    ok: true,
    coords: [parsedLng, parsedLat],
    lat: parsedLat,
    lng: parsedLng,
    accuracy: parsedAccuracy,
  };
}

function classifyGpsAccuracy(accuracyMeters, acceptedLimitMeters = MODERATE_GPS_ACCURACY_METERS) {
  const acc = Number(accuracyMeters);
  const effectiveLimit = Math.max(
    MODERATE_GPS_ACCURACY_METERS,
    Number(acceptedLimitMeters) || MODERATE_GPS_ACCURACY_METERS
  );
  if (!Number.isFinite(acc) || acc < 0) {
    return {
      valid: false,
      accuracy: null,
      confidence: 'UNKNOWN',
      tierLabel: 'GPS Unavailable',
      isPreferred: false,
      isDispatchEligible: false,
    };
  }
  const confidence =
    acc <= PREFERRED_GPS_ACCURACY_METERS
      ? 'GOOD'
      : acc <= MODERATE_GPS_ACCURACY_METERS
      ? 'MODERATE'
      : 'WEAK';
  const tierLabel =
    confidence === 'GOOD'
      ? 'GPS Accuracy Good (0-50m)'
      : confidence === 'MODERATE'
      ? `GPS Accuracy Moderate (51-${MODERATE_GPS_ACCURACY_METERS}m)`
      : `GPS Accuracy Weak (above ${MODERATE_GPS_ACCURACY_METERS}m)`;

  return {
    valid: true,
    accuracy: acc,
    confidence,
    tierLabel,
    isPreferred: acc <= PREFERRED_GPS_ACCURACY_METERS,
    isDispatchEligible: acc <= effectiveLimit,
  };
}

function applyPartnerGpsReading({
  partner,
  coords,
  accuracyMeters,
  source = 'BROWSER_SYNC',
  heading,
  speedKmh,
  now = new Date(),
  acceptedLimitMeters = MODERATE_GPS_ACCURACY_METERS,
}) {
  const normalizedSource = normalizeLocationSource(source);
  const cls = classifyGpsAccuracy(accuracyMeters, acceptedLimitMeters);

  partner.gpsPermissionGranted = true;
  partner.lastHeartbeatAt = now;
  partner.locationSource = normalizedSource;
  partner.gpsConfidenceLevel = cls.confidence;
  partner.latestGpsReading = {
    coordinates: coords,
    accuracy: cls.accuracy,
    confidence: cls.confidence,
    source: normalizedSource,
    capturedAt: now,
  };

  if (heading !== undefined && Number.isFinite(Number(heading))) {
    partner.heading = Number(heading);
  }
  if (speedKmh !== undefined && Number.isFinite(Number(speedKmh))) {
    partner.speedKmh = Number(speedKmh);
  }

  if (cls.isDispatchEligible) {
    partner.currentLocation = { type: 'Point', coordinates: coords };
    partner.locationUpdatedAt = now;
    partner.lastLocationAccuracy = cls.accuracy;
    partner.lastVerifiedLocation = {
      coordinates: coords,
      accuracy: cls.accuracy,
      confidence: cls.confidence,
      source: normalizedSource,
      verifiedAt: now,
    };
  }

  let statusMessage = 'Partner status & GPS updated';
  if (!cls.isDispatchEligible) {
    statusMessage = `GPS Accuracy Weak (${Math.round(cls.accuracy)} m exceeds ${acceptedLimitMeters} m limit). Move to open area; previous verified location retained as historical only.`;
  } else if (cls.confidence === 'MODERATE') {
    statusMessage = `GPS Accuracy Moderate (${Math.round(cls.accuracy)} m). Accepted as live location (50 m or better preferred).`;
  }

  return {
    ...cls,
    source: normalizedSource,
    statusMessage,
  };
}

function buildPartnerLocationState(partner, gracePeriodMs = 120000, acceptedLimitMeters = MODERATE_GPS_ACCURACY_METERS) {
  const verifiedAt = partner?.lastVerifiedLocation?.verifiedAt || partner?.locationUpdatedAt || null;
  const verifiedTimeMs = verifiedAt ? new Date(verifiedAt).getTime() : 0;
  const verifiedAgeMs = verifiedTimeMs ? Math.max(0, Date.now() - verifiedTimeMs) : null;
  const gpsIsStale = !verifiedTimeMs || verifiedAgeMs > gracePeriodMs;
  const latestCapturedAt = partner?.latestGpsReading?.capturedAt || partner?.locationUpdatedAt || null;
  const latestAgeMs = latestCapturedAt ? Math.max(0, Date.now() - new Date(latestCapturedAt).getTime()) : null;
  const latestAcc =
    partner?.latestGpsReading?.accuracy !== undefined && partner?.latestGpsReading?.accuracy !== null
      ? Number(partner.latestGpsReading.accuracy)
      : partner?.lastLocationAccuracy !== undefined && partner?.lastLocationAccuracy !== null
      ? Number(partner.lastLocationAccuracy)
      : null;

  const latestCoords =
    Array.isArray(partner?.latestGpsReading?.coordinates) && partner.latestGpsReading.coordinates.length === 2
      ? partner.latestGpsReading.coordinates
      : partner?.currentLocation?.coordinates || null;

  const verifiedCoords =
    Array.isArray(partner?.lastVerifiedLocation?.coordinates) && partner.lastVerifiedLocation.coordinates.length === 2
      ? partner.lastVerifiedLocation.coordinates
      : partner?.currentLocation?.coordinates || null;

  const verifiedAccuracy =
    partner?.lastVerifiedLocation?.accuracy !== undefined && partner?.lastVerifiedLocation?.accuracy !== null
      ? Number(partner.lastVerifiedLocation.accuracy)
      : partner?.lastLocationAccuracy !== undefined && partner?.lastLocationAccuracy !== null
      ? Number(partner.lastLocationAccuracy)
      : null;

  return {
    preferredAccuracyMeters: PREFERRED_GPS_ACCURACY_METERS,
    maxAcceptableAccuracyMeters: Math.max(MODERATE_GPS_ACCURACY_METERS, Number(acceptedLimitMeters) || MODERATE_GPS_ACCURACY_METERS),
    locationSource: partner?.locationSource || 'BROWSER_SYNC',
    gpsConfidenceLevel: partner?.gpsConfidenceLevel || (latestAcc !== null ? classifyGpsAccuracy(latestAcc, acceptedLimitMeters).confidence : 'UNKNOWN'),
    gpsIsStale,
    latestGpsReading: latestCoords
      ? {
          coordinates: latestCoords,
          accuracy: latestAcc,
          confidence: partner?.latestGpsReading?.confidence || partner?.gpsConfidenceLevel || 'UNKNOWN',
          source: partner?.latestGpsReading?.source || partner?.locationSource || 'BROWSER_SYNC',
          capturedAt: latestCapturedAt,
          isStale: !latestCapturedAt || (latestAgeMs !== null && latestAgeMs > gracePeriodMs),
        }
      : null,
    lastVerifiedLocation: verifiedCoords
      ? {
          coordinates: verifiedCoords,
          accuracy: verifiedAccuracy,
          confidence: partner?.lastVerifiedLocation?.confidence || (verifiedAccuracy !== null && verifiedAccuracy <= 50 ? 'GOOD' : 'MODERATE'),
          source: partner?.lastVerifiedLocation?.source || partner?.locationSource || 'BROWSER_SYNC',
          verifiedAt,
          isStale: gpsIsStale,
        }
      : null,
  };
}

module.exports = {
  PREFERRED_GPS_ACCURACY_METERS,
  MODERATE_GPS_ACCURACY_METERS,
  MAX_GPS_ACCURACY_METERS,
  normalizeLocationSource,
  normalizeDeviceType,
  validateLiveGpsInput,
  classifyGpsAccuracy,
  applyPartnerGpsReading,
  buildPartnerLocationState,
};
