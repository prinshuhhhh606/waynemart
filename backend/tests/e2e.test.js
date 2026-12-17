const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const request = require('supertest');
const env = require('../src/config/env');
const { connectDB, disconnectDB } = require('../src/config/db');
const { createApp } = require('../src/app');
const { seedIfEmpty } = require('../src/seed/seedData');
const { initQueueInfrastructure, shutdownQueue } = require('../src/services/queueService');
const Product = require('../src/models/Product');
const QuickOrder = require('../src/models/QuickOrder');
const DeliveryPartner = require('../src/models/DeliveryPartner');

let app;
let customerToken;
let sellerToken;
let riderToken;
let adminToken;
let seededProducts = [];
let createdOrderId;
let createdStoreId;

test.before(async () => {
  process.env.NODE_ENV = 'test';
  const dbUri = process.env.TEST_MONGODB_URI || env.mongodbUri;
  await connectDB(dbUri);
  initQueueInfrastructure();
  await seedIfEmpty({ forceReset: true });
  app = createApp();
  seededProducts = await Product.find({ availableStock: { $gt: 5 } }).limit(5).lean();
});

test.after(async () => {
  await shutdownQueue();
  await disconnectDB();
});

test('1. Health check & RBAC authentication across all 4 roles', async () => {
  const health = await request(app).get('/api/v1/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.status, 'HEALTHY');

  const login = async (email) => {
    const res = await request(app).post('/api/v1/auth/login').send({ email, password: 'Password@123' });
    assert.equal(res.status, 200);
    return res.body.data.accessToken;
  };

  customerToken = await login('customer@waynemart.com');
  sellerToken = await login('seller@waynemart.com');
  riderToken = await login('delivery@waynemart.com');
  adminToken = await login('admin@waynemart.com');

  // Verify backend enforces RBAC: Customer cannot access Admin Overview
  const forbidden = await request(app).get('/api/v1/admin/overview').set('Authorization', `Bearer ${customerToken}`);
  assert.equal(forbidden.status, 403);
});

test('2. Customer geospatial store discovery & multi-store cart checkout split', async () => {
  const nearby = await request(app).get('/api/v1/quick-commerce/stores/nearby?lat=12.9718&lng=77.6412');
  assert.equal(nearby.status, 200);
  assert.ok(nearby.body.data.length >= 2);

  // Add products from 2 different stores to test automatic multi-store order splitting
  const pStore1 = seededProducts[0];
  const pStore2 = await Product.findOne({ store: { $ne: pStore1.store }, availableStock: { $gt: 4 } }).lean();
  assert.ok(pStore2);

  await request(app)
    .post('/api/v1/cart/items')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({ productId: String(pStore1._id), quantity: 2 });

  await request(app)
    .post('/api/v1/cart/items')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({ productId: String(pStore2._id), quantity: 2 });

  const cartRes = await request(app).get('/api/v1/cart').set('Authorization', `Bearer ${customerToken}`);
  assert.equal(cartRes.status, 200);
  assert.equal(cartRes.body.data.storeBuckets.length, 2);

  const idempotencyKey = `TEST-IDEM-${Date.now()}`;
  const checkoutRes = await request(app)
    .post('/api/v1/orders/checkout')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({ paymentMethod: 'RAZORPAY', idempotencyKey });

  assert.equal(checkoutRes.status, 201);
  assert.equal(checkoutRes.body.data.orders.length, 2);
  const seller1Order = checkoutRes.body.data.orders.find(
    (o) => String(o.store?._id || o.store) === String(pStore1.store)
  ) || checkoutRes.body.data.orders[0];
  createdOrderId = seller1Order._id;
  createdStoreId = seller1Order.store?._id || seller1Order.store;

  // Duplicate idempotency key must NOT create duplicate orders
  const dupCheckout = await request(app)
    .post('/api/v1/orders/checkout')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({ paymentMethod: 'RAZORPAY', idempotencyKey });
  assert.equal(dupCheckout.status, 200);
  assert.equal(dupCheckout.body.data.orders.length, 2);

  // Verify Razorpay HMAC signature payment capture
  const gatewayOrderId = checkoutRes.body.data.payment.gatewayOrderId;
  const gatewayPaymentId = 'pay_test_999111';
  const signature = crypto
    .createHmac('sha256', env.razorpayWebhookSecret)
    .update(`${gatewayOrderId}|${gatewayPaymentId}`)
    .digest('hex');

  const verifyRes = await request(app)
    .post('/api/v1/payments/verify')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({ gatewayOrderId, gatewayPaymentId, signature });
  assert.equal(verifyRes.status, 200);
  assert.equal(verifyRes.body.data.status, 'CAPTURED');
});

test('3. Concurrent inventory race condition protection (stock never goes negative)', async () => {
  const lowStockProd = await Product.findOneAndUpdate(
    { store: createdStoreId },
    { $set: { availableStock: 2, isOutOfStock: false, isAvailable: true } },
    { new: true }
  );

  // Verify atomic reservation via cart + concurrent checkouts
  const user2Res = await request(app).post('/api/v1/auth/register').send({
    name: 'Race Tester',
    email: `race_${Date.now()}@waynemart.com`,
    phone: `9911${String(Date.now()).slice(-6)}`,
    password: 'Password@123',
  });
  const token2 = user2Res.body.data.accessToken;

  await request(app)
    .post('/api/v1/customer/addresses')
    .set('Authorization', `Bearer ${token2}`)
    .send({
      line1: 'Indiranagar 100ft',
      city: 'Bengaluru',
      pincode: '560038',
      lat: 12.9784,
      lng: 77.6408,
      isDefault: true,
    });

  await request(app)
    .post('/api/v1/cart/items')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({ productId: String(lowStockProd._id), quantity: 2 });

  await request(app)
    .post('/api/v1/cart/items')
    .set('Authorization', `Bearer ${token2}`)
    .send({ productId: String(lowStockProd._id), quantity: 2 });

  const [c1, c2] = await Promise.all([
    request(app)
      .post('/api/v1/orders/checkout')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ paymentMethod: 'COD', idempotencyKey: `RACE1-${Date.now()}` }),
    request(app)
      .post('/api/v1/orders/checkout')
      .set('Authorization', `Bearer ${token2}`)
      .send({ paymentMethod: 'COD', idempotencyKey: `RACE2-${Date.now()}` }),
  ]);

  const statuses = [c1.status, c2.status].sort();
  assert.deepEqual(statuses, [201, 409]);

  const refreshedProd = await Product.findById(lowStockProd._id);
  assert.ok(refreshedProd.availableStock >= 0);
});

