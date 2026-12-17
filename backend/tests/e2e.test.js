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

test('7. Four-panel Authentication, HTTP-only Cookie Refresh Rotation, Pending Seller Gate, Admin & Super Admin Isolation', async () => {
  // 1) Public customer registration with empty optional phone works & enforces CUSTOMER role
  const custEmail = `cust_auth_${Date.now()}@waynemart.com`;
  const regCust = await request(app).post('/api/v1/auth/register').send({
    name: 'Test Customer',
    email: custEmail,
    phone: '',
    password: 'Password@123',
  });
  assert.equal(regCust.status, 201);
  assert.equal(regCust.body.data.user.role, 'CUSTOMER');
  const setCookieHeader = regCust.headers['set-cookie'] || [];
  assert.ok(setCookieHeader.some((c) => c.includes('wm_refresh_token=') && c.includes('HttpOnly')));

  // Duplicate customer registration rejected with 409
  const dupCust = await request(app).post('/api/v1/auth/register').send({
    name: 'Duplicate',
    email: custEmail,
    password: 'Password@123',
  });
  assert.equal(dupCust.status, 409);

  // Privilege escalation via public /auth/register rejected with 403
  for (const blockedRole of ['ADMIN', 'SUPER_ADMIN', 'SELLER']) {
    const esc = await request(app).post('/api/v1/auth/register').send({
      name: 'Hacker',
      email: `esc_${blockedRole}_${Date.now()}@waynemart.com`,
      password: 'Password@123',
      role: blockedRole,
    });
    assert.equal(esc.status, 403);
  }

  // Wrong password rejected with 401
  const badLogin = await request(app).post('/api/v1/auth/login').send({
    email: custEmail,
    password: 'WrongPassword!',
  });
  assert.equal(badLogin.status, 401);

  // Refresh-token rotation & reuse detection + Logout
  const firstRefresh = regCust.body.data.refreshToken;
  const rotated = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: firstRefresh });
  assert.equal(rotated.status, 200);
  const secondRefresh = rotated.body.data.refreshToken;
  assert.notEqual(secondRefresh, firstRefresh);

  // Reusing revoked token fails cleanly
  const reuse = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: firstRefresh });
  assert.equal(reuse.status, 401);

  // Cookie-based refresh after fresh login
  const freshLogin = await request(app).post('/api/v1/auth/login').send({
    identifier: custEmail,
    password: 'Password@123',
  });
  assert.equal(freshLogin.status, 200);
  const authCookies = freshLogin.headers['set-cookie'];
  const cookieRefresh = await request(app).post('/api/v1/auth/refresh').set('Cookie', authCookies).send({});
  assert.equal(cookieRefresh.status, 200);
  const refreshedCookies = cookieRefresh.headers['set-cookie'];

  const logoutRes = await request(app).post('/api/v1/auth/logout').set('Cookie', refreshedCookies).send({});
  assert.equal(logoutRes.status, 200);

  // Customer cannot log into Seller, Delivery, Admin, or Super Admin portals
  for (const restrictedPortal of ['admin', 'super-admin', 'delivery', 'seller']) {
    const portalDeny = await request(app).post('/api/v1/auth/login').send({
      email: custEmail,
      password: 'Password@123',
      portal: restrictedPortal,
    });
    assert.equal(portalDeny.status, 403);
  }

  // 2) Seller registration creates SELLER + PENDING_APPROVAL store and restricts restricted routes until approved
  const sellerEmail = `seller_pending_${Date.now()}@waynemart.com`;
  const regSeller = await request(app).post('/api/v1/auth/register-seller').send({
    name: 'Pending Seller Owner',
    email: sellerEmail,
    phone: `9871${String(Date.now()).slice(-6)}`,
    password: 'Password@123',
    storeName: 'Pending Express Store',
    storeCategory: 'Groceries',
    address: { line1: 'MG Road', city: 'Bengaluru', pincode: '560001' },
  });
  assert.equal(regSeller.status, 201);
  assert.equal(regSeller.body.data.user.role, 'SELLER');
  assert.equal(regSeller.body.data.store.status, 'PENDING_APPROVAL');
  const pendingSellerTok = regSeller.body.data.accessToken;
  const pendingStoreId = regSeller.body.data.store._id;

  // Pending seller blocked from creating products or updating store settings
  const blockedProd = await request(app)
    .post(`/api/v1/seller/products?storeId=${pendingStoreId}`)
    .set('Authorization', `Bearer ${pendingSellerTok}`)
    .send({
      name: 'Blocked Milk',
      category: 'Dairy & Bakery',
      sellingPrice: 50,
      mrp: 60,
      sku: `BLK-${Date.now()}`,
    });
  assert.equal(blockedProd.status, 403);

  const blockedSettings = await request(app)
    .patch(`/api/v1/seller/stores/settings?storeId=${pendingStoreId}`)
    .set('Authorization', `Bearer ${pendingSellerTok}`)
    .send({ isPaused: false });
  assert.equal(blockedSettings.status, 403);

  // Admin approves store -> Seller can now create product
  const approveStore = await request(app)
    .patch(`/api/v1/admin/sellers/${pendingStoreId}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'ACTIVE' });
  assert.equal(approveStore.status, 200);

  const allowedProd = await request(app)
    .post(`/api/v1/seller/products?storeId=${pendingStoreId}`)
    .set('Authorization', `Bearer ${pendingSellerTok}`)
    .send({
      name: 'Approved Farm Milk',
      category: 'Dairy & Bakery',
      sellingPrice: 55,
      mrp: 65,
      sku: `APR-${Date.now()}`,
      availableStock: 20,
    });
  assert.equal(allowedProd.status, 201);

  // 3) Admin vs Super Admin Isolation
  const opsLogin = await request(app).post('/api/v1/auth/login').send({
    email: 'opsadmin@waynemart.com',
    password: 'Password@123',
    portal: 'admin',
  });
  assert.equal(opsLogin.status, 200);
  assert.equal(opsLogin.body.data.user.role, 'ADMIN');
  const opsAdminToken = opsLogin.body.data.accessToken;

  // Normal Admin CAN access /admin/overview
  const opsOverview = await request(app).get('/api/v1/admin/overview').set('Authorization', `Bearer ${opsAdminToken}`);
  assert.equal(opsOverview.status, 200);

  // Normal Admin CANNOT login to super-admin portal or access Super Admin endpoints
  const opsSuperLogin = await request(app).post('/api/v1/auth/login').send({
    email: 'opsadmin@waynemart.com',
    password: 'Password@123',
    portal: 'super-admin',
  });
  assert.equal(opsSuperLogin.status, 403);

  const opsSuperOv = await request(app).get('/api/v1/admin/super/overview').set('Authorization', `Bearer ${opsAdminToken}`);
  assert.equal(opsSuperOv.status, 403);

  const opsCreateStaff = await request(app)
    .post('/api/v1/admin/staff')
    .set('Authorization', `Bearer ${opsAdminToken}`)
    .send({ name: 'Rogue', email: 'rogue@waynemart.com', phone: '9800009999', role: 'ADMIN' });
  assert.equal(opsCreateStaff.status, 403);

  const opsPatchCfg = await request(app)
    .patch('/api/v1/admin/config')
    .set('Authorization', `Bearer ${opsAdminToken}`)
    .send({ platformFee: 999 });
  assert.equal(opsPatchCfg.status, 403);

  // Super Admin login succeeds on super-admin portal and accesses staff & governance
  const superLogin = await request(app).post('/api/v1/auth/login').send({
    email: 'admin@waynemart.com',
    password: 'Password@123',
    portal: 'super-admin',
  });
  assert.equal(superLogin.status, 200);
  assert.equal(superLogin.body.data.user.role, 'SUPER_ADMIN');
  const superToken = superLogin.body.data.accessToken;

  const superOv = await request(app).get('/api/v1/admin/super/overview').set('Authorization', `Bearer ${superToken}`);
  assert.equal(superOv.status, 200);

  const createStaff = await request(app)
    .post('/api/v1/admin/staff')
    .set('Authorization', `Bearer ${superToken}`)
    .send({
      name: 'Verified Ops Lead',
      email: `ops_${Date.now()}@waynemart.com`,
      phone: `9888${String(Date.now()).slice(-6)}`,
      role: 'OPS_ADMIN',
    });
  assert.equal(createStaff.status, 201);
});

test('8. Admin Product Approval & Publishing Workflow (pending -> review -> approve/reject -> re-approval -> customer visibility)', async () => {
  const uniqueTag = Date.now();

  // 1 & 2) Seller submits a new product (even attempting self-approval fields in payload) -> saved PENDING & UNPUBLISHED
  const submitRes = await request(app)
    .post('/api/v1/seller/products')
    .set('Authorization', `Bearer ${sellerToken}`)
    .send({
      name: `Artisan Sourdough Loaf ${uniqueTag}`,
      brand: 'Makiavelix Bakery',
      description: 'Naturally leavened 24-hour fermented crusty loaf',
      category: 'Dairy & Bakery',
      condition: 'Brand New',
      productType: 'New',
      sellingPrice: 180,
      mrp: 220,
      sku: `APR-BAK-${uniqueTag}`,
      availableStock: 18,
      unitLabel: '450 g',
      approvalStatus: 'APPROVED',
      publicationStatus: 'PUBLISHED',
      isPublished: true,
    });
  assert.equal(submitRes.status, 201);
  assert.ok(submitRes.body.message.includes('Waiting for Admin approval'));
  const prod = submitRes.body.data;
  assert.equal(prod.approvalStatus, 'PENDING');
  assert.equal(prod.publicationStatus, 'UNPUBLISHED');
  assert.equal(prod.isPublished, false);
  assert.equal(prod.isAvailable, false);

  // 3 & 12) Customer cannot see pending product in listing, search, wishlist, cart, or direct ID lookup
  const listBefore = await request(app).get(`/api/v1/quick-commerce/products?search=${uniqueTag}`);
  assert.equal(listBefore.status, 200);
  assert.equal(listBefore.body.data.length, 0);

  const directBefore = await request(app).get(`/api/v1/quick-commerce/products/${prod._id}`);
  assert.equal(directBefore.status, 404);

  const wishBefore = await request(app)
    .post(`/api/v1/customer/wishlist/${prod._id}`)
    .set('Authorization', `Bearer ${customerToken}`);
  assert.equal(wishBefore.status, 404);

  const cartBefore = await request(app)
    .post('/api/v1/cart/items')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({ productId: prod._id, quantity: 1 });
  assert.equal(cartBefore.status, 404);

  // 13) Seller credentials cannot approve own product via Admin route or Seller PATCH tampering
  const selfAdminApprove = await request(app)
    .patch(`/api/v1/admin/products/${prod._id}/approve`)
    .set('Authorization', `Bearer ${sellerToken}`);
  assert.equal(selfAdminApprove.status, 403);

  const selfPatchApprove = await request(app)
    .patch(`/api/v1/seller/products/${prod._id}`)
    .set('Authorization', `Bearer ${sellerToken}`)
    .send({ approvalStatus: 'APPROVED', isPublished: true, publicationStatus: 'PUBLISHED' });
  assert.equal(selfPatchApprove.status, 403);

  // 4) Admin sees pending product, complete details, and dashboard counts
  const adminPending = await request(app)
    .get(`/api/v1/admin/products?approvalStatus=PENDING&search=${uniqueTag}`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(adminPending.status, 200);
  assert.equal(adminPending.body.data.length, 1);
  assert.ok(adminPending.body.meta.counts.pending >= 1);

  const adminDetails = await request(app)
    .get(`/api/v1/admin/products/${prod._id}`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(adminDetails.status, 200);
  assert.ok(adminDetails.body.data.store?.owner?.email);

  // 5 & 6) Admin approves product -> APPROVED, PUBLISHED, isPublished: true; duplicate approve prevented (409)
  const approveRes = await request(app)
    .patch(`/api/v1/admin/products/${prod._id}/approve`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.body.data.approvalStatus, 'APPROVED');
  assert.equal(approveRes.body.data.publicationStatus, 'PUBLISHED');
  assert.equal(approveRes.body.data.isPublished, true);
  assert.ok(approveRes.body.data.approvedBy);
  assert.ok(approveRes.body.data.approvedAt);

  const dupApprove = await request(app)
    .patch(`/api/v1/admin/products/${prod._id}/approve`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(dupApprove.status, 409);

  // 7) Customer can now see the product in search, direct details, and cart
  const listAfter = await request(app).get(`/api/v1/quick-commerce/products?search=${uniqueTag}`);
  assert.equal(listAfter.status, 200);
  assert.equal(listAfter.body.data.length, 1);

  const directAfter = await request(app).get(`/api/v1/quick-commerce/products/${prod._id}`);
  assert.equal(directAfter.status, 200);
  assert.equal(directAfter.body.data.product._id, prod._id);

  // Minor stock/price edit keeps approved & published status
  const minorEdit = await request(app)
    .patch(`/api/v1/seller/products/${prod._id}`)
    .set('Authorization', `Bearer ${sellerToken}`)
    .send({ availableStock: 25, sellingPrice: 175 });
  assert.equal(minorEdit.status, 200);
  assert.equal(minorEdit.body.data.approvalStatus, 'APPROVED');
  assert.equal(minorEdit.body.data.isPublished, true);

  // Compliance-sensitive edit (title/description) returns product to PENDING & UNPUBLISHED
  const complianceEdit = await request(app)
    .patch(`/api/v1/seller/products/${prod._id}`)
    .set('Authorization', `Bearer ${sellerToken}`)
    .send({ name: `Edited Miracle Cure Bread ${uniqueTag}` });
  assert.equal(complianceEdit.status, 200);
  assert.equal(complianceEdit.body.data.approvalStatus, 'PENDING');
  assert.equal(complianceEdit.body.data.publicationStatus, 'UNPUBLISHED');
  assert.equal(complianceEdit.body.data.isPublished, false);

  const blockedAfterEdit = await request(app).get(`/api/v1/quick-commerce/products/${prod._id}`);
  assert.equal(blockedAfterEdit.status, 404);

  // 8 & 9) Seller submits another product; Admin rejects with mandatory reason
  const submitTwo = await request(app)
    .post('/api/v1/seller/products')
    .set('Authorization', `Bearer ${sellerToken}`)
    .send({
      name: `Unverified Herb Tonic ${uniqueTag}`,
      category: 'Personal Care',
      sellingPrice: 350,
      mrp: 400,
      sku: `REJ-PC-${uniqueTag}`,
      availableStock: 10,
    });
  assert.equal(submitTwo.status, 201);
  const rejProdId = submitTwo.body.data._id;

  const missingReason = await request(app)
    .patch(`/api/v1/admin/products/${rejProdId}/reject`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ reason: '' });
  assert.equal(missingReason.status, 400);

  const rejRes = await request(app)
    .patch(`/api/v1/admin/products/${rejProdId}/reject`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ reason: 'Missing ingredients label photo' });
  assert.equal(rejRes.status, 200);
  assert.equal(rejRes.body.data.approvalStatus, 'REJECTED');
  assert.equal(rejRes.body.data.publicationStatus, 'UNPUBLISHED');
  assert.equal(rejRes.body.data.isPublished, false);
  assert.equal(rejRes.body.data.moderationReason, 'Missing ingredients label photo');

  // 10 & 11) Rejected product invisible to customers, and Seller sees rejection reason in dashboard & notifications
  const rejDirect = await request(app).get(`/api/v1/quick-commerce/products/${rejProdId}`);
  assert.equal(rejDirect.status, 404);

  const sellerList = await request(app)
    .get('/api/v1/seller/products?status=REJECTED')
    .set('Authorization', `Bearer ${sellerToken}`);
  assert.equal(sellerList.status, 200);
  const foundRej = sellerList.body.data.find((x) => x._id === rejProdId);
  assert.ok(foundRej);
  assert.equal(foundRej.moderationReason, 'Missing ingredients label photo');

  const sellerNotifs = await request(app)
    .get('/api/v1/notifications')
    .set('Authorization', `Bearer ${sellerToken}`);
  assert.equal(sellerNotifs.status, 200);
  assert.ok(
    sellerNotifs.body.data.notifications.some((n) => n.body && n.body.includes('Missing ingredients label photo'))
  );

  // Admin approval history returns audit trail
  const histRes = await request(app)
    .get('/api/v1/admin/products/history')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(histRes.status, 200);
  assert.ok(histRes.body.data.auditEntries.length >= 2);
});

