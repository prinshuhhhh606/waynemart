const test = require('node:test');
const assert = require('node:assert/strict');
const { zoneContainsCoordinates } = require('../src/services/storeZoneService');

test('zone boundaries use GeoJSON [longitude, latitude] polygons and respect holes', () => {
  const zone = { geofencePolygon: { type: 'Polygon', coordinates: [
    [[75, 22], [76, 22], [76, 23], [75, 23], [75, 22]],
    [[75.4, 22.4], [75.6, 22.4], [75.6, 22.6], [75.4, 22.6], [75.4, 22.4]],
  ] } };
  assert.equal(zoneContainsCoordinates(zone, [75.2, 22.2]), true);
  assert.equal(zoneContainsCoordinates(zone, [75.5, 22.5]), false);
  assert.equal(zoneContainsCoordinates(zone, [76.2, 22.5]), false);
});

test('radius zone matches only coordinates within configured boundary', () => {
  const zone = { center: { type: 'Point', coordinates: [75.8577, 22.7196] }, radiusKm: 3 };
  assert.equal(zoneContainsCoordinates(zone, [75.8577, 22.7196]), true);
  assert.equal(zoneContainsCoordinates(zone, [75.91, 22.7196]), false);
  assert.equal(zoneContainsCoordinates(zone, [Infinity, 22]), false);
});

test('invalid or missing zone geometry never qualifies a store GPS', () => {
  assert.equal(zoneContainsCoordinates(null, [75.8, 22.7]), false);
  assert.equal(zoneContainsCoordinates({ center: { type: 'Point', coordinates: [0, 0] }, radiusKm: 10 }, [75.8, 22.7]), false);
});
