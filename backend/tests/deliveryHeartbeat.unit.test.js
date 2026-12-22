const test = require('node:test');
const assert = require('node:assert/strict');
const { toggleOnlineAndHeartbeat } = require('../src/controllers/deliveryController');
const { classifyGpsAccuracy } = require('../src/services/gpsTelemetryHelper');
const env = require('../src/config/env');

function responseRecorder() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

function withEnv(overrides, fn) {
  return async (t) => {
    const prev = {};
    for (const key of Object.keys(overrides)) {
      prev[key] = process.env[key];
      if (overrides[key] === undefined) delete process.env[key];
      else process.env[key] = overrides[key];
    }
    try {
      await fn(t);
    } finally {
      for (const key of Object.keys(overrides)) {
        if (prev[key] === undefined) delete process.env[key];
        else process.env[key] = prev[key];
      }
    }
  };
}

test('GPS permission denial cleanly marks rider offline and keeps manual fallback available', withEnv({ NODE_ENV: 'production' }, async () => {
  const partner = {
    gpsPermissionGranted: true,
    isOnline: true,
    async save() {},
  };
  const res = responseRecorder();
  await toggleOnlineAndHeartbeat(
    { deliveryPartner: partner, body: { isOnline: false, gpsPermissionGranted: false } },
    res,
    (err) => { throw err; }
  );
  assert.equal(res.statusCode, 200);
  assert.equal(partner.gpsPermissionGranted, false);
  assert.equal(partner.isOnline, false);

  const manualRes = responseRecorder();
  await toggleOnlineAndHeartbeat(
    { deliveryPartner: partner, body: { lat: 12.9716, lng: 77.5946, source: 'MANUAL_FALLBACK', manualFallback: true } },
    manualRes,
    (err) => { throw err; }
  );
  assert.equal(manualRes.statusCode, 200);
  assert.equal(partner.isOnline, false);
  assert.equal(partner.locationSource, 'MANUAL_FALLBACK');
  assert.equal(partner.gpsConfidenceLevel, 'MANUAL');
  assert.deepEqual(partner.latestGpsReading.coordinates, [77.5946, 12.9716]);
  assert.equal(partner.latestGpsReading.accuracy, null);
}));

for (const accuracy of [20, 45]) {
  test(`GPS accuracy ${accuracy}m is classified GOOD (0-50m) and accepted in production`, withEnv({ NODE_ENV: 'production' }, async () => {
    const partner = { status: 'ACTIVE', documents: { verified: true }, isOnline: false, activeOrderIds: [], async save() {} };
    const res = responseRecorder();
    await toggleOnlineAndHeartbeat(
      { deliveryPartner: partner, body: { isOnline: true, lat: 22.72, lng: 75.88, accuracy, source: 'BROWSER_WATCH', gpsPermissionGranted: true } },
      res,
      (err) => { throw err; }
    );
    assert.equal(res.statusCode, 200);
    assert.equal(partner.isOnline, true);
    assert.equal(partner.lastLocationAccuracy, accuracy);
    assert.equal(partner.gpsConfidenceLevel, 'GOOD');
    assert.equal(partner.latestGpsReading.confidence, 'GOOD');
    assert.equal(partner.lastVerifiedLocation.confidence, 'GOOD');
    assert.equal(res.body.data.gpsDispatchEligible, true);
  }));
}

for (const accuracy of [75, 99, 100, 110, 120]) {
  test(`GPS accuracy ${accuracy}m is classified MODERATE (51-120m), accepted, and allows ONLINE in production`, withEnv({ NODE_ENV: 'production' }, async () => {
    const partner = { status: 'ACTIVE', documents: { verified: true }, isOnline: false, activeOrderIds: [], async save() {} };
    const res = responseRecorder();
    await toggleOnlineAndHeartbeat(
      { deliveryPartner: partner, body: { isOnline: true, lat: 22.72, lng: 75.88, accuracy, source: 'AVAILABILITY_TOGGLE', gpsPermissionGranted: true } },
      res,
      (err) => { throw err; }
    );
    assert.equal(res.statusCode, 200);
    assert.equal(partner.isOnline, true);
    assert.equal(partner.lastLocationAccuracy, accuracy);
    assert.equal(partner.gpsConfidenceLevel, 'MODERATE');
    assert.equal(partner.latestGpsReading.accuracy, accuracy);
    assert.equal(partner.latestGpsReading.confidence, 'MODERATE');
    assert.deepEqual(partner.lastVerifiedLocation.coordinates, [75.88, 22.72]);
    assert.equal(res.body.data.gpsDispatchEligible, true);
    assert.match(res.body.message, /Moderate/i);
  }));
}

