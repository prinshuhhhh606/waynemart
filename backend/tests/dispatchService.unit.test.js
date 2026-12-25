const test = require('node:test');
const assert = require('node:assert/strict');
const DeliveryAssignment = require('../src/models/DeliveryAssignment');
const DeliveryPartner = require('../src/models/DeliveryPartner');
const QuickOrder = require('../src/models/QuickOrder');
const { ensureDispatchGeoIndex, findEligibleCandidates, respondToAssignment } = require('../src/services/dispatchService');
const { haversineDistanceKm } = require('../src/services/pricingService');
const {
  computeRouteStats,
  reverseGeocodeWithMapbox,
  getOrderTrackingSnapshot,
  setTrackingSocketIo,
  updateOrderTrackingTelemetry,
} = require('../src/services/trackingService');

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
      lastLocationAccuracy: 120,
      metrics: {},
    },
    {
      _id: 'weak121',
      status: 'ACTIVE',
      documents: { verified: true },
      currentLocation: { type: 'Point', coordinates: [77.641, 12.9784] },
      maxBatchCapacity: 2,
      activeOrderCount: 0,
      lastLocationAccuracy: 121,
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
  assert.deepEqual(query.lastLocationAccuracy, { $lte: 120 });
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

test('computeRouteStats uses Mapbox Directions API first when token is configured and falls back cleanly', async () => {
  const originalFetch = global.fetch;
  const prevKey = process.env.MAPBOX_MAPS_API_KEY;
  process.env.MAPBOX_MAPS_API_KEY = 'pk.test_mapbox_directions_token';
  const requestedUrls = [];

  global.fetch = async (url) => {
    requestedUrls.push(String(url));
    if (String(url).includes('/directions/v5/mapbox/driving-traffic/')) {
      return {
        ok: true,
        json: async () => ({
          routes: [
            {
              distance: 2450,
              duration: 540,
              geometry: {
                coordinates: [
                  [77.641111, 12.971111],
                  [77.645555, 12.974444],
                  [77.651111, 12.978888],
                ],
              },
            },
          ],
        }),
      };
    }
    return { ok: false, json: async () => ({}) };
  };

  try {
    const route = await computeRouteStats([77.641111, 12.971111], [77.651111, 12.978888]);
    assert.ok(requestedUrls.some((u) => u.includes('api.mapbox.com/directions/v5/mapbox/driving-traffic/')));
    assert.deepEqual(route, {
      distanceKm: 2.45,
      etaMinutes: 9,
      polyline: [
        [12.971111, 77.641111],
        [12.974444, 77.645555],
        [12.978888, 77.651111],
      ],
      provider: 'MAPBOX',
    });

    // Fallback check when Mapbox fails on both profiles and OSRM responds
    requestedUrls.length = 0;
    global.fetch = async (url) => {
      requestedUrls.push(String(url));
      if (String(url).includes('router.project-osrm.org')) {
        return {
          ok: true,
          json: async () => ({
            routes: [
              {
                distance: 1800,
                duration: 300,
                geometry: {
                  coordinates: [
                    [77.661111, 12.981111],
                    [77.671111, 12.988888],
                  ],
                },
              },
            ],
          }),
        };
      }
      return { ok: false, json: async () => ({}) };
    };

    const fallbackRoute = await computeRouteStats([77.661111, 12.981111], [77.671111, 12.988888]);
    assert.ok(requestedUrls.some((u) => u.includes('api.mapbox.com/directions/v5/mapbox/driving-traffic/')));
    assert.ok(requestedUrls.some((u) => u.includes('api.mapbox.com/directions/v5/mapbox/driving/')));
    assert.equal(fallbackRoute?.provider, 'OSRM');
    assert.equal(fallbackRoute?.distanceKm, 1.8);
  } finally {
    global.fetch = originalFetch;
    if (prevKey === undefined) delete process.env.MAPBOX_MAPS_API_KEY;
    else process.env.MAPBOX_MAPS_API_KEY = prevKey;
  }
});

test('reverseGeocodeWithMapbox parses Mapbox v6 fullAddress, area, city and pincode', async () => {
  const originalFetch = global.fetch;
  const prevKey = process.env.MAPBOX_MAPS_API_KEY;
  process.env.MAPBOX_MAPS_API_KEY = 'pk.test_mapbox_reverse_token';
  let capturedUrl = '';

  global.fetch = async (url) => {
    capturedUrl = String(url);
    return {
      ok: true,
      json: async () => ({
        features: [
          {
            properties: {
              name: '100 Feet Road',
              full_address: '100 Feet Road, Indiranagar, Bengaluru 560038, India',
              context: {
                locality: { name: 'Indiranagar' },
                place: { name: 'Bengaluru' },
                postcode: { name: '560038' },
              },
            },
          },
        ],
      }),
    };
  };

  try {
    const place = await reverseGeocodeWithMapbox(12.978432, 77.640812);
    assert.ok(capturedUrl.includes('api.mapbox.com/search/geocode/v6/reverse'));
    assert.ok(capturedUrl.includes('longitude=77.640812&latitude=12.978432'));
    assert.deepEqual(place, {
      fullAddress: '100 Feet Road, Indiranagar, Bengaluru 560038, India',
      street: '100 Feet Road',
      area: 'Indiranagar',
      city: 'Bengaluru',
      pincode: '560038',
      provider: 'MAPBOX',
    });
  } finally {
    global.fetch = originalFetch;
    if (prevKey === undefined) delete process.env.MAPBOX_MAPS_API_KEY;
    else process.env.MAPBOX_MAPS_API_KEY = prevKey;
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

test('respondToAssignment handles duplicate ACCEPT idempotently for assigned rider and returns 409 for competing rider or expired offer', async (t) => {
  const originalFindById = DeliveryAssignment.findById;
  const originalOrderFindById = QuickOrder.findById;

  t.after(() => {
    DeliveryAssignment.findById = originalFindById;
    QuickOrder.findById = originalOrderFindById;
  });

  const assignedAssignment = {
    _id: 'assign-1',
    order: 'order-1',
    status: 'ASSIGNED',
    assignedPartner: 'partner-same',
    currentCandidate: null,
    attempts: [{ partner: 'partner-same', status: 'ACCEPTED', expiresAt: new Date(Date.now() + 20000) }],
  };
  DeliveryAssignment.findById = async () => assignedAssignment;
  QuickOrder.findById = async () => ({ _id: 'order-1', orderNumber: 'SWY-TEST-1' });

  // Duplicate ACCEPT by the same assigned partner -> idempotent success (no spurious 404/409)
  const repeatRes = await respondToAssignment({
    assignmentId: 'assign-1',
    partnerId: 'partner-same',
    decision: 'ACCEPT',
  });
  assert.equal(repeatRes.alreadyAccepted, true);
  assert.equal(repeatRes.order._id, 'order-1');

  // Competing rider trying to accept an already-assigned order -> 409 ORDER_ALREADY_ASSIGNED
  await assert.rejects(
    () => respondToAssignment({ assignmentId: 'assign-1', partnerId: 'partner-other', decision: 'ACCEPT' }),
    (err) => err.status === 409 && err.code === 'ORDER_ALREADY_ASSIGNED'
  );

  // Expired attempt -> 409 OFFER_EXPIRED
  DeliveryAssignment.findById = async () => ({
    _id: 'assign-2',
    order: 'order-2',
    status: 'OFFERED',
    assignedPartner: null,
    currentCandidate: 'partner-same',
    attempts: [{ partner: 'partner-same', status: 'OFFERED', expiresAt: new Date(Date.now() - 5000) }],
  });
  await assert.rejects(
    () => respondToAssignment({ assignmentId: 'assign-2', partnerId: 'partner-same', decision: 'ACCEPT' }),
    (err) => err.status === 409 && err.code === 'OFFER_EXPIRED'
  );
});

test('updateOrderTrackingTelemetry broadcasts live rider coordinates to customer, seller store, and rider rooms', async (t) => {
  const prevFetch = global.fetch;
  const emitted = [];
  setTrackingSocketIo({
    to: (room) => ({
      emit: (event, payload) => emitted.push({ room, event, payload }),
    }),
  });
  global.fetch = async () => ({ ok: false, json: async () => ({}) });

  t.after(() => {
    setTrackingSocketIo(null);
    global.fetch = prevFetch;
  });

  const orderDoc = {
    _id: 'ord-track-1',
    orderNumber: 'WM-LIVE-1',
    status: 'READY_FOR_PICKUP',
    deliveryPartner: 'rider-track-1',
    store: {
      _id: 'store-track-1',
      name: 'WayneMart Live Store',
      location: { coordinates: [77.6408, 12.9784] },
      prepTimeMinutes: 5,
    },
    deliveryAddress: {
      location: { coordinates: [77.6508, 12.9884] },
    },
    trackingMeta: {},
    save: async () => orderDoc,
  };

  const meta = await updateOrderTrackingTelemetry({
    order: orderDoc,
    riderCoords: [77.6412, 12.9788],
    updatedAt: new Date('2026-12-25T06:00:00.000Z'),
  });

  assert.equal(meta.trackingPhase, 'RIDER_HEADING_TO_SELLER');
  assert.deepEqual(meta.riderLocation.coordinates, [77.6412, 12.9788]);
  assert.ok(emitted.some((e) => e.room === 'order:ord-track-1' && e.event === 'delivery:location_update'));
  assert.ok(emitted.some((e) => e.room === 'store:store-track-1' && e.event === 'delivery:location_update'));
  assert.ok(emitted.some((e) => e.room === 'delivery:rider-track-1' && e.event === 'delivery:location_update'));
});