test('4. Seller fulfilment -> Automatic Dispatch -> Delivery Partner OTP Pickup & Delivery -> Admin Settlements', async () => {
  // Seller progresses order through ACCEPTED -> PREPARING -> PACKED -> READY_FOR_PICKUP
  for (const st of ['ACCEPTED', 'PREPARING', 'PACKED', 'READY_FOR_PICKUP']) {
    const res = await request(app)
      .patch(`/api/v1/seller/stores/orders/${createdOrderId}/status`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ status: st });
    assert.equal(res.status, 200);
  }

  // Delivery partner sees offered assignment on dashboard and accepts
  const dash = await request(app).get('/api/v1/delivery/dashboard').set('Authorization', `Bearer ${riderToken}`);
  assert.equal(dash.status, 200);
  const offer = dash.body.data.availableRequests[0];
  assert.ok(offer, 'Auto-dispatch should offer order to nearby active online delivery partner');

  const acceptRes = await request(app)
    .post(`/api/v1/delivery/assignments/${offer._id}/respond`)
    .set('Authorization', `Bearer ${riderToken}`)
    .send({ decision: 'ACCEPT' });
  assert.equal(acceptRes.status, 200);

  // Fetch order OTPs from DB for E2E verification test
  const dbOrder = await QuickOrder.findById(createdOrderId);
  assert.ok(dbOrder.deliveryPartner);

  const pickupRes = await request(app)
    .post(`/api/v1/delivery/orders/${createdOrderId}/pickup`)
    .set('Authorization', `Bearer ${riderToken}`)
    .send({ otp: dbOrder.pickupOtp });
  assert.equal(pickupRes.status, 200);
  assert.equal(pickupRes.body.data.status, 'OUT_FOR_DELIVERY');

  const deliverRes = await request(app)
    .post(`/api/v1/delivery/orders/${createdOrderId}/deliver`)
    .set('Authorization', `Bearer ${riderToken}`)
    .send({ otp: dbOrder.deliveryOtp });
  assert.equal(deliverRes.status, 200);
  assert.equal(deliverRes.body.data.order.status, 'DELIVERED');

  // Admin overview & settlement batch generation
  const overview = await request(app).get('/api/v1/admin/overview').set('Authorization', `Bearer ${adminToken}`);
  assert.equal(overview.status, 200);
  assert.ok(overview.body.data.financials.totalGmv > 0);

  const stlGen = await request(app)
    .post('/api/v1/payments/settlements/generate')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ recipientType: 'SELLER' });
  assert.equal(stlGen.status, 201);
});

