const test = require('node:test');
const assert = require('node:assert/strict');
const CityLaunch = require('../src/models/CityLaunch');
const { pointInGeometry, zoneContainsCoordinates } = require('../src/services/storeZoneService');
const { isProductPubliclyVisible, isProductOrderable, addProductAvailability } = require('../src/services/productVisibilityService');

test('cities default to paused Quick Commerce with a configurable 10 km radius', () => {
  const city = new CityLaunch({ city: 'Example', state: 'State', cityKey: 'example|state' });
  assert.equal(city.isQuickCommerceActive, false);
  assert.equal(city.maxDeliveryRadiusKm, 10);
});

test('service zone geofences accept Polygon and MultiPolygon coordinates and respect holes', () => {
  const polygon = {
    type: 'Polygon',
    coordinates: [
      [[75, 22], [76, 22], [76, 23], [75, 23], [75, 22]],
      [[75.4, 22.4], [75.6, 22.4], [75.6, 22.6], [75.4, 22.6], [75.4, 22.4]],
    ],
  };
  const multiPolygon = { type: 'MultiPolygon', coordinates: [polygon.coordinates, [[[77, 22], [78, 22], [78, 23], [77, 23], [77, 22]]]] };
  assert.equal(pointInGeometry(polygon, [75.2, 22.2]), true);
  assert.equal(pointInGeometry(polygon, [75.5, 22.5]), false);
  assert.equal(pointInGeometry(multiPolygon, [77.5, 22.5]), true);
  assert.equal(zoneContainsCoordinates({ geofencePolygon: multiPolygon }, [77.5, 22.5]), true);
});

test('an offline approved seller stays visible but cannot accept an order', () => {
  const store = {
    status: 'ACTIVE',
    isPaused: true,
    owner: { sellerApprovalStatus: 'APPROVED', isActive: true },
  };
  const product = {
    approvalStatus: 'APPROVED',
    publicationStatus: 'PUBLISHED',
    isPublished: true,
    isDeleted: false,
    deletedAt: null,
    isAvailable: true,
    availableStock: 4,
    store,
  };
  assert.equal(isProductPubliclyVisible(product, store), true);
  assert.equal(isProductOrderable(product, store), false);
  assert.equal(addProductAvailability(product, store).availabilityStatus, 'SELLER_OFFLINE');
});

test('suspended sellers are hidden from marketplace listings', () => {
  const store = { status: 'ACTIVE', owner: { sellerApprovalStatus: 'SUSPENDED', isActive: true } };
  const product = { approvalStatus: 'APPROVED', publicationStatus: 'PUBLISHED', isPublished: true, isDeleted: false, store };
  assert.equal(isProductPubliclyVisible(product, store), false);
  assert.equal(addProductAvailability(product, store).availabilityStatus, 'SELLER_UNAVAILABLE');
});
