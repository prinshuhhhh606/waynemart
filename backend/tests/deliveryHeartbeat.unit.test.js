const test = require('node:test');
const assert = require('node:assert/strict');
const { toggleOnlineAndHeartbeat } = require('../src/controllers/deliveryController');

function responseRecorder() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

test('GPS permission denial cleanly marks rider offline without returning an HTTP error', async () => {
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
});

test('a single poor GPS reading does not force an online verified rider offline', async () => {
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
});

for (const accuracy of [10, 25, 49]) {
  test(`GPS accuracy ${accuracy}m is accepted for online verification`, async () => {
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
  });
}

for (const accuracy of [51, 100]) {
  test(`GPS accuracy ${accuracy}m is retained as improving telemetry and waits for retry`, async () => {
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
  });
}
