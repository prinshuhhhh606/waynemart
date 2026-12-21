const test = require('node:test');
const assert = require('node:assert/strict');
const { requireSellerApproved } = require('../src/middleware/requireSellerApproved');

function responseRecorder() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

test('seller operational access is denied until approval and for rejected/correction/suspended states', async (t) => {
  const cases = [
    ['PENDING_APPROVAL', 'SELLER_APPROVAL_REQUIRED'],
    ['REJECTED', 'SELLER_APPLICATION_REJECTED'],
    ['CORRECTION_REQUESTED', 'SELLER_CORRECTION_REQUIRED'],
    ['SUSPENDED', 'SELLER_ACCOUNT_SUSPENDED'],
  ];
  for (const [sellerApprovalStatus, code] of cases) {
    await t.test(sellerApprovalStatus, async () => {
      const req = { user: { _id: 'seller-1', role: 'SELLER', sellerApprovalStatus, sellerApprovalReason: 'review note' } };
      const res = responseRecorder();
      let continued = false;
      await requireSellerApproved(req, res, () => { continued = true; });
      assert.equal(continued, false);
      assert.equal(res.statusCode, 403);
      assert.equal(res.body.code, code);
      assert.equal(res.body.errors.reason, 'review note');
    });
  }
});

test('approved sellers and non-seller roles continue through the approval gate', async () => {
  for (const user of [
    { _id: 'seller-1', role: 'SELLER', sellerApprovalStatus: 'APPROVED' },
    { _id: 'admin-1', role: 'ADMIN' },
    { _id: 'customer-1', role: 'CUSTOMER' },
  ]) {
    const res = responseRecorder();
    let continued = false;
    await requireSellerApproved({ user }, res, () => { continued = true; });
    assert.equal(continued, true);
    assert.equal(res.body, null);
  }
});
