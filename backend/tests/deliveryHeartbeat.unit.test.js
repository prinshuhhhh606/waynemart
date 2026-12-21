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

test('poor GPS accuracy is accepted as telemetry but does not leave rider dispatch-eligible', async () => {
  const partner = {
    status: 'ACTIVE',
    isOnline: true,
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
  assert.equal(partner.isOnline, false);
  assert.equal(res.body.data.gpsDispatchEligible, false);
});
