const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { parseSellerRegistrationForm } = require('../src/middleware/parseSellerRegistrationForm');
const { authorizeRole, authorizePermission } = require('../src/middleware/authorizeRole');
const {
  sanitizeSellerDocumentMetadata,
  sendPrivateDocumentFile,
} = require('../src/services/documentSecurityService');
const Store = require('../src/models/Store');
const DeliveryPartner = require('../src/models/DeliveryPartner');

function mockRes() {
  const headers = {};
  return {
    statusCode: 200,
    body: null,
    headers,
    sentFile: null,
    set(obj) {
      for (const [k, v] of Object.entries(obj)) headers[k.toLowerCase()] = v;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    sendFile(filePath, opts, cb) {
      this.sentFile = { filePath, opts };
      if (typeof cb === 'function') cb();
      return this;
    },
  };
}

test('parseSellerRegistrationForm parses JSON objects, operatingHours, boolean flags and lat/lng numbers cleanly', () => {
  const req = {
    is: (type) => type === 'multipart/form-data',
    body: {
      address: JSON.stringify({ line1: '100ft Rd', city: 'Bengaluru', state: 'Karnataka', pincode: '560038' }),
      ownerDetails: JSON.stringify({ fullName: 'Owner', phone: '9876543210' }),
      documents: JSON.stringify({ gstNumber: '29AABCU9603R1ZM' }),
      bankDetails: JSON.stringify({ accountNumber: '1234567890', ifscCode: 'HDFC0000123' }),
      operatingHours: JSON.stringify([{ day: 'MON', openTime: '08:00', closeTime: '22:00' }]),
      supportsMedicines: 'false',
      lat: '12.9784',
      lng: '77.6408',
    },
  };
  const res = mockRes();
  let nextCalled = false;
  parseSellerRegistrationForm(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(req.body.address.city, 'Bengaluru');
  assert.equal(req.body.ownerDetails.fullName, 'Owner');
  assert.equal(req.body.documents.gstNumber, '29AABCU9603R1ZM');
  assert.equal(req.body.bankDetails.ifscCode, 'HDFC0000123');
  assert.equal(req.body.operatingHours.length, 1);
  assert.equal(req.body.supportsMedicines, false);
  assert.equal(req.body.lat, 12.9784);
  assert.equal(req.body.lng, 77.6408);
});

test('parseSellerRegistrationForm rejects malformed JSON, wrong shapes, and invalid lat/lng with safe 400 response', () => {
  const invalidPayloads = [
    { address: '{invalid-json' },
    { address: '"just-a-string"' },
    { documents: '[]' },
    { operatingHours: '{"day":"MON"}' },
    { lat: 'not-a-number', lng: '77.64' },
  ];

  for (const body of invalidPayloads) {
    const req = { is: (type) => type === 'multipart/form-data', body: { ...body } };
    const res = mockRes();
    let nextCalled = false;
    parseSellerRegistrationForm(req, res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.code, 'INVALID_SELLER_FORM');
  }
});

test('sanitizeSellerDocumentMetadata ignores client-injected documentUrls and verified status', () => {
  const cleaned = sanitizeSellerDocumentMetadata({
    gstNumber: ' 29AABCS1234F1Z2 ',
    panNumber: 'ABCDE1234F',
    documentUrls: [{ name: 'Identity', url: '/admin/sellers/evil/documents/hack.pdf', verified: true }],
    verified: true,
    extraField: 'drop-me',
  });
  assert.deepEqual(cleaned, {
    gstNumber: '29AABCS1234F1Z2',
    panNumber: 'ABCDE1234F',
  });
  assert.equal(cleaned.documentUrls, undefined);
  assert.equal(cleaned.verified, undefined);
});

test('Store and DeliveryPartner toJSON transforms never expose raw bankDetails secrets', () => {
  const storeJson = new Store({
    owner: '65f000000000000000000001',
    name: 'Test Mart',
    slug: 'test-mart-1',
    ownerDetails: { fullName: 'Owner', phone: '9876543210', email: 's@waynemart.com' },
    address: { line1: 'Road 1', city: 'Bengaluru', state: 'Karnataka', pincode: '560001' },
    bankDetails: {
      accountHolder: 'Secret Holder',
      accountNumberMasked: 'XXXX9012',
      accountNumberEncrypted: '123456789012',
      ifscCode: 'HDFC0001234',
      upiId: 'secret@upi',
    },
  }).toJSON();

  assert.deepEqual(storeJson.bankDetails, { accountNumberMasked: 'XXXX9012' });

  const riderJson = new DeliveryPartner({
    user: '65f000000000000000000002',
    fullName: 'Rider One',
    phone: '9876543211',
    email: 'r@waynemart.com',
    vehicleNumber: 'KA01AB1234',
    bankDetails: {
      accountHolder: 'Rider Secret',
      accountNumberMasked: 'XXXX4321',
      ifscCode: 'ICIC0000111',
      upiId: 'rider@upi',
    },
  }).toJSON();

  assert.deepEqual(riderJson.bankDetails, { accountNumberMasked: 'XXXX4321' });
});

test('sendPrivateDocumentFile rejects traversal, verifies file existence, and sets Cache-Control: private, no-store', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wm-doc-sec-'));
  const sampleFile = path.join(tempDir, 'identity-doc.pdf');
  fs.writeFileSync(sampleFile, '%PDF-1.4\n%%EOF');

  try {
    for (const badName of ['../secret.pdf', '..\\secret.pdf', 'dir/file.pdf', 'bad$name.pdf', '..']) {
      const res = mockRes();
      sendPrivateDocumentFile(res, () => {
        throw new Error('next should not be called');
      }, { rootDir: tempDir, filename: badName });
      assert.equal(res.statusCode, 400);
      assert.equal(res.body.code, 'INVALID_DOCUMENT_PATH');
    }

    const missingRes = mockRes();
    sendPrivateDocumentFile(missingRes, () => {
      throw new Error('next should not be called');
    }, { rootDir: tempDir, filename: 'missing.pdf' });
    assert.equal(missingRes.statusCode, 404);
    assert.equal(missingRes.body.code, 'DOCUMENT_NOT_FOUND');

    const okRes = mockRes();
    sendPrivateDocumentFile(okRes, (err) => {
      if (err) throw err;
    }, { rootDir: tempDir, filename: 'identity-doc.pdf' });
    assert.equal(okRes.headers['cache-control'], 'private, no-store');
    assert.equal(okRes.headers['x-content-type-options'], 'nosniff');
    assert.equal(okRes.sentFile.opts.cacheControl, false);
    assert.equal(okRes.sentFile.filePath, sampleFile);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('Admin RBAC enforces APPROVE_SELLERS, APPROVE_DELIVERY and SUPER_ADMIN boundaries', () => {
  const sellerPermGate = authorizePermission('APPROVE_SELLERS');
  const superOnlyGate = authorizeRole('SUPER_ADMIN');

  const opsRes = mockRes();
  let opsPassed = false;
  sellerPermGate({ user: { role: 'OPS_ADMIN' } }, opsRes, () => {
    opsPassed = true;
  });
  assert.equal(opsPassed, false);
  assert.equal(opsRes.statusCode, 403);

  const sellerAdminRes = mockRes();
  let sellerAdminPassed = false;
  sellerPermGate({ user: { role: 'SELLER_ADMIN' } }, sellerAdminRes, () => {
    sellerAdminPassed = true;
  });
  assert.equal(sellerAdminPassed, true);

  const adminSuperRes = mockRes();
  let adminSuperPassed = false;
  superOnlyGate({ user: { role: 'ADMIN' } }, adminSuperRes, () => {
    adminSuperPassed = true;
  });
  assert.equal(adminSuperPassed, false);
  assert.equal(adminSuperRes.statusCode, 403);
});
