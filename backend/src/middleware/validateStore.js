const Store = require('../models/Store');
const { sendError } = require('../views/apiResponseView');

/**
 * Ensures authenticated seller/staff owns or is assigned to the target store
 * and validates ACTIVE status when required.
 */
function validateStore({ requireActive = false, allowedStatuses = null } = {}) {
  return async (req, res, next) => {
    try {
      const storeId = req.params.storeId || req.body.storeId || req.query.storeId;
      let store;

      if (storeId) {
        store = await Store.findById(storeId);
        req.sellerStoreIds = store ? [store._id] : [];
      } else {
        const ownedStores = await Store.find({
          $or: [{ owner: req.user._id }, { 'staff.user': req.user._id }],
        }).sort({ createdAt: 1 });
        store = ownedStores[0] || null;
        req.sellerStoreIds = ownedStores.map((s) => s._id);
      }

      if (!store) {
        return sendError(res, { status: 404, message: 'Seller store not found', code: 'STORE_NOT_FOUND' });
      }

      const isAdmin = ['ADMIN', 'SUPER_ADMIN', 'SELLER_ADMIN', 'OPS_ADMIN'].includes(req.user.role);
      const isOwner = String(store.owner) === String(req.user._id);
      const isStaff = (store.staff || []).some(
        (member) => String(member.user) === String(req.user._id) && member.isActive
      );

      if (!isAdmin && !isOwner && !isStaff) {
        return sendError(res, {
          status: 403,
          message: 'You do not have access to this store',
          code: 'STORE_FORBIDDEN',
        });
      }

      const statusAllowed = allowedStatuses
        ? allowedStatuses.includes(store.status)
        : !requireActive || store.status === 'ACTIVE';
      if (!statusAllowed) {
        return sendError(res, {
          status: 403,
          message: allowedStatuses
            ? `Store must be in an allowed status (${allowedStatuses.join(', ')}) to perform this operation (current: ${store.status})`
            : `Store must be ACTIVE to perform this operation (current: ${store.status})`,
          code: 'STORE_NOT_ACTIVE',
        });
      }

      req.store = store;
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = { validateStore };