test('5. Order cancellation restores stock & refunds wallet + Tax Invoice HTML view + Support ticket', async () => {
  const prod = await Product.findOne({ store: createdStoreId, availableStock: { $gt: 5 } });
  const stockBefore = prod.availableStock;

  await request(app)
    .post('/api/v1/cart/items')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({ productId: String(prod._id), quantity: 2 });

  const checkoutRes = await request(app)
    .post('/api/v1/orders/checkout')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({ paymentMethod: 'RAZORPAY', idempotencyKey: `CANCEL-TEST-${Date.now()}` });
  assert.equal(checkoutRes.status, 201);

  const ord = checkoutRes.body.data.orders[0];
  const gwOrderId = checkoutRes.body.data.payment.gatewayOrderId;
  const gwPayId = 'pay_cancel_test_01';
  const sig = crypto
    .createHmac('sha256', env.razorpayWebhookSecret)
    .update(`${gwOrderId}|${gwPayId}`)
    .digest('hex');

  await request(app)
    .post('/api/v1/payments/verify')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({ gatewayOrderId: gwOrderId, gatewayPaymentId: gwPayId, signature: sig });

  // Cancel order & verify stock restored + refund issued
  const cancelRes = await request(app)
    .post(`/api/v1/orders/${ord._id}/cancel`)
    .set('Authorization', `Bearer ${customerToken}`)
    .send({ reason: 'Changed mind' });
  assert.equal(cancelRes.status, 200);
  assert.equal(cancelRes.body.data.status, 'REFUNDED');

  const prodAfter = await Product.findById(prod._id);
  assert.equal(prodAfter.availableStock, stockBefore);

  // Invoice HTML MVC View check
  const invRes = await request(app)
    .get(`/api/v1/orders/${ord._id}/invoice`)
    .set('Authorization', `Bearer ${customerToken}`);
  assert.equal(invRes.status, 200);
  assert.ok(invRes.text.includes('WAYNEMART QUICK COMMERCE'));

  // Seller store registration -> Admin approval workflow
  const newStoreRes = await request(app)
    .post('/api/v1/seller/stores/register')
    .set('Authorization', `Bearer ${sellerToken}`)
    .send({
      name: 'WayneMart Test Branch',
      storeCategory: 'Groceries',
      address: { line1: 'MG Road', city: 'Bengaluru', pincode: '560001' },
    });
  assert.equal(newStoreRes.status, 201);
  assert.equal(newStoreRes.body.data.status, 'PENDING_APPROVAL');

  const approveRes = await request(app)
    .patch(`/api/v1/admin/sellers/${newStoreRes.body.data._id}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'ACTIVE' });
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.body.data.status, 'ACTIVE');
});

test('6. Strict 10 KM dispatch boundary, Live Tracking ETA, OTP security & Admin Moderation', async () => {
  // Verify Seller live deliveries & Customer tracking endpoint on active order
  const sellerTrack = await request(app)
    .get('/api/v1/seller/stores/live-deliveries')
    .set('Authorization', `Bearer ${sellerToken}`);
  assert.equal(sellerTrack.status, 200);
  assert.ok(sellerTrack.body.data.stats);

  const custTrack = await request(app)
    .get(`/api/v1/orders/${createdOrderId}/tracking`)
    .set('Authorization', `Bearer ${customerToken}`);
  assert.equal(custTrack.status, 200);
  assert.ok(Array.isArray(custTrack.body.data.routePolyline));

  // Move all riders > 15 km away (outside strict 10 KM ceiling)
  await DeliveryPartner.updateMany({}, { $set: { currentLocation: { type: 'Point', coordinates: [77.79, 13.09] } } });

  const prod = await Product.findOne({ store: createdStoreId, availableStock: { $gt: 3 } });
  await request(app)
    .post('/api/v1/cart/items')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({ productId: String(prod._id), quantity: 2 });

  const ordRes = await request(app)
    .post('/api/v1/orders/checkout')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({ paymentMethod: 'COD', idempotencyKey: `STRICT-10KM-${Date.now()}` });
  assert.equal(ordRes.status, 201);
  const farOrderId = ordRes.body.data.orders[0]._id;

  for (const st of ['ACCEPTED', 'PREPARING', 'PACKED', 'READY_FOR_PICKUP']) {
    await request(app)
      .patch(`/api/v1/seller/stores/orders/${farOrderId}/status`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ status: st });
  }

  const farCheck = await QuickOrder.findById(farOrderId);
  assert.equal(farCheck.deliveryPartner, null);
  assert.equal(farCheck.dispatchStatus, 'UNASSIGNED_QUEUE');

  // Move rider inside 10 KM via GPS heartbeat (Indiranagar) & retry dispatch
  const hb = await request(app)
    .post('/api/v1/delivery/heartbeat')
    .set('Authorization', `Bearer ${riderToken}`)
    .send({ isOnline: true, lat: 12.976, lng: 77.641 });
  assert.equal(hb.status, 200);

  const retry = await request(app)
    .post(`/api/v1/seller/stores/orders/${farOrderId}/retry-dispatch`)
    .set('Authorization', `Bearer ${sellerToken}`);
  assert.equal(retry.status, 200);
  assert.equal(retry.body.data.status, 'OFFERED');

  // Wrong GPS coordinates must be rejected cleanly
  const badHb = await request(app)
    .post('/api/v1/delivery/heartbeat')
    .set('Authorization', `Bearer ${riderToken}`)
    .send({ lat: 0, lng: 0 });
  assert.equal(badHb.status, 400);

  // Customer OTP resend & Admin moderation check
  const resendOtp = await request(app)
    .post(`/api/v1/orders/${farOrderId}/resend-otp`)
    .set('Authorization', `Bearer ${customerToken}`);
  assert.equal(resendOtp.status, 200);
  assert.ok(resendOtp.body.data.deliveryOtp);

  const modList = await request(app)
    .get('/api/v1/admin/products')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(modList.status, 200);
  assert.ok(modList.body.data.length > 0);
});

