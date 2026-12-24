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
const Store = require('../src/models/Store');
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

function attachSellerDocumentsForm(req, payload) {
  for (const [key, value] of Object.entries(payload)) {
    req = req.field(key, typeof value === 'object' ? JSON.stringify(value) : String(value));
  }
  const fixture = Buffer.from('%PDF-1.4\nWayneMart test document\n%%EOF');
  return req
    .attach('identityDocument', fixture, { filename: 'identity-test.pdf', contentType: 'application/pdf' })
    .attach('businessDocument', fixture, { filename: 'business-test.pdf', contentType: 'application/pdf' });
}

function registerSellerForm(payload) {
  return attachSellerDocumentsForm(request(app).post('/api/v1/auth/register-seller'), payload);
}

function resolveSafeTestMongoUri() {
  const rawCandidate = process.env.TEST_MONGODB_URI || String(env.mongodbUri || '');
  if (!rawCandidate || process.env.ALLOW_LIVE_TEST_RESET === 'true') return rawCandidate;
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
  process.env.NODE_ENV = 'test';
  const dbUri = resolveSafeTestMongoUri();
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
  const pStore1 = await Product.findOne({
  availableStock: { $gt: 4 },
  sellingPrice: { $gte: 75 },
})
  .sort({ sellingPrice: -1, _id: 1 })
  .lean();

assert.ok(pStore1, 'Test 2 requires a product priced at ₹75 or more');

const pStore2 = await Product.findOne({
  store: { $ne: pStore1.store },
  availableStock: { $gt: 4 },
  sellingPrice: { $gte: 75 },
})
  .sort({ sellingPrice: -1, _id: 1 })
  .lean();

assert.ok(pStore2, 'Test 2 requires a second-store product priced at ₹75 or more');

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
console.log('\n========== TEST 2 CART DEBUG ==========');

console.log('Selected Product 1:', {
  id: String(pStore1._id),
  name: pStore1.name,
  sellingPrice: pStore1.sellingPrice,
  storeId: String(pStore1.store),
});

console.log('Selected Product 2:', {
  id: String(pStore2._id),
  name: pStore2.name,
  sellingPrice: pStore2.sellingPrice,
  storeId: String(pStore2.store),
});

console.log(
  'Cart Store Buckets:',
  JSON.stringify(
    cartRes.body.data.storeBuckets.map((bucket) => ({
      storeName: bucket.store.name,
      minOrderValue: bucket.store.minOrderValue,
      itemSubtotal: bucket.priceSnapshot.itemSubtotal,
      items: bucket.items.map((item) => ({
        name: item.product.name,
        quantity: item.quantity,
        unitPrice: item.priced.unitPrice,
        lineTotal: item.priced.lineTotal,
      })),
    })),
    null,
    2
  )
);

console.log('=======================================\n');

  // An explicitly selected city without its own GPS must not reuse the
  // default address coordinates or fail the whole cart request.
  const unpinnedSelectedCityCart = await request(app)
    .get('/api/v1/cart?city=Indore')
    .set('Authorization', `Bearer ${customerToken}`);
  assert.equal(unpinnedSelectedCityCart.status, 200);
  assert.equal(unpinnedSelectedCityCart.body.data.priceEstimateOnly, true);
  assert.equal(unpinnedSelectedCityCart.body.data.canCheckout, false);
  assert.ok(unpinnedSelectedCityCart.body.data.storeBuckets.every((bucket) => bucket.sellerAcceptingOrders));
  assert.ok(unpinnedSelectedCityCart.body.data.checkoutBlockers.some((blocker) => blocker.type === 'CUSTOMER_GPS_REQUIRED'));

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

  // Manual delivery to another person works without browser GPS when the
  // address pincode belongs to the selected store's active service zone.
  const manualStore = await Store.findById(pStore1.store).populate('cityZone').lean();
  assert.ok(manualStore.cityZone?.pincodes?.length);
  const manualAddressRes = await request(app)
    .post('/api/v1/customer/addresses')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({
      label: 'OTHER',
      recipientName: 'Delivery Recipient',
      phone: '9800000002',
      houseNumber: '8',
      street: 'Manual Delivery Road',
      area: 'Service Zone',
      city: manualStore.address.city,
      state: manualStore.address.state,
      pincode: manualStore.cityZone.pincodes[0],
      isDefault: false,
    });
  assert.equal(manualAddressRes.status, 201);
  const manualAddress = manualAddressRes.body.data.at(-1);
  const refreshedManualProduct = await Product.findById(pStore1._id).lean();
  const manualQuantity = Math.ceil(Math.max(99, manualStore.minOrderValue || 0) / refreshedManualProduct.sellingPrice);
  assert.ok(refreshedManualProduct.availableStock >= manualQuantity);
  await request(app)
    .post('/api/v1/cart/items')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({ productId: String(pStore1._id), quantity: manualQuantity })
    .expect(200);
  const manualCart = await request(app)
    .get(`/api/v1/cart?city=${encodeURIComponent(manualAddress.city)}&state=${encodeURIComponent(manualAddress.state)}&pincode=${manualAddress.pincode}`)
    .set('Authorization', `Bearer ${customerToken}`)
    .expect(200);
  assert.equal(manualCart.body.data.manualPincodeDelivery, true);
  assert.equal(manualCart.body.data.canCheckout, true);
  const manualCheckout = await request(app)
    .post('/api/v1/orders/checkout')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({ addressId: manualAddress._id, paymentMethod: 'COD', idempotencyKey: `MANUAL-${Date.now()}` });
  assert.equal(manualCheckout.status, 201);
  assert.equal(manualCheckout.body.data.orders[0].deliveryAddress.pincode, manualAddress.pincode);
  assert.equal(manualCheckout.body.data.orders[0].deliveryAddress.location, undefined);
});
test('3. Concurrent inventory race condition protection (stock never goes negative)', async () => {
const lowStockProd = await Product.findOneAndUpdate(
  {
    store: createdStoreId,
    sellingPrice: { $gte: 50 },
    availableStock: { $gt: 1 },
  },
  { $set: { availableStock: 2, isOutOfStock: false, isAvailable: true } },
  { new: true, sort: { sellingPrice: -1 } }
);

assert.ok(
  lowStockProd,
  'Test 3 requires a product priced at ₹50 or more with sufficient stock'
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

  // Clean up shared customer cart from intentional race condition so subsequent tests stay isolated
  await request(app).delete('/api/v1/cart').set('Authorization', `Bearer ${customerToken}`);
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

  const assignedOrder = await QuickOrder.findById(createdOrderId).populate('store', 'location');
  await DeliveryPartner.findByIdAndUpdate(assignedOrder.deliveryPartner, {
    $set: {
      currentLocation: assignedOrder.store.location,
      locationUpdatedAt: new Date(),
      gpsPermissionGranted: true,
    },
  });

  const arrivedRes = await request(app)
    .post(`/api/v1/delivery/orders/${createdOrderId}/arrived`)
    .set('Authorization', `Bearer ${riderToken}`);
  assert.equal(arrivedRes.status, 200);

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
const prod = await Product.findOne({
  store: createdStoreId,
  availableStock: { $gt: 5 }
});

assert.ok(prod, 'Test 5 requires a product with more than 5 available units');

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
  const newStoreRes = await attachSellerDocumentsForm(
    request(app)
      .post('/api/v1/seller/stores/register')
      .set('Authorization', `Bearer ${sellerToken}`),
    {
      name: 'WayneMart Test Branch',
      storeCategory: 'Groceries',
      address: {
        line1: 'MG Road',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560001',
      },
      lat: 12.9718,
      lng: 77.6412,
      documents: {
        gstNumber: '29AABCS1234F1Z2',
        documentUrls: [{ name: 'Identity Document', url: '/admin/sellers/000000000000000000000000/documents/injected.pdf', verified: true }],
        verified: true,
      },
      bankDetails: {
        accountHolder: 'Secret Account Holder',
        accountNumber: '987654321012',
        ifscCode: 'HDFC0001234',
        upiId: 'branch@upi',
      },
    }
  );

if (newStoreRes.status !== 201) {
  console.log(
    'STORE REGISTER ERROR:',
    newStoreRes.status,
    JSON.stringify(newStoreRes.body, null, 2)
  );
}

assert.equal(newStoreRes.status, 201);
assert.equal(newStoreRes.body.data.status, 'PENDING_APPROVAL');
assert.deepEqual(newStoreRes.body.data.bankDetails, { accountNumberMasked: 'XXXX1012' });
// Seller private document access security tests
const registeredStoreId = String(newStoreRes.body.data._id);
const uploadedDocuments = newStoreRes.body.data.documents?.documentUrls || [];

assert.ok(uploadedDocuments.length >= 2, 'Seller documents must be uploaded');

const identityDoc = uploadedDocuments.find((doc) =>
  /identity/i.test(doc.name || '')
);

assert.ok(identityDoc?.url, 'Identity document URL must exist');
assert.equal(identityDoc.verified, false);
assert.ok(!identityDoc.url.includes('injected.pdf'), 'Client must not inject documentUrls');

const documentPath = `/api/v1${identityDoc.url}`;
const identityFilename = identityDoc.url.split('/').pop();

// Private upload directory must NOT be exposed publicly
const publicLeakRes = await request(app).get(`/private_uploads/seller-documents/${identityFilename}`);
assert.equal(publicLeakRes.status, 404);

// Customer must not access private seller documents
const customerDocumentAccess = await request(app)
  .get(documentPath)
  .set('Authorization', `Bearer ${customerToken}`);

assert.equal(customerDocumentAccess.status, 403);

// Seller must not access private admin document endpoint
const sellerDocumentAccess = await request(app)
  .get(documentPath)
  .set('Authorization', `Bearer ${sellerToken}`);

assert.equal(sellerDocumentAccess.status, 403);

// Invalid filename / encoded traversal must be rejected
const invalidFilename = await request(app)
  .get(`/api/v1/admin/sellers/${registeredStoreId}/documents/../secret.pdf`)
  .set('Authorization', `Bearer ${adminToken}`);

assert.ok(
  [400, 404].includes(invalidFilename.status),
  `Unexpected invalid filename response: ${invalidFilename.status}`
);

const encodedTraversal = await request(app)
  .get(`/api/v1/admin/sellers/${registeredStoreId}/documents/%2e%2e%2fsecret.pdf`)
  .set('Authorization', `Bearer ${adminToken}`);
assert.equal(encodedTraversal.status, 400);

const badStoreIdDoc = await request(app)
  .get(`/api/v1/admin/sellers/not-a-valid-id/documents/${identityFilename}`)
  .set('Authorization', `Bearer ${adminToken}`);
assert.equal(badStoreIdDoc.status, 400);

// Wrong store ID (non-existent or a different valid store) must not expose the document
const wrongStoreAccess = await request(app)
  .get(`/api/v1/admin/sellers/000000000000000000000000/documents/${identityFilename}`)
  .set('Authorization', `Bearer ${adminToken}`);

assert.equal(wrongStoreAccess.status, 404);

const otherStoreAccess = await request(app)
  .get(`/api/v1/admin/sellers/${createdStoreId}/documents/${identityFilename}`)
  .set('Authorization', `Bearer ${adminToken}`);
assert.equal(otherStoreAccess.status, 404);

// Authorized admin must access the uploaded PDF with private no-store cache headers
const adminDocumentAccess = await request(app)
  .get(documentPath)
  .set('Authorization', `Bearer ${adminToken}`);

assert.equal(adminDocumentAccess.status, 200);
assert.equal(adminDocumentAccess.headers['cache-control'], 'private, no-store');
assert.match(adminDocumentAccess.headers['content-type'], /application\/pdf/);
assert.ok(adminDocumentAccess.body.length > 0);
// Find active Bengaluru service zone
const zonesRes = await request(app)
  .get('/api/v1/admin/zones')
  .set('Authorization', `Bearer ${adminToken}`);

assert.equal(zonesRes.status, 200, JSON.stringify(zonesRes.body));

const activeZone = zonesRes.body.data.find((zone) =>
  zone.isActive === true &&
  zone.zoneCode === 'BLR-IND' &&
  zone.city === 'Bengaluru' &&
  zone.state === 'Karnataka'
);

assert.ok(activeZone, 'Active BLR-IND service zone should exist');

// Assign service zone
const assignZoneRes = await request(app)
  .patch(`/api/v1/admin/sellers/${newStoreRes.body.data._id}/service-zone`)
  .set('Authorization', `Bearer ${adminToken}`)
  .send({ zoneId: activeZone._id });

assert.equal(assignZoneRes.status, 200, JSON.stringify(assignZoneRes.body));

// Approve store
const approveRes = await request(app)
  .patch(`/api/v1/admin/sellers/${newStoreRes.body.data._id}/status`)
  .set('Authorization', `Bearer ${adminToken}`)
  .send({ status: 'ACTIVE' });

if (approveRes.status !== 200) {
  console.log(
    'STORE APPROVAL ERROR:',
    approveRes.status,
    JSON.stringify(approveRes.body, null, 2)
  );
}


assert.equal(approveRes.status, 200);
assert.equal(approveRes.body.data.status, 'ACTIVE');
});

test('6. Strict 10 KM dispatch boundary, Live Tracking ETA, OTP security & Admin Moderation', async () => {
  // Verify seller live deliveries
  const sellerTrack = await request(app)
    .get('/api/v1/seller/stores/live-deliveries')
    .set('Authorization', `Bearer ${sellerToken}`);

  assert.equal(sellerTrack.status, 200);
  assert.ok(sellerTrack.body.data.stats);

    // Verify customer live tracking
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
 .send({
  isOnline: true,
  lat: 12.976,
  lng: 77.641,
  accuracy: 12,
  gpsPermissionGranted: true,
  capturedAt: new Date().toISOString(),
});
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
  const regSeller = await registerSellerForm({
    name: 'Pending Seller Owner',
    email: sellerEmail,
    phone: `9871${String(Date.now()).slice(-6)}`,
    password: 'Password@123',
    storeName: 'Pending Express Store',
    storeCategory: 'Groceries',
    address: { line1: 'MG Road', city: 'Bengaluru', state: 'Karnataka', pincode: '560038' },
    lat: 12.9784,
    lng: 77.6408,
  });
  assert.equal(regSeller.status, 201);
  assert.equal(regSeller.body.data.user.role, 'SELLER');
  assert.equal(regSeller.body.data.store.status, 'PENDING_APPROVAL');
  assert.equal(regSeller.body.data.store.bankDetails?.accountNumberEncrypted, undefined);
  assert.equal(regSeller.body.data.store.bankDetails?.ifscCode, undefined);
  const pendingSellerTok = regSeller.body.data.accessToken;
  const pendingStoreId = regSeller.body.data.store._id;
  const pendingIdentityDocUrl = (regSeller.body.data.store.documents?.documentUrls || []).find((d) => /identity/i.test(d.name || ''))?.url;
  assert.ok(pendingIdentityDocUrl);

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
  // Find active Bengaluru service zone
const pendingZonesRes = await request(app)
  .get('/api/v1/admin/zones')
  .set('Authorization', `Bearer ${adminToken}`);

assert.equal(pendingZonesRes.status, 200);

const pendingActiveZone = pendingZonesRes.body.data.find((zone) =>
  zone.isActive === true &&
  zone.zoneCode === 'BLR-IND' &&
  zone.city === 'Bengaluru' &&
  zone.state === 'Karnataka'
);

assert.ok(pendingActiveZone, 'Active BLR-IND zone required');

const pendingAssignRes = await request(app)
  .patch(`/api/v1/admin/sellers/${pendingStoreId}/service-zone`)
  .set('Authorization', `Bearer ${adminToken}`)
  .send({ zoneId: pendingActiveZone._id });

assert.equal(pendingAssignRes.status, 200, JSON.stringify(pendingAssignRes.body));

// Admin approves store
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

  const opsEmail = `ops_${Date.now()}@waynemart.com`;
  const createStaff = await request(app)
    .post('/api/v1/admin/staff')
    .set('Authorization', `Bearer ${superToken}`)
    .send({
      name: 'Verified Ops Lead',
      email: opsEmail,
      phone: `9888${String(Date.now()).slice(-6)}`,
      password: 'Password@123',
      role: 'OPS_ADMIN',
    });
  assert.equal(createStaff.status, 201);

  // OPS_ADMIN (admin role without APPROVE_SELLERS / APPROVE_DELIVERY) cannot access private seller/delivery docs
  const opsLeadLogin = await request(app).post('/api/v1/auth/login').send({
    email: opsEmail,
    password: 'Password@123',
    portal: 'admin',
  });
  assert.equal(opsLeadLogin.status, 200);
  const opsLeadToken = opsLeadLogin.body.data.accessToken;

  const opsSellerDocDeny = await request(app)
    .get(`/api/v1${pendingIdentityDocUrl}`)
    .set('Authorization', `Bearer ${opsLeadToken}`);
  assert.equal(opsSellerDocDeny.status, 403);

  const opsSellerApproveDeny = await request(app)
    .patch(`/api/v1/admin/sellers/${pendingStoreId}/status`)
    .set('Authorization', `Bearer ${opsLeadToken}`)
    .send({ status: 'ACTIVE' });
  assert.equal(opsSellerApproveDeny.status, 403);

  const opsDeliveryDocDeny = await request(app)
    .get('/api/v1/admin/delivery-partners/000000000000000000000000/documents/governmentId')
    .set('Authorization', `Bearer ${opsLeadToken}`);
  assert.equal(opsDeliveryDocDeny.status, 403);

  const opsSellerList = await request(app)
    .get('/api/v1/admin/sellers')
    .set('Authorization', `Bearer ${opsLeadToken}`);
  assert.equal(opsSellerList.status, 200);
  assert.equal(opsSellerList.body.data.every((s) => s.documents === undefined), true);

  // Malformed multipart JSON returns safe 400 without server crash
  const malformedSellerRes = await request(app)
    .post('/api/v1/auth/register-seller')
    .field('name', 'Broken Form')
    .field('email', `broken_${Date.now()}@waynemart.com`)
    .field('phone', '9871112233')
    .field('password', 'Password@123')
    .field('storeName', 'Broken Store')
    .field('address', '{invalid-json')
    .field('lat', '12.97')
    .field('lng', '77.64')
    .attach('identityDocument', Buffer.from('%PDF-1.4\n%%EOF'), { filename: 'identity-bad.pdf', contentType: 'application/pdf' })
    .attach('businessDocument', Buffer.from('%PDF-1.4\n%%EOF'), { filename: 'business-bad.pdf', contentType: 'application/pdf' });
  assert.equal(malformedSellerRes.status, 400);
  assert.equal(malformedSellerRes.body.code, 'INVALID_SELLER_FORM');

  // Delivery partner KYC document authorization & private Cache-Control verification
  const docRiderRes = await request(app)
    .post('/api/v1/auth/register-delivery')
    .send({
      name: 'Doc Security Rider',
      email: `doc_rider_${Date.now()}@waynemart.com`,
      phone: `9891${String(Date.now()).slice(-6)}`,
      password: 'Password@123',
      vehicleType: 'BIKE',
      vehicleNumber: `KA01DS${String(Date.now()).slice(-4)}`,
      bankDetails: {
        accountHolder: 'Rider Secret',
        accountNumber: '112233445566',
        ifscCode: 'SBIN0000123',
        upiId: 'riderdoc@upi',
      },
    });
  assert.equal(docRiderRes.status, 201);
  assert.deepEqual(docRiderRes.body.data.partner.bankDetails, { accountNumberMasked: 'XXXX5566' });
  const docRiderToken = docRiderRes.body.data.accessToken;
  const docPartnerId = docRiderRes.body.data.partner._id;

  const uploadKycRes = await request(app)
    .post('/api/v1/delivery/documents')
    .set('Authorization', `Bearer ${docRiderToken}`)
    .attach('governmentId', Buffer.from('%PDF-1.4\nGovt ID\n%%EOF'), { filename: 'govt-id.pdf', contentType: 'application/pdf' });
  assert.equal(uploadKycRes.status, 200);

  const riderSelfDoc = await request(app)
    .get('/api/v1/delivery/documents/governmentId')
    .set('Authorization', `Bearer ${docRiderToken}`);
  assert.equal(riderSelfDoc.status, 200);
  assert.equal(riderSelfDoc.headers['cache-control'], 'private, no-store');

  const adminRiderDoc = await request(app)
    .get(`/api/v1/admin/delivery-partners/${docPartnerId}/documents/governmentId`)
    .set('Authorization', `Bearer ${superToken}`);
  assert.equal(adminRiderDoc.status, 200);
  assert.equal(adminRiderDoc.headers['cache-control'], 'private, no-store');

  const opsRiderDocDeny = await request(app)
    .get(`/api/v1/admin/delivery-partners/${docPartnerId}/documents/governmentId`)
    .set('Authorization', `Bearer ${opsLeadToken}`);
  assert.equal(opsRiderDocDeny.status, 403);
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

test('9. Dynamic Customer & Seller Address System (no hardcoded Bengaluru, CRUD, geospatial, serviceability & re-verification)', async () => {
  const uniqueTag = Date.now();

  // Quick Commerce is city-launched explicitly; this test configures Jaipur
  // rather than relying on any implicit all-India activation.
  await request(app)
    .post('/api/v1/admin/cities')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ city: 'Jaipur', state: 'Rajasthan', isQuickCommerceActive: true, maxDeliveryRadiusKm: 10, minOrderValue: 99 })
    .expect(201);
const jaipurZoneRes = await request(app)
  .post('/api/v1/admin/zones')
  .set('Authorization', `Bearer ${adminToken}`)
  .send({
    city: 'Jaipur',
    state: 'Rajasthan',
    zoneName: 'Jaipur Test Coverage',
    zoneCode: `JPR-${String(uniqueTag).slice(-6)}`,
    center: { type: 'Point', coordinates: [75.79, 26.915] },
    radiusKm: 10,
    pincodes: ['302001'],
    isActive: true,
  });

assert.equal(jaipurZoneRes.status, 201, JSON.stringify(jaipurZoneRes.body));
  // 1) New customer registers -> addresses MUST be empty (no automatic default address)
  const regCust = await request(app).post('/api/v1/auth/register').send({
    name: 'Jaipur Shopper',
    email: `jaipur_cust_${uniqueTag}@waynemart.com`,
    phone: `9829${String(uniqueTag).slice(-6)}`,
    password: 'Password@123',
  });
  assert.equal(regCust.status, 201);
  const custTok = regCust.body.data.accessToken;
  assert.equal((regCust.body.data.user.addresses || []).length, 0);

  // 2) Seller registers store in Jaipur with actual dynamic address & GPS pin [lng, lat]
  const regSeller = await registerSellerForm({
    name: 'Jaipur Owner',
    email: `jaipur_seller_${uniqueTag}@waynemart.com`,
    phone: `9828${String(uniqueTag).slice(-6)}`,
    password: 'Password@123',
    storeName: `Pink City Fresh ${uniqueTag}`,
    storeCategory: 'Groceries',
    address: {
      shopNumber: '42',
      street: 'MI Road',
      area: 'C-Scheme',
      landmark: 'Panch Batti',
      city: 'Jaipur',
      state: 'Rajasthan',
      pincode: '302001',
    },
    lat: 26.9124,
    lng: 75.7873,
  });
  assert.equal(regSeller.status, 201);
  const jaipurSellerTok = regSeller.body.data.accessToken;
  const jaipurStore = regSeller.body.data.store;
  assert.equal(jaipurStore.status, 'PENDING_APPROVAL');
  assert.equal(jaipurStore.address.city, 'Jaipur');
  assert.equal(jaipurStore.address.state, 'Rajasthan');
  assert.equal(jaipurStore.address.pincode, '302001');
  assert.deepEqual(jaipurStore.location.coordinates, [75.7873, 26.9124]);

  // Approve Jaipur store & add an approved product
// Assign Jaipur service zone to the store
const jaipurAssignRes = await request(app)
  .patch(`/api/v1/admin/sellers/${jaipurStore._id}/service-zone`)
  .set('Authorization', `Bearer ${adminToken}`)
  .send({ zoneId: jaipurZoneRes.body.data._id });

assert.equal(jaipurAssignRes.status, 200, JSON.stringify(jaipurAssignRes.body));

// Approve Jaipur store
const approveJaipurStore = await request(app)
  .patch(`/api/v1/admin/sellers/${jaipurStore._id}/status`)
  .set('Authorization', `Bearer ${adminToken}`)
  .send({ status: 'ACTIVE' });

assert.equal(approveJaipurStore.status, 200);
  assert.equal(approveJaipurStore.body.data.addressVerified, true);

  const prodSubmit = await request(app)
    .post(`/api/v1/seller/products?storeId=${jaipurStore._id}`)
    .set('Authorization', `Bearer ${jaipurSellerTok}`)
    .send({
      name: `Jaipur Millet Flour ${uniqueTag}`,
      category: 'Groceries',
      sellingPrice: 140,
      mrp: 160,
      sku: `JPR-${uniqueTag}`,
      availableStock: 25,
    });
  assert.equal(prodSubmit.status, 201);
  const jprProductId = prodSubmit.body.data._id;

  const approveJprProd = await request(app)
    .patch(`/api/v1/admin/products/${jprProductId}/approve`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(approveJprProd.status, 200);

  // 3) Nearby store search uses actual saved Jaipur coordinates
  const jprNearby = await request(app).get('/api/v1/quick-commerce/stores/nearby?lat=26.9150&lng=75.7900&radiusKm=10');
  assert.equal(jprNearby.status, 200);
  assert.ok(jprNearby.body.data.some((s) => s._id === jaipurStore._id));

  // Quick Commerce store discovery requires a confirmed GPS pin.
  const browseNoGps = await request(app).get('/api/v1/quick-commerce/stores/nearby');
  assert.equal(browseNoGps.status, 400);
  assert.equal(browseNoGps.body.code, 'CUSTOMER_GPS_REQUIRED');

  // 4) Customer without an address adds product -> checkout MUST fail with "Please add your delivery address"
  const cartAdd = await request(app)
    .post('/api/v1/cart/items')
    .set('Authorization', `Bearer ${custTok}`)
    .send({ productId: jprProductId, quantity: 1 });
  assert.equal(cartAdd.status, 200);

  const noAddrCheckout = await request(app)
    .post('/api/v1/orders/checkout')
    .set('Authorization', `Bearer ${custTok}`)
    .send({ paymentMethod: 'COD', idempotencyKey: `NO-ADDR-${uniqueTag}` });
  assert.equal(noAddrCheckout.status, 400);
  assert.ok(noAddrCheckout.body.message.includes('Please add your delivery address'));

  // Validation rejects invalid PIN and invalid GPS coordinates
  const badPinRes = await request(app)
    .post('/api/v1/customer/addresses')
    .set('Authorization', `Bearer ${custTok}`)
    .send({
      recipientName: 'Jaipur Shopper',
      phone: '9829001122',
      houseNumber: '10',
      street: 'Tonk Road',
      area: 'Bapu Nagar',
      city: 'Jaipur',
      state: 'Rajasthan',
      pincode: '123',
    });
  assert.equal(badPinRes.status, 400);

  const badGpsRes = await request(app)
    .post('/api/v1/customer/addresses')
    .set('Authorization', `Bearer ${custTok}`)
    .send({
      recipientName: 'Jaipur Shopper',
      phone: '9829001122',
      houseNumber: '10',
      street: 'Tonk Road',
      area: 'Bapu Nagar',
      city: 'Jaipur',
      state: 'Rajasthan',
      pincode: '302015',
      lat: 199,
      lng: 75.79,
    });
  assert.equal(badGpsRes.status, 400);

  // 5) Customer saves multiple dynamic addresses (with GPS, manual without GPS, and another city) - NO automatic default
  const addJpr = await request(app)
    .post('/api/v1/customer/addresses')
    .set('Authorization', `Bearer ${custTok}`)
    .send({
      label: 'HOME',
      recipientName: 'Jaipur Shopper',
      phone: '9829001122',
      houseNumber: '14',
      street: 'Prithviraj Road',
      area: 'C-Scheme',
      landmark: 'Statue Circle',
      city: 'Jaipur',
      state: 'Rajasthan',
      pincode: '302001',
      lat: 26.915,
      lng: 75.792,
    });
  assert.equal(addJpr.status, 201);
  assert.equal(addJpr.body.data[0].isDefault, false);
  const jprAddrId = addJpr.body.data[0]._id;

  const addManualPune = await request(app)
    .post('/api/v1/customer/addresses')
    .set('Authorization', `Bearer ${custTok}`)
    .send({
      label: 'WORK',
      recipientName: 'Jaipur Shopper',
      phone: '9829001122',
      houseNumber: '88',
      street: 'FC Road',
      area: 'Shivajinagar',
      city: 'Pune',
      state: 'Maharashtra',
      pincode: '411004',
    });
  assert.equal(addManualPune.status, 201);
  const puneAddr = addManualPune.body.data.find((a) => a.city === 'Pune');
  assert.ok(!puneAddr.location?.coordinates?.length, 'Manual address without GPS must NOT get fake Bengaluru coords');

  const addDelhi = await request(app)
    .post('/api/v1/customer/addresses')
    .set('Authorization', `Bearer ${custTok}`)
    .send({
      label: 'OTHER',
      recipientName: 'Jaipur Shopper',
      phone: '9829001122',
      houseNumber: '9',
      street: 'Janpath',
      area: 'Connaught Place',
      city: 'New Delhi',
      state: 'Delhi',
      pincode: '110001',
      lat: 28.6289,
      lng: 77.2194,
    });
  assert.equal(addDelhi.status, 201);
  const delhiAddrId = addDelhi.body.data.find((a) => a.pincode === '110001')._id;

  // Edit Jaipur address & manually set default
  const editJpr = await request(app)
    .patch(`/api/v1/customer/addresses/${jprAddrId}`)
    .set('Authorization', `Bearer ${custTok}`)
    .send({ landmark: 'Near Central Park' });
  assert.equal(editJpr.status, 200);
  assert.equal(editJpr.body.data.find((a) => a._id === jprAddrId).landmark, 'Near Central Park');

  const setDefRes = await request(app)
    .patch(`/api/v1/customer/addresses/${jprAddrId}/default`)
    .set('Authorization', `Bearer ${custTok}`);
  assert.equal(setDefRes.status, 200);
  assert.equal(setDefRes.body.data.find((a) => a._id === jprAddrId).isDefault, true);

  // 6) Serviceability blocks out-of-range GPS & mismatched manual city address
  const outOfRangeCheckout = await request(app)
    .post('/api/v1/orders/checkout')
    .set('Authorization', `Bearer ${custTok}`)
    .send({ addressId: delhiAddrId, paymentMethod: 'COD', idempotencyKey: `DELHI-${uniqueTag}` });
  assert.equal(outOfRangeCheckout.status, 400);
  assert.equal(outOfRangeCheckout.body.code, 'CITY_NOT_LAUNCHED');

  const mismatchManualCheckout = await request(app)
    .post('/api/v1/orders/checkout')
    .set('Authorization', `Bearer ${custTok}`)
    .send({ addressId: puneAddr._id, paymentMethod: 'COD', idempotencyKey: `PUNE-${uniqueTag}` });
  assert.equal(mismatchManualCheckout.status, 400);
  assert.equal(mismatchManualCheckout.body.code, 'CITY_NOT_LAUNCHED');

  // 7) Checkout succeeds with serviceable Jaipur address and preserves actual address & coords
  const validCheckout = await request(app)
    .post('/api/v1/orders/checkout')
    .set('Authorization', `Bearer ${custTok}`)
    .send({ addressId: jprAddrId, paymentMethod: 'COD', idempotencyKey: `JPR-OK-${uniqueTag}` });
  assert.equal(validCheckout.status, 201);
  const placedOrder = validCheckout.body.data.orders[0];
  assert.equal(placedOrder.deliveryAddress.city, 'Jaipur');
  assert.equal(placedOrder.deliveryAddress.pincode, '302001');
  assert.deepEqual(placedOrder.deliveryAddress.location.coordinates, [75.792, 26.915]);

  // 8) Seller changes ACTIVE store's address/GPS -> triggers re-verification back to PENDING_APPROVAL
  const changeLocRes = await request(app)
    .patch(`/api/v1/seller/stores/address?storeId=${jaipurStore._id}`)
    .set('Authorization', `Bearer ${jaipurSellerTok}`)
    .send({
      address: {
        shopNumber: '99',
        street: 'JLN Marg',
        area: 'Malviya Nagar',
        city: 'Jaipur',
        state: 'Rajasthan',
        pincode: '302017',
      },
      lat: 26.8549,
      lng: 75.8243,
    });
  assert.equal(changeLocRes.status, 200);
  assert.equal(changeLocRes.body.data.status, 'PENDING_APPROVAL');
  assert.equal(changeLocRes.body.data.addressVerified, false);
  assert.equal(changeLocRes.body.meta.reverificationTriggered, true);
});

test('10. Checkout 400 validation, cart blockers, legacy/8-digit phone resilience & catalog cache invalidation', async () => {
  const uniqueTag = Date.now();
  const regSeller = await registerSellerForm({
    name: 'Speed Store Owner',
    email: `speed_seller_${uniqueTag}@waynemart.com`,
    phone: `9831${String(uniqueTag).slice(-6)}`,
    password: 'Password@123',
    storeName: `Fast Cache Mart ${uniqueTag}`,
    storeCategory: 'Groceries',
    address: {
      shopNumber: '7',
      street: 'Residency Road',
      area: 'Ashok Nagar',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560025',
    },
    lat: 12.9716,
    lng: 77.5946,
  });
  assert.equal(regSeller.status, 201);
  const sTok = regSeller.body.data.accessToken;
  const storeId = regSeller.body.data.store._id;

  // Find active Bengaluru service zone
const speedZonesRes = await request(app)
  .get('/api/v1/admin/zones')
  .set('Authorization', `Bearer ${adminToken}`);

assert.equal(speedZonesRes.status, 200);

const speedActiveZone = speedZonesRes.body.data.find((zone) =>
  zone.isActive === true &&
  zone.zoneCode === 'BLR-IND' &&
  zone.city === 'Bengaluru' &&
  zone.state === 'Karnataka'
);

assert.ok(speedActiveZone, 'Active BLR-IND zone required');

// Assign service zone
const speedAssignRes = await request(app)
  .patch(`/api/v1/admin/sellers/${storeId}/service-zone`)
  .set('Authorization', `Bearer ${adminToken}`)
  .send({ zoneId: speedActiveZone._id });

assert.equal(speedAssignRes.status, 200, JSON.stringify(speedAssignRes.body));

// Approve store
const speedApproveRes = await request(app)
  .patch(`/api/v1/admin/sellers/${storeId}/status`)
  .set('Authorization', `Bearer ${adminToken}`)
  .send({ status: 'ACTIVE' });

assert.equal(speedApproveRes.status, 200, JSON.stringify(speedApproveRes.body));

  await request(app)
    .patch(`/api/v1/seller/stores/settings?storeId=${storeId}`)
    .set('Authorization', `Bearer ${sTok}`)
    .send({ minOrderValue: 199 })
    .expect(200);

  const pCreate = await request(app)
    .post(`/api/v1/seller/products?storeId=${storeId}`)
    .set('Authorization', `Bearer ${sTok}`)
    .send({
      name: `CacheSync Oats ${uniqueTag}`,
      category: 'Groceries',
      sellingPrice: 70,
      mrp: 90,
      sku: `CACHE-${uniqueTag}`,
      availableStock: 15,
      unitLabel: '500 g',
    });
  assert.equal(pCreate.status, 201);
  const prodId = pCreate.body.data._id;

  await request(app)
    .patch(`/api/v1/admin/products/${prodId}/approve`)
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);

  // Customer registered with 8-digit optional phone (allowed by auth register schema)
  const regCust = await request(app).post('/api/v1/auth/register').send({
    name: 'Checkout Verifier',
    email: `chk_${uniqueTag}@waynemart.com`,
    phone: '98765432',
    password: 'Password@123',
  });
  assert.equal(regCust.status, 201);
  const cTok = regCust.body.data.accessToken;

  // Empty cart returns structured EMPTY_CART 400
  const emptyCheckout = await request(app)
    .post('/api/v1/orders/checkout')
    .set('Authorization', `Bearer ${cTok}`)
    .send({ paymentMethod: 'COD', idempotencyKey: `EMPTY-${uniqueTag}` });
  assert.equal(emptyCheckout.status, 400);
  assert.equal(emptyCheckout.body.code, 'EMPTY_CART');

  // Invalid addressId format rejected cleanly by Zod schema
  const badAddrIdCheckout = await request(app)
    .post('/api/v1/orders/checkout')
    .set('Authorization', `Bearer ${cTok}`)
    .send({ addressId: 'not-an-objectid', paymentMethod: 'COD' });
  assert.equal(badAddrIdCheckout.status, 400);

  const addrRes = await request(app)
    .post('/api/v1/customer/addresses')
    .set('Authorization', `Bearer ${cTok}`)
    .send({
      label: 'HOME',
      recipientName: 'Checkout Verifier',
      phone: '9876543210',
      houseNumber: '22',
      street: 'MG Road',
      area: 'Ashok Nagar',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560001',
      lat: 12.975,
      lng: 77.6,
      isDefault: true,
    });
  assert.equal(addrRes.status, 201);
  const addrId = addrRes.body.data[0]._id;

  // Add 1 unit (₹70 < ₹199 minimum) -> cart pre-reports blocker & checkout returns MIN_ORDER_NOT_MET
  await request(app)
    .post('/api/v1/cart/items')
    .set('Authorization', `Bearer ${cTok}`)
    .send({ productId: prodId, quantity: 1 })
    .expect(200);

  const blockedCart = await request(app)
    .get('/api/v1/cart?lat=12.975&lng=77.6&city=Bengaluru')
    .set('Authorization', `Bearer ${cTok}`)
    .expect(200);
  assert.equal(blockedCart.body.data.allStoresMeetMinOrder, false);
  assert.equal(blockedCart.body.data.canCheckout, false);
  assert.ok(blockedCart.body.data.checkoutBlockers.some((b) => b.type === 'MIN_ORDER_NOT_MET'));

  const minErrCheckout = await request(app)
    .post('/api/v1/orders/checkout')
    .set('Authorization', `Bearer ${cTok}`)
    .send({ addressId: addrId, paymentMethod: 'COD', idempotencyKey: `MIN-${uniqueTag}` });
  assert.equal(minErrCheckout.status, 400);
  assert.equal(minErrCheckout.body.code, 'MIN_ORDER_NOT_MET');

  // Warm public product cache & check Cache-Control header
  const warmList1 = await request(app).get(`/api/v1/quick-commerce/products?search=${uniqueTag}`).expect(200);
  assert.ok(String(warmList1.headers['cache-control'] || '').includes('stale-while-revalidate'));
  assert.equal(warmList1.body.data[0].availableStock, 15);
  await request(app).get(`/api/v1/quick-commerce/products/${prodId}`).expect(200);

  // Increase quantity to 3 (₹210 >= ₹199) -> checkout blockers clear & checkout succeeds with nullable optional fields
  await request(app)
    .patch('/api/v1/cart/items')
    .set('Authorization', `Bearer ${cTok}`)
    .send({ productId: prodId, quantity: 3 })
    .expect(200);

  const readyCart = await request(app)
    .get('/api/v1/cart?lat=12.975&lng=77.6&city=Bengaluru')
    .set('Authorization', `Bearer ${cTok}`)
    .expect(200);
  assert.equal(readyCart.body.data.allStoresMeetMinOrder, true);
  assert.equal(readyCart.body.data.allStoresServiceable, true);
  assert.equal(readyCart.body.data.canCheckout, true);

  const okCheckout = await request(app)
    .post('/api/v1/orders/checkout')
    .set('Authorization', `Bearer ${cTok}`)
    .send({
      addressId: addrId,
      checkoutGps: null,
      paymentMethod: 'COD',
      couponCode: null,
      scheduledSlot: null,
      idempotencyKey: `OK-${uniqueTag}`,
    });
  assert.equal(okCheckout.status, 201);
  assert.equal(okCheckout.body.data.orders.length, 1);

  // Verify stock cache was automatically invalidated after stock reservation (15 -> 12)
  const afterStockList = await request(app).get(`/api/v1/quick-commerce/products?search=${uniqueTag}`).expect(200);
  assert.equal(afterStockList.body.data[0].availableStock, 12);
  const afterStockDetail = await request(app).get(`/api/v1/quick-commerce/products/${prodId}`).expect(200);
  assert.equal(afterStockDetail.body.data.product.availableStock, 12);

  // Customer profile & notification preferences update (prevents privilege/wallet injection & duplicate phone)
  const regCust2 = await request(app).post('/api/v1/auth/register').send({
    name: 'Secondary Customer',
    email: `chk2_${uniqueTag}@waynemart.com`,
    phone: '9988776654',
    password: 'Password@123',
  });
  assert.equal(regCust2.status, 201);

  const dupPhoneRes = await request(app)
    .patch('/api/v1/customer/profile')
    .set('Authorization', `Bearer ${cTok}`)
    .send({ phone: '9988776654' });
  assert.equal(dupPhoneRes.status, 409);
  assert.equal(dupPhoneRes.body.code, 'ACCOUNT_EXISTS');

  const profUpRes = await request(app)
    .patch('/api/v1/customer/profile')
    .set('Authorization', `Bearer ${cTok}`)
    .send({
      name: 'Updated Checkout Verifier',
      phone: '9988776655',
      role: 'ADMIN',
      walletBalance: 999999,
      notificationPreferences: { email: false, whatsapp: true, inApp: true, push: true, sms: false },
    });
  assert.equal(profUpRes.status, 200, JSON.stringify(profUpRes.body));
  assert.equal(profUpRes.body.data.user.name, 'Updated Checkout Verifier');
  assert.equal(profUpRes.body.data.user.phone, '9988776655');
  assert.equal(profUpRes.body.data.user.role, 'CUSTOMER');
  assert.equal(profUpRes.body.data.user.notificationPreferences.email, false);
  assert.equal(profUpRes.body.data.user.notificationPreferences.whatsapp, true);

  // Password change validation + re-login check
  const badPwdRes = await request(app)
    .patch('/api/v1/customer/password')
    .set('Authorization', `Bearer ${cTok}`)
    .send({ currentPassword: 'WrongPassword@1', newPassword: 'UpdatedPass@123' });
  assert.equal(badPwdRes.status, 400);
  assert.equal(badPwdRes.body.code, 'INVALID_CURRENT_PASSWORD');

  await request(app)
    .patch('/api/v1/customer/password')
    .set('Authorization', `Bearer ${cTok}`)
    .send({ currentPassword: 'Password@123', newPassword: 'UpdatedPass@123' })
    .expect(200);

  await request(app)
    .post('/api/v1/auth/login')
    .send({ identifier: `chk_${uniqueTag}@waynemart.com`, password: 'UpdatedPass@123', portal: 'customer' })
    .expect(200);

  // Notification read endpoint returns updated unreadCount (0 after mark-all)
  const notifBefore = await request(app)
    .get('/api/v1/notifications')
    .set('Authorization', `Bearer ${cTok}`)
    .expect(200);
  assert.ok(Array.isArray(notifBefore.body.data.notifications));
  assert.equal(typeof notifBefore.body.data.unreadCount, 'number');

  const markAllRes = await request(app)
    .patch('/api/v1/notifications/all/read')
    .set('Authorization', `Bearer ${cTok}`)
    .expect(200);
  assert.equal(markAllRes.body.data.unreadCount, 0);

  const notifAfter = await request(app)
    .get('/api/v1/notifications')
    .set('Authorization', `Bearer ${cTok}`)
    .expect(200);
  assert.equal(notifAfter.body.data.unreadCount, 0);
});


