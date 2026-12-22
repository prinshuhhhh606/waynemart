import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_GPS_ACCURACY_METERS,
  createGpsSessionController,
  detectDeviceLocationProfile,
  requestInitialPositionPermission,
  selectBestGpsSample,
} from '../src/lib/gpsAcquisition.js';

function createMockGeolocation() {
  let nextWatchId = 1;
  const watches = new Map();
  let getCurrentPositionHandler = null;
  let watchCount = 0;
  let clearCount = 0;

  return {
    get watchCount() {
      return watchCount;
    },
    get clearCount() {
      return clearCount;
    },
    get activeWatchCount() {
      return watches.size;
    },
    onGetCurrentPosition(fn) {
      getCurrentPositionHandler = fn;
    },
    getCurrentPosition(success, error, options) {
      if (getCurrentPositionHandler) getCurrentPositionHandler(success, error, options);
    },
    watchPosition(success, error, options) {
      watchCount += 1;
      const id = nextWatchId++;
      watches.set(id, { success, error, options });
      return id;
    },
    clearWatch(id) {
      clearCount += 1;
      watches.delete(id);
    },
    emitPosition(coords) {
      const pos = {
        coords: {
          latitude: coords.lat,
          longitude: coords.lng,
          accuracy: coords.accuracy,
          heading: null,
          speed: null,
        },
        timestamp: coords.capturedAt || Date.now(),
      };
      for (const w of watches.values()) w.success(pos);
    },
    emitError(code) {
      for (const w of watches.values()) w.error({ code });
    },
  };
}

test('detectDeviceLocationProfile separates Android GPS and Desktop Wi-Fi with 30s window and high-accuracy options', () => {
  const android = detectDeviceLocationProfile({
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/130.0.0.0 Mobile Safari/537.36',
  });
  const desktop = detectDeviceLocationProfile({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0 Safari/537.36',
  });

  assert.equal(android.hasDedicatedGpsHardware, true);
  assert.equal(android.acquisitionWindowMs, 30000);
  assert.equal(android.geolocationOptions.enableHighAccuracy, true);
  assert.equal(android.geolocationOptions.timeout, 20000);
  assert.equal(android.geolocationOptions.maximumAge, 0);

  assert.equal(desktop.hasDedicatedGpsHardware, false);
  assert.equal(desktop.acquisitionWindowMs, 30000);
  assert.equal(desktop.geolocationOptions.enableHighAccuracy, true);
  assert.equal(desktop.geolocationOptions.timeout, 20000);
  assert.equal(desktop.geolocationOptions.maximumAge, 0);
});

test('requestInitialPositionPermission calls getCurrentPosition with exact high-accuracy timeout=20000 maximumAge=0 options', async () => {
  const geo = createMockGeolocation();
  let capturedOptions = null;
  geo.onGetCurrentPosition((success, _err, options) => {
    capturedOptions = options;
    success({
      coords: { latitude: 12.9784, longitude: 77.6408, accuracy: 85, heading: null, speed: null },
      timestamp: Date.now(),
    });
  });

  const result = await requestInitialPositionPermission({ geolocationApi: geo });
  assert.deepEqual(capturedOptions, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  assert.equal(result.ok, true);
  assert.equal(result.reading.accuracy, 85);
});

test('session controller accepts 99m, 100m, 110m, and 120m while rejecting 121m as weak without premature abort', async () => {
  assert.equal(MAX_GPS_ACCURACY_METERS, 120);
  const geo = createMockGeolocation();
  const sampleEvents = [];
  let verifiedResult = null;

  const profile = {
    ...detectDeviceLocationProfile({ userAgent: 'Android' }),
    goodFixSettleMs: 60,
    minVerifiedSamplesForEarlyFinish: 5,
  };

  const ctrl = createGpsSessionController({
    geolocationApi: geo,
    profile,
    getAcceptedLimitMeters: () => MAX_GPS_ACCURACY_METERS,
    getAcquisitionWindowMs: () => 4000,
    onSampleUpdate: (payload) => sampleEvents.push(payload),
    onVerifiedReading: (snapshot) => {
      verifiedResult = snapshot;
    },
  });

  ctrl.startAcquisition({ wantOnline: true, source: 'AVAILABILITY_TOGGLE' });
  assert.equal(geo.watchCount, 1);

  // Reading 1: weak 121m (> 120m) must stay weak and not exit early after 1 reading
  geo.emitPosition({ lat: 12.9781, lng: 77.6401, accuracy: 121 });
  assert.equal(sampleEvents[0].isWeak, true);
  assert.equal(verifiedResult, null);

  // Reading 2: 120m is accepted as <= 120m boundary
  geo.emitPosition({ lat: 12.9782, lng: 77.6402, accuracy: 120 });
  assert.equal(sampleEvents[1].isWeak, false);

  // Reading 3-5: 110m, 100m, 99m refined further to best 45m
  geo.emitPosition({ lat: 12.97825, lng: 77.6403, accuracy: 110 });
  geo.emitPosition({ lat: 12.9783, lng: 77.6404, accuracy: 99 });
  geo.emitPosition({ lat: 12.9784, lng: 77.6408, accuracy: 45 });
  assert.ok(verifiedResult);
  assert.equal(verifiedResult.reading.accuracy, 45);
  assert.equal(verifiedResult.samplesCount, 5);
  assert.deepEqual(verifiedResult.accuracyTrail, [121, 120, 110, 99, 45]);
  ctrl.setOnlineTracking(true);
  assert.equal(geo.watchCount, 1);
  assert.equal(geo.activeWatchCount, 1);
  ctrl.setOnlineTracking(false);
  assert.equal(geo.activeWatchCount, 0);
  ctrl.destroy();
});

test('weak 121m reading stays active through full acquisition window instead of failing early after 1 sample', async () => {
  const geo = createMockGeolocation();
  let weakSnapshot = null;

  const ctrl = createGpsSessionController({
    geolocationApi: geo,
    profile: { ...detectDeviceLocationProfile({ userAgent: 'Windows' }), goodFixSettleMs: 50 },
    getAcceptedLimitMeters: () => MAX_GPS_ACCURACY_METERS,
    getAcquisitionWindowMs: () => 2200,
    onWindowWeak: (snapshot) => {
      weakSnapshot = snapshot;
    },
  });

  ctrl.startAcquisition({ wantOnline: true, windowMsOverride: 2100 });
  geo.emitPosition({ lat: 12.9784, lng: 77.6408, accuracy: 121 });
  assert.equal(weakSnapshot, null);

  // Still open before window expires
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(weakSnapshot, null);
  assert.equal(geo.activeWatchCount, 1);

  // Clean shutdown clears watch immediately
  ctrl.stopAll();
  assert.equal(geo.activeWatchCount, 0);
  assert.equal(geo.clearCount, 1);
});

test('selectBestGpsSample picks exact lowest valid accuracy', () => {
  const best = selectBestGpsSample([
    { lat: 12.97, lng: 77.64, accuracy: 103, capturedAt: 1000 },
    { lat: 12.97, lng: 77.64, accuracy: 85, capturedAt: 2000 },
    { lat: 12.97, lng: 77.64, accuracy: 52, capturedAt: 3000 },
  ]);
  assert.equal(best.accuracy, 52);
});
