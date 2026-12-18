const Store = require('../models/Store');
const { cacheGet, cacheSet } = require('../config/redis');

const PUBLIC_PRODUCT_FILTER = {
  approvalStatus: 'APPROVED',
  publicationStatus: 'PUBLISHED',
  isPublished: true,
  isAvailable: true,
};

function isProductPubliclyVisible(product, storeOverride = null) {
  if (!product) return false;
  if (product.approvalStatus !== 'APPROVED') return false;
  if (product.publicationStatus !== 'PUBLISHED') return false;
  if (product.isPublished !== true) return false;
  if (product.isAvailable !== true) return false;

  const store = storeOverride || (typeof product.store === 'object' ? product.store : null);
  if (store && (store.status !== 'ACTIVE' || store.isPaused)) {
    return false;
  }
  return true;
}

async function getActiveStoreIds(extraFilter = {}) {
  const isDefaultQuery = !extraFilter || Object.keys(extraFilter).length === 0;
  if (isDefaultQuery) {
    const cached = await cacheGet('stores:activeIds');
    if (Array.isArray(cached)) return cached;
  }
  const stores = await Store.find({ status: 'ACTIVE', isPaused: false, ...extraFilter })
    .select('_id')
    .lean();
  const ids = stores.map((s) => s._id);
  if (isDefaultQuery) {
    await cacheSet('stores:activeIds', ids, 30);
  }
  return ids;
}

module.exports = {
  PUBLIC_PRODUCT_FILTER,
  isProductPubliclyVisible,
  getActiveStoreIds,
};
