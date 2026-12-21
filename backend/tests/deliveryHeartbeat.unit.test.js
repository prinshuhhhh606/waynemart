const test = require('node:test');
const assert = require('node:assert/strict');
const { toggleOnlineAndHeartbeat } = require('../src/controllers/deliveryController');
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

test('GPS permission denial cleanly marks rider offline without returning an HTTP error', withEnv({ NODE_ENV: 'production' }, async () => {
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
}));

test('a single poor GPS reading in production (50m limit) does not force an online verified rider offline', withEnv({ NODE_ENV: 'production' }, async () => {
  const partner = {
    status: 'ACTIVE',
    documents: { verified: true },
    isOnline: true,
    gpsPermissionGranted: true,
    currentLocation: { type: 'Point', coordinates: [77.6, 12.9] },
    locationUpdatedAt: new Date(),
    lastLocationAccuracy: 25,
    activeOrderIds: [],
    async save() {},
  };
  const res = responseRecorder();
  await toggleOnlineAndHeartbeat(
    { deliveryPartner: partner, body: { isOnline: true, lat: 22.72, lng: 75.88, accuracy: 106, gpsPermissionGranted: true } },
    res,
    (err) => { throw err; }
  );
  assert.equal(res.statusCode, 200);
  assert.equal(partner.isOnline, true);
  assert.equal(partner.lastLocationAccuracy, 25);
  assert.deepEqual(partner.currentLocation.coordinates, [77.6, 12.9]);
  assert.equal(res.body.data.gpsDispatchEligible, false);
}));

for (const accuracy of [10, 25, 49]) {
  test(`GPS accuracy ${accuracy}m is accepted for online verification in production`, withEnv({ NODE_ENV: 'production' }, async () => {
    const partner = { status: 'ACTIVE', documents: { verified: true }, isOnline: false, activeOrderIds: [], async save() {} };
    const res = responseRecorder();
    await toggleOnlineAndHeartbeat(
      { deliveryPartner: partner, body: { isOnline: true, lat: 22.72, lng: 75.88, accuracy, gpsPermissionGranted: true } },
      res,
      (err) => { throw err; }
    );
    assert.equal(res.statusCode, 200);
    assert.equal(partner.isOnline, true);
    assert.equal(partner.lastLocationAccuracy, accuracy);
    assert.equal(res.body.data.gpsDispatchEligible, true);
  }));
}

for (const accuracy of [51, 100]) {
  test(`GPS accuracy ${accuracy}m is retained as improving telemetry in production`, withEnv({ NODE_ENV: 'production' }, async () => {
    const partner = { status: 'ACTIVE', documents: { verified: true }, isOnline: false, activeOrderIds: [], async save() {} };
    const res = responseRecorder();
    await toggleOnlineAndHeartbeat(
      { deliveryPartner: partner, body: { isOnline: true, lat: 22.72, lng: 75.88, accuracy, gpsPermissionGranted: true } },
      res,
      (err) => { throw err; }
    );
    assert.equal(res.statusCode, 200);
    assert.equal(partner.isOnline, false);
    assert.equal(res.body.data.gpsDispatchEligible, false);
    assert.match(res.body.message, /Improving GPS accuracy/);
  }));
}

test('production never allows DELIVERY_TEST_MODE KYC bypass or >50m GPS accuracy', withEnv({
  NODE_ENV: 'production',
  DELIVERY_TEST_MODE: 'true',
  DELIVERY_DEV_GPS_ACCURACY_THRESHOLD_METERS: '5000',
}, async () => {
  assert.equal(env.deliveryTestMode, false);
  assert.equal(env.deliveryGpsAccuracyThresholdMeters, 50);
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
