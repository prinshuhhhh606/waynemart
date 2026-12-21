// Safe and idempotent: dry run is default; --apply only sets a geometrically matching active CityZone ID.
// It never writes store GPS, address, status, or verification fields.
const mongoose = require('mongoose');
const env = require('../config/env');
const Store = require('../models/Store');
const { hasValidGeoPoint } = require('../services/addressValidationService');
const { findMatchingActiveZone, zoneContainsCoordinates } = require('../services/storeZoneService');

async function main() {
  const apply = process.argv.includes('--apply');
  await mongoose.connect(env.mongodbUri);
  const stores = await Store.find({}).select('name address location cityZone').lean();
  const report = [];
  for (const store of stores) {
    if (!hasValidGeoPoint(store.location)) {
      report.push({ storeId: String(store._id), name: store.name, issue: store.location ? 'INVALID_GPS' : 'MISSING_GPS', action: 'NEEDS_REAL_PIN' });
      continue;
    }
    const zone = await findMatchingActiveZone({ coordinates: store.location.coordinates, pincode: store.address?.pincode, city: store.address?.city });
    if (!zone) {
      report.push({ storeId: String(store._id), name: store.name, issue: 'NO_CONTAINING_ACTIVE_ZONE', assignedZoneId: store.cityZone ? String(store.cityZone) : null, action: 'NO_CHANGE' });
      continue;
    }
    const alreadyCorrect = String(store.cityZone || '') === String(zone._id) && zoneContainsCoordinates(zone, store.location.coordinates);
    if (!alreadyCorrect && apply) await Store.updateOne({ _id: store._id }, { $set: { cityZone: zone._id } });
    report.push({ storeId: String(store._id), name: store.name, issue: alreadyCorrect ? 'OK' : 'ZONE_MISMATCH', previousZoneId: store.cityZone ? String(store.cityZone) : null, matchingZoneId: String(zone._id), action: alreadyCorrect ? 'NONE' : apply ? 'ZONE_ID_UPDATED' : 'DRY_RUN_ONLY' });
  }
  console.log(JSON.stringify({ mode: apply ? 'APPLY_ZONE_IDS_ONLY' : 'DRY_RUN', storeCount: stores.length, report }, null, 2));
  await mongoose.disconnect();
}

main().catch(async (error) => { console.error(error.message); await mongoose.disconnect().catch(() => {}); process.exitCode = 1; });