test('GPS accuracy 121m is rejected as WEAK (>120m) in production, refuses ONLINE, and preserves previous verified location', withEnv({ NODE_ENV: 'production' }, async () => {
  const prevVerifiedAt = new Date(Date.now() - 8 * 60 * 1000);
  const partner = {
    status: 'ACTIVE',
    documents: { verified: true },
    isOnline: false,
    gpsPermissionGranted: true,
    currentLocation: { type: 'Point', coordinates: [77.6, 12.9] },
    locationUpdatedAt: prevVerifiedAt,
    lastLocationAccuracy: 30,
    lastVerifiedLocation: {
      coordinates: [77.6, 12.9],
      accuracy: 30,
      confidence: 'GOOD',
      source: 'BROWSER_WATCH',
      verifiedAt: prevVerifiedAt,
    },
    activeOrderIds: [],
    async save() {},
  };
  const cls121 = classifyGpsAccuracy(121);
  assert.equal(cls121.confidence, 'WEAK');
  assert.equal(cls121.isDispatchEligible, false);

  const res = responseRecorder();
  await toggleOnlineAndHeartbeat(
    { deliveryPartner: partner, body: { isOnline: true, lat: 22.72, lng: 75.88, accuracy: 121, source: 'AVAILABILITY_TOGGLE', gpsPermissionGranted: true } },
    res,
    (err) => { throw err; }
  );
  assert.equal(res.statusCode, 200);
  assert.equal(partner.isOnline, false);
  assert.equal(res.body.data.gpsDispatchEligible, false);
  assert.equal(partner.gpsConfidenceLevel, 'WEAK');
  assert.equal(partner.latestGpsReading.accuracy, 121);
  assert.deepEqual(partner.lastVerifiedLocation.coordinates, [77.6, 12.9]);
  assert.equal(partner.lastLocationAccuracy, 30);
}));

test('GPS accuracy 150m is classified WEAK (>120m), stores latest reading only, and preserves previous verified timestamp without promoting stale fix as live', withEnv({ NODE_ENV: 'production' }, async () => {
  const prevVerifiedAt = new Date(Date.now() - 10 * 60 * 1000);
  const partner = {
    status: 'ACTIVE',
    documents: { verified: true },
    isOnline: true,
    gpsPermissionGranted: true,
    currentLocation: { type: 'Point', coordinates: [77.6, 12.9] },
    locationUpdatedAt: prevVerifiedAt,
    lastLocationAccuracy: 25,
    lastVerifiedLocation: {
      coordinates: [77.6, 12.9],
      accuracy: 25,
      confidence: 'GOOD',
      source: 'BROWSER_WATCH',
      verifiedAt: prevVerifiedAt,
    },
    activeOrderIds: [],
    async save() {},
  };
  const res = responseRecorder();
  await toggleOnlineAndHeartbeat(
    { deliveryPartner: partner, body: { isOnline: true, lat: 22.72, lng: 75.88, accuracy: 150, source: 'BROWSER_WATCH', gpsPermissionGranted: true } },
    res,
    (err) => { throw err; }
  );
  assert.equal(res.statusCode, 200);
  assert.equal(partner.gpsConfidenceLevel, 'WEAK');
  assert.equal(partner.latestGpsReading.accuracy, 150);
  assert.equal(partner.latestGpsReading.confidence, 'WEAK');
  assert.deepEqual(partner.latestGpsReading.coordinates, [75.88, 22.72]);
  // Previous verified coordinates and timestamp are retained intact & marked stale
  assert.deepEqual(partner.lastVerifiedLocation.coordinates, [77.6, 12.9]);
  assert.equal(partner.lastVerifiedLocation.verifiedAt.getTime(), prevVerifiedAt.getTime());
  assert.equal(partner.locationUpdatedAt.getTime(), prevVerifiedAt.getTime());
  assert.equal(res.body.data.gpsDispatchEligible, false);
  assert.equal(res.body.data.gpsIsStale, true);
  assert.match(res.body.message, /Weak/i);
}));

test('production never allows DELIVERY_TEST_MODE KYC bypass or >120m GPS accuracy', withEnv({
  NODE_ENV: 'production',
  DELIVERY_TEST_MODE: 'true',
  DELIVERY_DEV_GPS_ACCURACY_THRESHOLD_METERS: '5000',
}, async () => {
  assert.equal(env.deliveryTestMode, false);
  assert.equal(env.MAX_GPS_ACCURACY_METERS, 120);
  assert.equal(env.deliveryGpsAccuracyThresholdMeters, 120);
  const partner = { status: 'ACTIVE', documents: { verified: false }, isOnline: false, activeOrderIds: [], async save() {} };
  const res = responseRecorder();
  await toggleOnlineAndHeartbeat(
    { deliveryPartner: partner, body: { isOnline: true, lat: 22.72, lng: 75.88, accuracy: 25, gpsPermissionGranted: true } },
    res,
    (err) => { throw err; }
  );
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.code, 'PARTNER_NOT_VERIFIED');
  assert.equal(partner.isOnline, false);
}));

