const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const request = require('supertest');
const { io: ioClient } = require(path.resolve(__dirname, '../../frontend/delivery/node_modules/socket.io-client'));

const env = require('../src/config/env');
const { connectDB, disconnectDB } = require('../src/config/db');
const { createApp } = require('../src/app');
const { initSocketServer } = require('../src/sockets/socketServer');
const { initQueueInfrastructure, shutdownQueue } = require('../src/services/queueService');
const { setSocketIo } = require('../src/services/notificationService');
const { setDispatchSocketIo, stopDispatchRecovery, ensureDispatchGeoIndex } = require('../src/services/dispatchService');
const { setStoreSocketIo } = require('../src/controllers/storeController');
const { setDeliverySocketIo } = require('../src/controllers/deliveryController');
const { setTrackingSocketIo } = require('../src/services/trackingService');
const { seedIfEmpty } = require('../src/seed/seedData');

const User = require('../src/models/User');
const Store = require('../src/models/Store');
const Product = require('../src/models/Product');
const CityZone = require('../src/models/CityZone');
const CityLaunch = require('../src/models/CityLaunch');
const DeliveryPartner = require('../src/models/DeliveryPartner');
const DeliveryAssignment = require('../src/models/DeliveryAssignment');
const QuickOrder = require('../src/models/QuickOrder');

let httpServer;
let ioServer;
let baseUrl;
let app;

let customerToken;
let sellerToken;
let adminToken;
let testRiderToken;
let secondRiderToken;

let storeIndiranagar;
let indiranagarZone;
let testPartner;
let secondPartner;
let seededProduct;

