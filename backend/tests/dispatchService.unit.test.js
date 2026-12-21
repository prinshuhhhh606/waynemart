const test = require('node:test');
const assert = require('node:assert/strict');
const DeliveryPartner = require('../src/models/DeliveryPartner');
const { ensureDispatchGeoIndex, findEligibleCandidates } = require('../src/services/dispatchService');
const { haversineDistanceKm } = require('../src/services/pricingService');
const { computeRouteStats, getOrderTrackingSnapshot } = require('../src/services/trackingService');

test('nearby rider discovery applies the strict 10 km and live-verified eligibility filters in production', async (t) => {
  const prevEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  const originalFind = DeliveryPartner.find;
  let query;
  const storeCoords = [77.6408, 12.9784];
  const candidates = [
    {
      _id: 'inside',
      status: 'ACTIVE',
      documents: { verified: true },
      currentLocation: { type: 'Point', coordinates: [77.641, 12.9784] },
      maxBatchCapacity: 2,
      activeOrderCount: 0,
      lastLocationAccuracy: 10,
      metrics: {},
    },
    {
      _id: 'outside',
      status: 'ACTIVE',
      documents: { verified: true },
      currentLocation: { type: 'Point', coordinates: [77.8, 12.9784] },
      maxBatchCapacity: 2,
      activeOrderCount: 0,
      lastLocationAccuracy: 10,
      metrics: {},
    },
    {
      _id: 'invalid',
      status: 'ACTIVE',
      documents: { verified: true },
      currentLocation: { type: 'Point', coordinates: [0, 0] },
      maxBatchCapacity: 2,
      activeOrderCount: 0,
      lastLocationAccuracy: 10,
      metrics: {},
    },
  ];

  t.after(() => {
    DeliveryPartner.find = originalFind;
    process.env.NODE_ENV = prevEnv;
  });

  DeliveryPartner.find = (filter) => {
    query = filter;
    return {
      select() {
        return this;
      },
      limit() {
        return this;
      },
      lean: async () => candidates,
    };
  };

  const found = await findEligibleCandidates({ storeCoords, storeZoneId: 'active-zone' });

  assert.deepEqual(found.map(({ partner }) => partner._id), ['inside']);
  assert.equal(query.status, 'ACTIVE');
  assert.equal(query.isOnline, true);
  assert.equal(query['documents.verified'], true);
  assert.equal(query.gpsPermissionGranted, true);
  assert.equal(query.activeOrderCount, 0);
  assert.deepEqual(query.activeOrderIds, { $size: 0 });
  assert.equal(query.operatingZones, 'active-zone');
  assert.ok(query.locationUpdatedAt.$gte instanceof Date);
  assert.deepEqual(query.lastLocationAccuracy, { $lte: 100 });
  assert.equal(query.currentLocation.$nearSphere.$maxDistance, 10000);
  assert.deepEqual(query.currentLocation.$nearSphere.$geometry.coordinates, storeCoords);
});

test('nearby rider discovery allows active partner without KYC in development DELIVERY_TEST_MODE', async (t) => {
  const prevEnv = process.env.NODE_ENV;
  const prevTestMode = process.env.DELIVERY_TEST_MODE;
  const prevDevAcc = process.env.DELIVERY_DEV_GPS_ACCURACY_THRESHOLD_METERS;
  process.env.NODE_ENV = 'development';
  process.env.DELIVERY_TEST_MODE = 'true';
  process.env.DELIVERY_DEV_GPS_ACCURACY_THRESHOLD_METERS = '2500';
  const originalFind = DeliveryPartner.find;
  let query;
  const storeCoords = [75.881677, 22.72228];

  t.after(() => {
    DeliveryPartner.find = originalFind;
    process.env.NODE_ENV = prevEnv;
    if (prevTestMode === undefined) delete process.env.DELIVERY_TEST_MODE;
    else process.env.DELIVERY_TEST_MODE = prevTestMode;
    if (prevDevAcc === undefined) delete process.env.DELIVERY_DEV_GPS_ACCURACY_THRESHOLD_METERS;
    else process.env.DELIVERY_DEV_GPS_ACCURACY_THRESHOLD_METERS = prevDevAcc;
  });

  DeliveryPartner.find = (filter) => {
    query = filter;
    return {
      select() { return this; },
      limit() { return this; },
      lean: async () => [
        {
          _id: 'test-rider',
          status: 'ACTIVE',
          documents: { verified: false },
          currentLocation: { type: 'Point', coordinates: [75.88175, 22.72229] },
          maxBatchCapacity: 2,
          activeOrderCount: 0,
          lastLocationAccuracy: 117,
          metrics: {},
        },
      ],
    };
  };

  const found = await findEligibleCandidates({ storeCoords, storeZoneId: 'indore-zone' });
  assert.deepEqual(found.map(({ partner }) => partner._id), ['test-rider']);
  assert.equal(query['documents.verified'], undefined);
  assert.deepEqual(query.lastLocationAccuracy, { $lte: 2500 });
});