test('development DELIVERY_TEST_MODE allows active partner without KYC and honors configurable dev GPS threshold', withEnv({
  NODE_ENV: 'development',
  DELIVERY_TEST_MODE: 'true',
  DELIVERY_DEV_GPS_ACCURACY_THRESHOLD_METERS: '1500',
}, async () => {
  assert.equal(env.deliveryTestMode, true);
  assert.equal(env.deliveryGpsAccuracyThresholdMeters, 1500);
  const partner = { status: 'ACTIVE', documents: { verified: false }, isOnline: false, activeOrderIds: [], async save() {} };
  const res = responseRecorder();
  await toggleOnlineAndHeartbeat(
    { deliveryPartner: partner, body: { isOnline: true, lat: 22.72, lng: 75.88, accuracy: 117, gpsPermissionGranted: true } },
    res,
    (err) => { throw err; }
  );
  assert.equal(res.statusCode, 200);
  assert.equal(partner.isOnline, true);
  assert.equal(res.body.data.kycTestModeBypass, true);
}));

test('backend independently rejects partial coords, empty strings, zero accuracy, stale capturedAt, and forged client confidence on 125m reading in production', withEnv({ NODE_ENV: 'production' }, async () => {
  const prevVerifiedAt = new Date(Date.now() - 60000);
  const partner = {
    status: 'ACTIVE',
    documents: { verified: true },
    isOnline: false,
    gpsPermissionGranted: true,
    currentLocation: { type: 'Point', coordinates: [77.64, 12.97] },
    locationUpdatedAt: prevVerifiedAt,
    lastLocationAccuracy: 35,
    lastVerifiedLocation: {
      coordinates: [77.64, 12.97],
      accuracy: 35,
      confidence: 'GOOD',
      source: 'BROWSER_WATCH',
      verifiedAt: prevVerifiedAt,
    },
    activeOrderIds: [],
    async save() {},
  };

  // Partial coordinates (missing lng)
  const partialRes = responseRecorder();
  await toggleOnlineAndHeartbeat(
    { deliveryPartner: partner, body: { isOnline: true, lat: 22.72, accuracy: 20 } },
    partialRes,
    (err) => { throw err; }
  );
  assert.equal(partialRes.statusCode, 400);
  assert.equal(partialRes.body.code, 'INVALID_COORDINATES');

  // Empty string coordinate masquerading as 0
  const emptyRes = responseRecorder();
  await toggleOnlineAndHeartbeat(
    { deliveryPartner: partner, body: { isOnline: true, lat: 22.72, lng: '', accuracy: 20 } },
    emptyRes,
    (err) => { throw err; }
  );
  assert.equal(emptyRes.statusCode, 400);
  assert.equal(emptyRes.body.code, 'INVALID_COORDINATES');

  // Accuracy = 0 spoof rejected
  const zeroAccRes = responseRecorder();
  await toggleOnlineAndHeartbeat(
    { deliveryPartner: partner, body: { isOnline: true, lat: 22.72, lng: 75.88, accuracy: 0 } },
    zeroAccRes,
    (err) => { throw err; }
  );
  assert.equal(zeroAccRes.statusCode, 400);
  assert.equal(zeroAccRes.body.code, 'INVALID_GPS_ACCURACY');

  // Stale capturedAt (>120s old) rejected
  const staleRes = responseRecorder();
  await toggleOnlineAndHeartbeat(
    {
      deliveryPartner: partner,
      body: { isOnline: true, lat: 22.72, lng: 75.88, accuracy: 20, capturedAt: Date.now() - 300000 },
    },
    staleRes,
    (err) => { throw err; }
  );
  assert.equal(staleRes.statusCode, 400);
  assert.equal(staleRes.body.code, 'STALE_GPS_READING');

  // 125m weak reading with forged client confidence & gpsDispatchEligible flags cannot bypass 120m server verification
  const weak125Res = responseRecorder();
  await toggleOnlineAndHeartbeat(
    {
      deliveryPartner: partner,
      body: {
        isOnline: true,
        lat: 22.75,
        lng: 75.9,
        accuracy: 125,
        gpsConfidenceLevel: 'GOOD',
        gpsDispatchEligible: true,
        deviceType: 'LAPTOP_WIFI',
        gpsPermissionGranted: true,
      },
    },
    weak125Res,
    (err) => { throw err; }
  );
  assert.equal(weak125Res.statusCode, 200);
  assert.equal(partner.isOnline, false);
  assert.equal(weak125Res.body.data.gpsDispatchEligible, false);
  assert.equal(partner.gpsConfidenceLevel, 'WEAK');
  assert.equal(partner.latestGpsReading.accuracy, 125);
  assert.deepEqual(partner.lastVerifiedLocation.coordinates, [77.64, 12.97]);
  assert.equal(partner.lastVerifiedLocation.accuracy, 35);
  assert.equal(partner.locationUpdatedAt.getTime(), prevVerifiedAt.getTime());
}));
