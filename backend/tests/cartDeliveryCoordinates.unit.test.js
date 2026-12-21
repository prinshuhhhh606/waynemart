const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveDeliveryCoordinates } = require('../src/controllers/cartController');

const bengaluruDefaultAddress = {
  city: 'Bengaluru',
  location: { type: 'Point', coordinates: [77.6412, 12.9718] },
};

test('selected address city does not borrow GPS coordinates from a different default address', () => {
  assert.equal(
    resolveDeliveryCoordinates({ selectedCity: 'Indore', defaultAddress: bengaluruDefaultAddress }),
    null
  );
});

test('cart uses the default address GPS only when no selected city was provided', () => {
  assert.deepEqual(
    resolveDeliveryCoordinates({ selectedCity: '', defaultAddress: bengaluruDefaultAddress }),
    [77.6412, 12.9718]
  );
});

test('explicit cart query coordinates take precedence over address fallback', () => {
  const selectedCoordinates = [75.8577, 22.7196];
  assert.equal(
    resolveDeliveryCoordinates({
      queryCoordinates: selectedCoordinates,
      selectedCity: 'Indore',
      defaultAddress: bengaluruDefaultAddress,
    }),
    selectedCoordinates
  );
});