test('Haversine boundary admits exactly 10 km and excludes 10.1 km', () => {
  const origin = [77.6, 12.9];
  const pointAtKm = (km) => {
    const lat = origin[1] * Math.PI / 180;
    const deltaLng = km / (6371 * Math.cos(lat)) * 180 / Math.PI;
    return [origin[0] + deltaLng, origin[1]];
  };
  assert.ok(Math.abs(haversineDistanceKm(origin, pointAtKm(2)) - 2) < 0.001);
  assert.ok(Math.abs(haversineDistanceKm(origin, pointAtKm(5)) - 5) < 0.001);
  assert.ok(Math.abs(haversineDistanceKm(origin, pointAtKm(10)) - 10) < 0.001);
  assert.ok(haversineDistanceKm(origin, pointAtKm(10.1)) > 10);
});

test('tracking snapshots do not invent store or customer GPS coordinates', async () => {
  const snapshot = await getOrderTrackingSnapshot({
    _id: 'order-without-gps',
    orderNumber: 'ORDER-TEST',
    status: 'READY_FOR_PICKUP',
    store: { _id: 'store-without-gps', name: 'Store', address: {} },
    deliveryAddress: { city: 'City', pincode: '000000' },
  });

  assert.equal(snapshot.storeLocation.lat, null);
  assert.equal(snapshot.storeLocation.lng, null);
  assert.equal(snapshot.customerLocation.lat, null);
  assert.equal(snapshot.customerLocation.lng, null);
  assert.deepEqual(snapshot.routePolyline, []);
});

test('new delivery partner profiles do not start with invented GPS coordinates or permission', () => {
  const partner = new DeliveryPartner({
    user: '64b000000000000000000001',
    fullName: 'Test Rider',
    phone: '9000000000',
    email: 'rider@example.com',
    vehicleNumber: 'TEST-1',
  });

  assert.notDeepEqual(partner.currentLocation?.coordinates, [77.5946, 12.9716]);
  assert.equal(partner.gpsPermissionGranted, false);
});

test('tracking reports no route ETA when both route providers fail', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => ({ ok: false, json: async () => ({ status: 'UNAVAILABLE' }) });

  try {
    const route = await computeRouteStats([77.101234, 12.101234], [77.209876, 12.209876]);
    assert.equal(route, null);
  } finally {
    global.fetch = originalFetch;
  }
});

test('dispatch startup creates the required 2dsphere index when it is absent', async (t) => {
  const originalIndexes = DeliveryPartner.collection.indexes;
  const originalCreateIndex = DeliveryPartner.collection.createIndex;
  let createdIndex;

  t.after(() => {
    DeliveryPartner.collection.indexes = originalIndexes;
    DeliveryPartner.collection.createIndex = originalCreateIndex;
  });

  DeliveryPartner.collection.indexes = async () => [{ key: { _id: 1 }, name: '_id_' }];
  DeliveryPartner.collection.createIndex = async (keys, options) => {
    createdIndex = { keys, options };
    return options.name;
  };

  const result = await ensureDispatchGeoIndex();
  assert.deepEqual(createdIndex.keys, { currentLocation: '2dsphere' });
  assert.equal(result.created, true);
  assert.equal(result.name, 'currentLocation_2dsphere');
});