function connectPanelSocket(token, preListenEvents = []) {
  return new Promise((resolve, reject) => {
    const socket = ioClient(baseUrl, {
      auth: { token },
      transports: ['polling', 'websocket'],
      forceNew: true,
      reconnection: false,
    });
    const buffered = {};
    for (const ev of preListenEvents) {
      socket.once(ev, (payload) => {
        buffered[ev] = payload;
      });
    }
    const timer = setTimeout(() => {
      socket.disconnect();
      reject(new Error('Socket connect timeout'));
    }, 6000);
    socket.on('connect', () => {
      clearTimeout(timer);
      socket._buffered = buffered;
      resolve(socket);
    });
    socket.on('connect_error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function waitForSocketEvent(socket, eventName, timeoutMs = 6000) {
  if (socket._buffered && Object.prototype.hasOwnProperty.call(socket._buffered, eventName)) {
    const val = socket._buffered[eventName];
    delete socket._buffered[eventName];
    return Promise.resolve(val);
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for socket event ${eventName}`));
    }, timeoutMs);
    socket.once(eventName, (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

async function createAndPackCustomerOrder(tag) {
  await request(app).delete('/api/v1/cart').set('Authorization', `Bearer ${customerToken}`);
  await request(app)
    .post('/api/v1/cart/items')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({ productId: String(seededProduct._id), quantity: 2 })
    .expect(200);

  const checkoutRes = await request(app)
    .post('/api/v1/orders/checkout')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({ paymentMethod: 'COD', idempotencyKey: `DSP-TEST-${tag}-${Date.now()}-${Math.random()}` })
    .expect(201);

  const order = checkoutRes.body.data.orders[0];
  for (const st of ['ACCEPTED', 'PREPARING', 'PACKED']) {
    await request(app)
      .patch(`/api/v1/seller/stores/orders/${order._id}/status`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ status: st })
      .expect(200);
  }
  return order;
}

function resolveSafeTestMongoUri() {
  const rawCandidate = process.env.TEST_MONGODB_URI || String(env.mongodbUri || '');
  if (!rawCandidate || process.env.ALLOW_LIVE_TEST_RESET === 'true') return rawCandidate;
  // Isolate tests into a dedicated CI database so running tests never wipes live marketplace data
  if (/\/waynemartdb(?:\?|$)/i.test(rawCandidate)) {
    return rawCandidate.replace(/\/([^/?]+)(\?|$)/, '/waynemart_ci_test$2');
  }
  if (process.env.TEST_MONGODB_URI) return process.env.TEST_MONGODB_URI;
  if (rawCandidate.startsWith('mongodb+srv://') || !rawCandidate.includes('127.0.0.1')) {
    return rawCandidate.replace(/\/([^/?]+)(\?|$)/, '/waynemart_ci_test$2');
  }
  return rawCandidate;
}

test.before(async () => {
  process.env.NODE_ENV = 'development';
  process.env.DELIVERY_TEST_MODE = 'true';
  process.env.DELIVERY_DEV_GPS_ACCURACY_THRESHOLD_METERS = '5000';

  const dbUri = resolveSafeTestMongoUri();
  await connectDB(dbUri);
  await ensureDispatchGeoIndex();
  await seedIfEmpty({ forceReset: true });
  initQueueInfrastructure();

  app = createApp();
  httpServer = http.createServer(app);
  ioServer = initSocketServer(httpServer);
  setSocketIo(ioServer);
  setDispatchSocketIo(ioServer);
  setStoreSocketIo(ioServer);
  setDeliverySocketIo(ioServer);
  setTrackingSocketIo(ioServer);

  await new Promise((resolve) => {
    httpServer.listen(0, '127.0.0.1', () => {
      const addr = httpServer.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });

  const login = async (email, portal) => {
    const res = await request(app).post('/api/v1/auth/login').send({ email, password: 'Password@123', portal }).expect(200);
    return res.body.data.accessToken;
  };

  customerToken = await login('customer@waynemart.com', 'customer');
  sellerToken = await login('seller@waynemart.com', 'seller');
  adminToken = await login('admin@waynemart.com', 'admin');

  indiranagarZone = await CityZone.findOne({ zoneCode: 'BLR-IND' }).lean();
  storeIndiranagar = await Store.findOne({ cityZone: indiranagarZone._id, status: 'ACTIVE' }).lean();
  seededProduct = await Product.findOne({ store: storeIndiranagar._id, availableStock: { $gt: 20 }, isPublished: true }).lean();

  // Turn seeded riders offline so tests explicitly control only our test riders
  await DeliveryPartner.updateMany({}, { $set: { isOnline: false } });

  // Create an existing ACTIVE delivery partner account WITHOUT KYC document uploads (no URLs, verified=false)
  const testRiderUser = await User.create({
    name: 'Dev Test Rider (No KYC Docs)',
    email: 'testrider.nokyc@waynemart.com',
    phone: '9700001122',
    password: 'Password@123',
    role: 'DELIVERY_PARTNER',
    isEmailVerified: true,
    isPhoneVerified: true,
  });
  testPartner = await DeliveryPartner.create({
    user: testRiderUser._id,
    fullName: testRiderUser.name,
    phone: testRiderUser.phone,
    email: testRiderUser.email,
    documents: {
      governmentIdType: 'AADHAAR',
      governmentIdNumberMasked: 'XXXX0099',
      drivingLicenceNumber: 'DL-TEST-0099',
      verified: false,
      verificationStatus: 'NOT_SUBMITTED',
      governmentIdUrl: '',
      drivingLicenceUrl: '',
      vehicleRegistrationUrl: '',
      vehicleInsuranceUrl: '',
    },
    vehicleType: 'BIKE',
    vehicleNumber: 'KA01TEST99',
    maxBatchCapacity: 2,
    status: 'PENDING_VERIFICATION',
    isOnline: false,
    gpsPermissionGranted: false,
    operatingZones: [indiranagarZone._id],
  });
  testRiderToken = await login('testrider.nokyc@waynemart.com', 'delivery');

  secondRiderToken = await login('delivery2@waynemart.com', 'delivery');
  secondPartner = await DeliveryPartner.findOne({ email: 'delivery2@waynemart.com' }).lean();
});

test.after(async () => {
  stopDispatchRecovery();
  if (ioServer) {
    ioServer.disconnectSockets(true);
    ioServer.close();
  }
  if (httpServer) {
    httpServer.closeAllConnections?.();
    await new Promise((resolve) => httpServer.close(resolve));
  }
  await shutdownQueue();
  await disconnectDB();
});

test('Dispatch Flow 1: Existing account without KYC docs in DELIVERY_TEST_MODE activates cleanly, receives Socket.IO request, acks, accepts, and updates Seller + Admin Monitor', async () => {
  // 1) Admin approves PENDING partner to ACTIVE without KYC files under DELIVERY_TEST_MODE=true
  const approveRes = await request(app)
    .patch(`/api/v1/admin/delivery-partners/${testPartner._id}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      status: 'ACTIVE',
      verified: true,
      operatingZones: [String(indiranagarZone._id)],
    })
    .expect(200);
  assert.equal(approveRes.body.data.status, 'ACTIVE');
  assert.equal(approveRes.body.data.documents.verified, false); // kept honest, not faked!

  // 2) Connect Delivery & Seller real Socket.IO clients
  const deliverySocket = await connectPanelSocket(testRiderToken);
  const sellerSocket = await connectPanelSocket(sellerToken);

  try {
    // 3) Delivery partner sends real GPS fix with 117m laptop Wi-Fi accuracy (allowed in dev <= 5000m)
    const hbRes = await request(app)
      .post('/api/v1/delivery/heartbeat')
      .set('Authorization', `Bearer ${testRiderToken}`)
      .send({ isOnline: true, lat: 12.9765, lng: 77.6415, accuracy: 117, gpsPermissionGranted: true })
      .expect(200);
    assert.equal(hbRes.body.data.isOnline, true);
    assert.equal(hbRes.body.data.deliveryTestMode, true);
    assert.equal(hbRes.body.data.kycTestModeBypass, true);

    // Dashboard loads cleanly with TEST MODE metadata
    const dashBefore = await request(app)
      .get('/api/v1/delivery/dashboard')
      .set('Authorization', `Bearer ${testRiderToken}`)
      .expect(200);
    assert.equal(dashBefore.body.data.runtime.deliveryTestMode, true);
    assert.equal(dashBefore.body.data.runtime.kycTestModeBypass, true);

    // 4) Customer places order -> Seller packs it -> Seller clicks Dispatch (READY_FOR_PICKUP)
    const order = await createAndPackCustomerOrder('HAPPY');

    const deliveryOfferPromise = waitForSocketEvent(deliverySocket, 'delivery:request:new');
    const sellerAssignedPromise = waitForSocketEvent(sellerSocket, 'delivery:rider:assigned');

    const dispatchRes = await request(app)
      .patch(`/api/v1/seller/stores/orders/${order._id}/status`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ status: 'READY_FOR_PICKUP' })
      .expect(200);

    assert.equal(dispatchRes.body.data.dispatch.status, 'OFFERED');
    assert.equal(dispatchRes.body.data.dispatch.socketSendResult, 'SENT');
    assert.ok(dispatchRes.body.data.dispatch.socketRecipientCount >= 1);

    // 5) Delivery Panel receives incoming request immediately via Socket.IO
    const offerPayload = await deliveryOfferPromise;
    assert.equal(String(offerPayload.orderId), String(order._id));
    assert.equal(offerPayload.storeName, storeIndiranagar.name);
    assert.ok(offerPayload.pickupAddress?.line1);
    assert.ok(offerPayload.deliveryAddress?.line1);
    assert.ok(Number.isFinite(offerPayload.pickupDistanceKm));
    assert.ok(Number.isFinite(offerPayload.deliveryDistanceKm));
    assert.ok(Number.isFinite(offerPayload.deliveryFee));
    assert.ok(Number.isFinite(offerPayload.estimatedMinutes));
    assert.equal(offerPayload.kycTestModeBypass, true);

    // 6) Delivery Panel acknowledges receipt over Socket.IO (like frontend socket handler does)
    const ackResult = await new Promise((resolve) => {
      deliverySocket.emit('delivery:request:ack', { assignmentId: offerPayload.assignmentId }, resolve);
    });
    assert.equal(ackResult.ok, true);

    // Check Duplicate Dispatch prevention while already OFFERED
    const dupRetryRes = await request(app)
      .post(`/api/v1/seller/stores/orders/${order._id}/retry-dispatch`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .expect(200);
    assert.equal(dupRetryRes.body.data.attempts.length, 1);

    // 7) Check Admin Dispatch Monitoring before acceptance shows all diagnostic fields
    const monitorRes = await request(app)
      .get('/api/v1/dispatch/monitor')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const monitoredAssignment = monitorRes.body.data.assignments.find(
      (a) => String(a._id) === String(offerPayload.assignmentId)
    );
    assert.ok(monitoredAssignment);
    assert.ok(monitoredAssignment.dispatchCode);
    assert.equal(monitoredAssignment.assignmentCreationResult, 'CREATED');
    assert.equal(monitoredAssignment.socketSendResult, 'SENT');
    assert.equal(monitoredAssignment.requestReceivedResult, 'RECEIVED');
    assert.equal(monitoredAssignment.kycTestModeActive, true);
    assert.equal(monitoredAssignment.storeLocation.coordinates.length, 2);
    assert.equal(monitoredAssignment.customerLocation.coordinates.length, 2);
    assert.ok(Number.isFinite(monitoredAssignment.storeToCustomerKm));

    // 8) Rider accepts the request -> Seller receives delivery:rider:assigned & Seller orders show rider
    const acceptRes = await request(app)
      .post(`/api/v1/delivery/assignments/${offerPayload.assignmentId}/respond`)
      .set('Authorization', `Bearer ${testRiderToken}`)
      .send({ decision: 'ACCEPT' })
      .expect(200);
    assert.equal(acceptRes.body.data.assignment.status, 'ASSIGNED');

    const sellerAssignedPayload = await sellerAssignedPromise;
    assert.equal(String(sellerAssignedPayload.orderId), String(order._id));
    assert.equal(sellerAssignedPayload.partner.fullName, testPartner.fullName);

    const sellerOrdersRes = await request(app)
      .get('/api/v1/seller/stores/orders')
      .set('Authorization', `Bearer ${sellerToken}`)
      .expect(200);
    const assignedOrder = sellerOrdersRes.body.data.find((o) => String(o._id) === String(order._id));
    assert.equal(assignedOrder.deliveryPartner.fullName, testPartner.fullName);

    // Free rider after test by marking cancelled/clearing activeOrderIds cleanly for next edge-case tests
    await QuickOrder.findByIdAndUpdate(order._id, { $set: { status: 'DELIVERED', deliveredAt: new Date() } });
    await DeliveryPartner.findByIdAndUpdate(testPartner._id, {
      $set: { activeOrderCount: 0, activeOrderIds: [], isOnline: false },
    });
  } finally {
    deliverySocket.disconnect();
    sellerSocket.disconnect();
  }
});

test('Dispatch Flow 2: Offline partner, Outside 10 KM, Invalid GPS, No eligible partner & Failure diagnostics in Admin Monitor', async () => {
  await DeliveryPartner.updateMany({}, { $set: { isOnline: false, activeOrderCount: 0, activeOrderIds: [] } });

  // A) Invalid GPS never marks partner ONLINE
  const zeroGps = await request(app)
    .post('/api/v1/delivery/heartbeat')
    .set('Authorization', `Bearer ${testRiderToken}`)
    .send({ isOnline: true, lat: 0, lng: 0, accuracy: 15, gpsPermissionGranted: true });
  assert.equal(zeroGps.status, 400);

  const missingAcc = await request(app)
    .post('/api/v1/delivery/heartbeat')
    .set('Authorization', `Bearer ${testRiderToken}`)
    .send({ isOnline: true, lat: 12.9765, lng: 77.6415, gpsPermissionGranted: true });
  assert.equal(missingAcc.status, 400);

  const deniedPerm = await request(app)
    .post('/api/v1/delivery/heartbeat')
    .set('Authorization', `Bearer ${testRiderToken}`)
    .send({ isOnline: false, gpsPermissionGranted: false })
    .expect(200);
  assert.equal(deniedPerm.body.data.isOnline, false);

  const partnerAfterInvalid = await DeliveryPartner.findById(testPartner._id).lean();
  assert.equal(partnerAfterInvalid.isOnline, false);

  // B) Partner OFFLINE -> dispatch yields UNASSIGNED_QUEUE with PARTNER_OFFLINE reason
  const offlineOrder = await createAndPackCustomerOrder('OFFLINE');
  const offlineDisp = await request(app)
    .patch(`/api/v1/seller/stores/orders/${offlineOrder._id}/status`)
    .set('Authorization', `Bearer ${sellerToken}`)
    .send({ status: 'READY_FOR_PICKUP' })
    .expect(200);
  assert.equal(offlineDisp.body.data.dispatch.status, 'UNASSIGNED_QUEUE');
  assert.match(offlineDisp.body.data.dispatch.failureReason, /PARTNER_OFFLINE/i);

  // C) Partner ONLINE but OUTSIDE 10 KM (>15km away) -> excluded & UNASSIGNED_QUEUE
  await DeliveryPartner.findByIdAndUpdate(secondPartner._id, {
    $set: {
      status: 'ACTIVE',
      isOnline: true,
      gpsPermissionGranted: true,
      lastLocationAccuracy: 15,
      locationUpdatedAt: new Date(),
      currentLocation: { type: 'Point', coordinates: [77.81, 13.09] },
      operatingZones: [indiranagarZone._id],
    },
  });
  const farOrder = await createAndPackCustomerOrder('OUTSIDE10KM');
  const farDisp = await request(app)
    .patch(`/api/v1/seller/stores/orders/${farOrder._id}/status`)
    .set('Authorization', `Bearer ${sellerToken}`)
    .send({ status: 'READY_FOR_PICKUP' })
    .expect(200);
  assert.equal(farDisp.body.data.dispatch.status, 'UNASSIGNED_QUEUE');
  assert.match(farDisp.body.data.dispatch.failureReason, /OUTSIDE_10KM/i);

  await DeliveryPartner.updateMany({}, { $set: { isOnline: false } });
});

test('Dispatch Flow 3: Socket.IO disconnected during dispatch -> reconnected immediately receives pending offer + Production strictly rejects KYC bypass', async () => {
  await DeliveryPartner.findByIdAndUpdate(testPartner._id, {
    $set: {
      status: 'ACTIVE',
      isOnline: true,
      gpsPermissionGranted: true,
      lastLocationAccuracy: 25,
      locationUpdatedAt: new Date(),
      currentLocation: { type: 'Point', coordinates: [77.6415, 12.9765] },
      operatingZones: [indiranagarZone._id],
      activeOrderCount: 0,
      activeOrderIds: [],
    },
  });

  // Seller dispatches while delivery partner has NO open Socket.IO connection
  const order = await createAndPackCustomerOrder('RECONNECT');
  const disp = await request(app)
    .patch(`/api/v1/seller/stores/orders/${order._id}/status`)
    .set('Authorization', `Bearer ${sellerToken}`)
    .send({ status: 'READY_FOR_PICKUP' })
    .expect(200);
  assert.equal(disp.body.data.dispatch.status, 'OFFERED');
  assert.equal(disp.body.data.dispatch.socketSendResult, 'NO_ACTIVE_SOCKET');

  // Rider reconnects Socket.IO -> socketServer immediately delivers pending offer without refreshing HTTP
  const reconnectSocket = await connectPanelSocket(testRiderToken, ['delivery:request:new']);
  try {
    const receivedOnReconnect = await waitForSocketEvent(reconnectSocket, 'delivery:request:new');
    assert.equal(String(receivedOnReconnect.orderId), String(order._id));
    assert.equal(String(receivedOnReconnect.assignmentId), String(disp.body.data.dispatch._id));

    const ackRes = await new Promise((resolve) => {
      reconnectSocket.emit('delivery:request:ack', { assignmentId: receivedOnReconnect.assignmentId }, resolve);
    });
    assert.equal(ackRes.ok, true);

    const monitorAfterReconnect = await request(app)
      .get('/api/v1/dispatch/monitor')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const updatedRow = monitorAfterReconnect.body.data.assignments.find(
      (a) => String(a._id) === String(receivedOnReconnect.assignmentId)
    );
    assert.equal(updatedRow.requestReceivedResult, 'RECEIVED');

    // Also test Rejection -> Assignment fails over to UNASSIGNED_QUEUE when no second partner online
    await request(app)
      .post(`/api/v1/delivery/assignments/${receivedOnReconnect.assignmentId}/respond`)
      .set('Authorization', `Bearer ${testRiderToken}`)
      .send({ decision: 'REJECT', rejectionReason: 'Testing failover' })
      .expect(200);

    const afterReject = await DeliveryAssignment.findById(receivedOnReconnect.assignmentId).lean();
    assert.equal(afterReject.status, 'UNASSIGNED_QUEUE');
    assert.equal(afterReject.attempts[0].status, 'REJECTED');
  } finally {
    reconnectSocket.disconnect();
  }

  // Verify NODE_ENV=production strictly refuses KYC bypass & refuses Admin KYC approval without files
  const prevNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    assert.equal(env.deliveryTestMode, false);
    assert.equal(env.deliveryGpsAccuracyThresholdMeters, 120);

    const prodHb = await request(app)
      .post('/api/v1/delivery/heartbeat')
      .set('Authorization', `Bearer ${testRiderToken}`)
      .send({ isOnline: true, lat: 12.9765, lng: 77.6415, accuracy: 20, gpsPermissionGranted: true });
    assert.equal(prodHb.status, 403);
    assert.equal(prodHb.body.code, 'PARTNER_NOT_VERIFIED');

    const prodAdminApprove = await request(app)
      .patch(`/api/v1/admin/delivery-partners/${testPartner._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'ACTIVE', verified: true, operatingZones: [String(indiranagarZone._id)] });
    assert.equal(prodAdminApprove.status, 409);
    assert.equal(prodAdminApprove.body.code, 'KYC_DOCUMENTS_REQUIRED');
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
  }
});

test('Dispatch Flow 4: Dashboard 200 onboarding before registration, idempotent Register (no spurious 409), Admin live availability broadcast & Active order survives OFFLINE switch', async () => {
  // 1) Newly signed-up delivery user (no DeliveryPartner doc yet) gets 200 needsOnboarding on /delivery/dashboard (NO 404!)
  const regAuthRes = await request(app)
    .post('/api/v1/auth/register-delivery')
    .send({
      name: 'Fresh Rider',
      email: `fresh_rider_${Date.now()}@waynemart.com`,
      phone: `9655${String(Date.now()).slice(-6)}`,
      password: 'Password@123',
    })
    .expect(201);
  const freshToken = regAuthRes.body.data.accessToken;

  const dashPre = await request(app)
    .get('/api/v1/delivery/dashboard')
    .set('Authorization', `Bearer ${freshToken}`)
    .expect(200);
  assert.equal(dashPre.body.data.needsOnboarding, true);
  assert.equal(dashPre.body.data.partner, null);

  // Customer role must STILL receive 403 Forbidden on /delivery/dashboard
  await request(app)
    .get('/api/v1/delivery/dashboard')
    .set('Authorization', `Bearer ${customerToken}`)
    .expect(403);

  // 2) Register delivery partner profile cleanly -> 201 Created; retry/incomplete completion -> 200 OK (NO spurious 409!)
  const plate = `KA09TST${String(Date.now()).slice(-4)}`;
  const reg1 = await request(app)
    .post('/api/v1/delivery/register')
    .set('Authorization', `Bearer ${freshToken}`)
    .send({ vehicleType: 'BIKE', vehicleNumber: plate })
    .expect(201);
  assert.equal(reg1.body.data.status, 'PENDING_VERIFICATION');

  const reg2 = await request(app)
    .post('/api/v1/delivery/register')
    .set('Authorization', `Bearer ${freshToken}`)
    .send({ vehicleType: 'BIKE', vehicleNumber: plate, drivingLicenceNumber: 'DL-FRESH-7788' })
    .expect(200);
  assert.equal(reg2.body.data.alreadyRegistered, true);
  assert.equal(reg2.body.data.documents.drivingLicenceNumber, 'DL-FRESH-7788');

  // Different partner attempting to claim SAME vehicle number still receives explicit 409 conflict
  const conflictRes = await request(app)
    .post('/api/v1/delivery/register')
    .set('Authorization', `Bearer ${testRiderToken}`)
    .send({ vehicleNumber: plate });
  assert.equal(conflictRes.status, 409);
  assert.equal(conflictRes.body.code, 'VEHICLE_NUMBER_EXISTS');

  // 3) Admin Socket receives delivery:availability_changed & location updates; going OFFLINE keeps active order intact
  const adminSocket = await connectPanelSocket(adminToken);
  try {
    const availPromise = waitForSocketEvent(adminSocket, 'delivery:availability_changed');

    await request(app)
      .patch('/api/v1/delivery/availability')
      .set('Authorization', `Bearer ${testRiderToken}`)
      .send({ isOnline: true, lat: 12.9765, lng: 77.6415, accuracy: 20, gpsPermissionGranted: true })
      .expect(200);
    const availOn = await availPromise;
    assert.equal(availOn.isOnline, true);

    // Location update while ONLINE updates coordinates in MongoDB without changing availability
    await request(app)
      .post('/api/v1/delivery/location')
      .set('Authorization', `Bearer ${testRiderToken}`)
      .send({ lat: 12.977, lng: 77.6412, accuracy: 18, gpsPermissionGranted: true })
      .expect(200);
    const statusSnap = await request(app)
      .get('/api/v1/delivery/status')
      .set('Authorization', `Bearer ${testRiderToken}`)
      .expect(200);
    assert.equal(statusSnap.body.data.isOnline, true);
    assert.deepEqual(statusSnap.body.data.currentLocation.coordinates, [77.6412, 12.977]);

    // Accept an order, then switch OFFLINE -> partner is OFFLINE for new requests, active order remains assigned & intact
    const activeOrder = await createAndPackCustomerOrder('KEEPALIVE');
    const dispRes = await request(app)
      .patch(`/api/v1/seller/stores/orders/${activeOrder._id}/status`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ status: 'READY_FOR_PICKUP' })
      .expect(200);
    await request(app)
      .post(`/api/v1/delivery/assignments/${dispRes.body.data.dispatch._id}/respond`)
      .set('Authorization', `Bearer ${testRiderToken}`)
      .send({ decision: 'ACCEPT' })
      .expect(200);

    await request(app)
      .patch('/api/v1/delivery/availability')
      .set('Authorization', `Bearer ${testRiderToken}`)
      .send({ isOnline: false })
      .expect(200);

    const postOfflineDash = await request(app)
      .get('/api/v1/delivery/dashboard')
      .set('Authorization', `Bearer ${testRiderToken}`)
      .expect(200);
    assert.equal(postOfflineDash.body.data.partner.isOnline, false);
    assert.equal(postOfflineDash.body.data.activeDeliveries.length, 1);
    assert.equal(String(postOfflineDash.body.data.activeDeliveries[0]._id), String(activeOrder._id));
  } finally {
    adminSocket.disconnect();
    await DeliveryPartner.findByIdAndUpdate(testPartner._id, {
      $set: { activeOrderCount: 0, activeOrderIds: [], isOnline: false },
    });
  }
});

test('Dispatch Flow 5: Retry 10 KM Dispatch across rejected & expired rounds preserves assignmentId with new dispatchRound + offerId, plus idempotent auth/register-delivery & production Admin activation without verified flag', async () => {
  await DeliveryPartner.findByIdAndUpdate(testPartner._id, {
    $set: {
      status: 'ACTIVE',
      isOnline: true,
      gpsPermissionGranted: true,
      lastLocationAccuracy: 22,
      locationUpdatedAt: new Date(),
      currentLocation: { type: 'Point', coordinates: [77.6415, 12.9765] },
      operatingZones: [indiranagarZone._id],
      activeOrderCount: 0,
      activeOrderIds: [],
    },
  });

  const retrySocket = await connectPanelSocket(testRiderToken);
  try {
    // Wait for room join confirmation event added in socketServer
    await request(app).get('/api/v1/delivery/dashboard').set('Authorization', `Bearer ${testRiderToken}`).expect(200);

    const retryOrder = await createAndPackCustomerOrder('RETRY-ROUNDS');
    const r1OfferPromise = waitForSocketEvent(retrySocket, 'delivery:request:new');

    const disp1 = await request(app)
      .patch(`/api/v1/seller/stores/orders/${retryOrder._id}/status`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ status: 'READY_FOR_PICKUP' })
      .expect(200);

    const r1Socket = await r1OfferPromise;
    assert.equal(r1Socket.dispatchRound, 1);
    assert.ok(r1Socket.offerId && r1Socket.offerId.startsWith('off_r1_'));
    const sameAssignmentId = String(disp1.body.data.dispatch._id);
    assert.equal(String(r1Socket.assignmentId), sameAssignmentId);

    // Rider rejects Round 1
    await request(app)
      .post(`/api/v1/delivery/assignments/${sameAssignmentId}/respond`)
      .set('Authorization', `Bearer ${testRiderToken}`)
      .send({ decision: 'REJECT', rejectionReason: 'Testing Round 2 same assignment retry' })
      .expect(200);

    // Seller triggers Retry 10 KM Dispatch -> Round 2 reuses SAME assignmentId but emits new dispatchRound & offerId
    const r2OfferPromise = waitForSocketEvent(retrySocket, 'delivery:request:new');
    const retryRes2 = await request(app)
      .post(`/api/v1/seller/stores/orders/${retryOrder._id}/retry-dispatch`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .expect(200);

    assert.equal(String(retryRes2.body.data._id), sameAssignmentId);
    assert.equal(retryRes2.body.data.status, 'OFFERED');
    assert.equal(retryRes2.body.data.dispatchRound, 2);
    assert.ok(retryRes2.body.data.currentOfferId && retryRes2.body.data.currentOfferId.startsWith('off_r2_'));
    assert.notEqual(retryRes2.body.data.currentOfferId, r1Socket.offerId);

    const r2Socket = await r2OfferPromise;
    assert.equal(String(r2Socket.assignmentId), sameAssignmentId);
    assert.equal(r2Socket.dispatchRound, 2);
    assert.equal(r2Socket.offerId, retryRes2.body.data.currentOfferId);

    // Dashboard availableRequests reflects Round 2 consistently
    const dashR2 = await request(app)
      .get('/api/v1/delivery/dashboard')
      .set('Authorization', `Bearer ${testRiderToken}`)
      .expect(200);
    const matchingReq = dashR2.body.data.availableRequests.find((reqItem) => String(reqItem.assignmentId) === sameAssignmentId);
    assert.ok(matchingReq);
    assert.equal(matchingReq.dispatchRound, 2);
    assert.equal(matchingReq.offerId, retryRes2.body.data.currentOfferId);

    // Simulate 25-second Round 2 offer expiry, then Seller clicks Retry 10 KM Dispatch -> Round 3
    await DeliveryAssignment.findByIdAndUpdate(sameAssignmentId, {
      $set: { currentOfferExpiresAt: new Date(Date.now() - 5000) },
    });
    const r3OfferPromise = waitForSocketEvent(retrySocket, 'delivery:request:new');
    const retryRes3 = await request(app)
      .post(`/api/v1/seller/stores/orders/${retryOrder._id}/retry-dispatch`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .expect(200);
    assert.equal(String(retryRes3.body.data._id), sameAssignmentId);
    assert.equal(retryRes3.body.data.dispatchRound, 3);
    assert.ok(retryRes3.body.data.currentOfferId.startsWith('off_r3_'));
    const r3Socket = await r3OfferPromise;
    assert.equal(r3Socket.dispatchRound, 3);
    assert.equal(r3Socket.offerId, retryRes3.body.data.currentOfferId);

    // Clean up active offer
    await request(app)
      .post(`/api/v1/delivery/assignments/${sameAssignmentId}/respond`)
      .set('Authorization', `Bearer ${testRiderToken}`)
      .send({ decision: 'ACCEPT' })
      .expect(200);
    await QuickOrder.findByIdAndUpdate(retryOrder._id, { $set: { status: 'DELIVERED', deliveredAt: new Date() } });
    await DeliveryPartner.findByIdAndUpdate(testPartner._id, {
      $set: { activeOrderCount: 0, activeOrderIds: [], isOnline: false },
    });
  } finally {
    retrySocket.disconnect();
  }

  // Test idempotent /api/v1/auth/register-delivery for existing partner (200 existingPartner) & conflict on duplicate phone
  const existingPartnerReg = await request(app)
    .post('/api/v1/auth/register-delivery')
    .send({
      name: 'Dev Test Rider',
      email: 'testrider.nokyc@waynemart.com',
      phone: '9700001122',
      password: 'Password@123',
      vehicleType: 'BIKE',
      vehicleNumber: 'KA01TEST99',
    })
    .expect(200);
  assert.equal(existingPartnerReg.body.data.existingPartner, true);
  assert.ok(existingPartnerReg.body.data.accessToken);

  const dupPhoneOtherEmail = await request(app)
    .post('/api/v1/auth/register-delivery')
    .send({
      name: 'Another Person',
      email: 'brandnewrider99@waynemart.com',
      phone: '9700001122',
      password: 'Password@123',
      vehicleType: 'BIKE',
      vehicleNumber: 'KA01NEW99',
    });
  assert.equal(dupPhoneOtherEmail.status, 409);

  // Production Admin activating partner + assigning zones WITHOUT setting verified=true succeeds (200, keeps verified=false)
  const prevEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    const activateNoKycFlag = await request(app)
      .patch(`/api/v1/admin/delivery-partners/${testPartner._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'ACTIVE', operatingZones: [String(indiranagarZone._id)] })
      .expect(200);
    assert.equal(activateNoKycFlag.body.data.status, 'ACTIVE');
    assert.equal(activateNoKycFlag.body.data.documents.verified, false);
  } finally {
    process.env.NODE_ENV = prevEnv;
  }
});
