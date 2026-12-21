const Store = require('../models/Store');
const User = require('../models/User');
const { cacheGet, cacheSet } = require('../config/redis');

// Availability is intentionally separate: offline, paused, and out-of-stock
// sellers' approved listings stay discoverable, while checkout checks it.
const PUBLIC_PRODUCT_FILTER = {
  approvalStatus: 'APPROVED',
  publicationStatus: 'PUBLISHED',
  isPublished: true,
  isDeleted: { $ne: true },
  deletedAt: null,
};

function isSellerAccountApproved(store) {
  const owner = store?.owner;
  if (!owner || typeof owner !== 'object') return false;
  if (owner.isActive === false || ['SUSPENDED', 'REJECTED'].includes(owner.sellerApprovalStatus)) return false;
  // Older approved accounts predate sellerApprovalStatus; an active store is
  // their existing approval signal. New accounts must have explicit approval.
  return owner.sellerApprovalStatus === 'APPROVED' || (!owner.sellerApprovalStatus && store.status === 'ACTIVE');
}

function isProductPubliclyVisible(product, storeOverride = null) {
  if (!product || product.isDeleted === true || product.deletedAt) return false;
  if (product.approvalStatus !== 'APPROVED') return false;
  if (product.publicationStatus !== 'PUBLISHED' || product.isPublished !== true) return false;

  const store = storeOverride || (product.store && typeof product.store === 'object' ? product.store : null);
  if (!store || ['REJECTED', 'SUSPENDED'].includes(store.status)) return false;
  return isSellerAccountApproved(store);
}

function isProductOrderable(product, store) {
  return isProductPubliclyVisible(product, store) &&
    store?.status === 'ACTIVE' &&
    store?.isPaused !== true &&
    product?.isAvailable === true;
}

function addProductAvailability(product, store = product?.store) {
  if (!product) return product;
  const productData = typeof product.toObject === 'function' ? product.toObject() : product;
  const storeData = store && typeof store.toObject === 'function' ? store.toObject() : store;
  const sellerApproved = isSellerAccountApproved(store);
  const storeAcceptingOrders = sellerApproved && storeData?.status === 'ACTIVE' && storeData?.isPaused !== true;
  const hasStock = Number(productData.availableStock || 0) > 0;
  const isOrderable = isProductOrderable(product, store);
  const publicStore = storeData && typeof storeData === 'object' ? { ...storeData } : null;
  if (publicStore) delete publicStore.owner;
  const publicProduct = {
    ...productData,
    ...(publicStore ? { store: publicStore } : {}),
    canPurchase: isOrderable && hasStock,
    availabilityStatus: !sellerApproved
      ? 'SELLER_UNAVAILABLE'
      : !storeAcceptingOrders
        ? 'SELLER_OFFLINE'
        : !hasStock
          ? 'OUT_OF_STOCK'
          : productData.isAvailable !== true
            ? 'UNAVAILABLE'
            : 'AVAILABLE',
  };
  return publicProduct;
}

async function getPublicStoreIds(extraFilter = {}) {
  const isDefaultQuery = !extraFilter || Object.keys(extraFilter).length === 0;
  const cacheKey = 'stores:publicIds:v1';
  if (isDefaultQuery) {
    const cached = await cacheGet(cacheKey);
    if (Array.isArray(cached)) return cached;
  }

  const sellers = await User.find({
    role: 'SELLER',
    isActive: { $ne: false },
    $or: [
      { sellerApprovalStatus: 'APPROVED' },
      { sellerApprovalStatus: { $exists: false } }, // legacy approved sellers
    ],
  }).select('_id sellerApprovalStatus').lean();
  if (!sellers.length) return [];

  const stores = await Store.find({
    owner: { $in: sellers.map((seller) => seller._id) },
    status: { $nin: ['REJECTED', 'SUSPENDED'] },
    ...extraFilter,
  }).select('_id owner status').lean();
  const sellerById = new Map(sellers.map((seller) => [String(seller._id), seller]));
  const ids = stores
    .filter((store) => {
      const seller = sellerById.get(String(store.owner));
      return seller?.sellerApprovalStatus === 'APPROVED' || (!seller?.sellerApprovalStatus && store.status === 'ACTIVE');
    })
    .map((store) => store._id);

  if (isDefaultQuery) await cacheSet(cacheKey, ids, 20);
  return ids;
}

// Keep the old helper name as an internal compatibility alias.
const getActiveStoreIds = getPublicStoreIds;

module.exports = {
  PUBLIC_PRODUCT_FILTER,
  isSellerAccountApproved,
  isProductPubliclyVisible,
  isProductOrderable,
  addProductAvailability,
  getPublicStoreIds,
  getActiveStoreIds,
};
