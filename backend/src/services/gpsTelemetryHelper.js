const PREFERRED_GPS_ACCURACY_METERS = 50;
const MODERATE_GPS_ACCURACY_METERS = 100;
const ALLOWED_LOCATION_SOURCES = new Set([
  'BROWSER_WATCH',
  'BROWSER_SYNC',
  'SOCKET_PING',
  'AVAILABILITY_TOGGLE',
  'REGISTRATION',
  'MANUAL_FALLBACK',
]);

function normalizeLocationSource(source, fallback = 'BROWSER_SYNC') {
  const clean = String(source || '').trim().toUpperCase();
  return ALLOWED_LOCATION_SOURCES.has(clean) ? clean : fallback;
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
      ? 'GPS Accuracy Moderate (51-100m)'
      : 'GPS Accuracy Weak (above 100m)';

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
  normalizeLocationSource,
  classifyGpsAccuracy,
  applyPartnerGpsReading,
  buildPartnerLocationState,
};
