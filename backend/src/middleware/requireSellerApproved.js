const Store = require('../models/Store');
const User = require('../models/User');
const { sendError } = require('../views/apiResponseView');

async function requireSellerApproved(req, res, next) {
  try {
    const role = req.user?.role;
    if (!['SELLER', 'SELLER_STAFF'].includes(role)) return next();

    if (role === 'SELLER') {
      let status = req.user.sellerApprovalStatus;
      let reason = req.user.sellerApprovalReason || '';
      if (!status) {
        const legacyActiveStore = await Store.exists({ owner: req.user._id, status: 'ACTIVE', addressVerified: true });
        if (legacyActiveStore) return next();
        status = 'PENDING_APPROVAL';
      }
      if (status === 'APPROVED') return next();
      const code = status === 'REJECTED' ? 'SELLER_APPLICATION_REJECTED' : status === 'CORRECTION_REQUESTED' ? 'SELLER_CORRECTION_REQUIRED' : status === 'SUSPENDED' ? 'SELLER_ACCOUNT_SUSPENDED' : 'SELLER_APPROVAL_REQUIRED';
      return sendError(res, { status: 403, code, message: status === 'REJECTED' ? `Seller application rejected. ${reason}` : status === 'CORRECTION_REQUESTED' ? `Please update your application. ${reason}` : status === 'SUSPENDED' ? 'Seller account is suspended.' : 'Your seller registration is submitted and waiting for Admin approval.', errors: { sellerApprovalStatus: status, reason } });
    }

    const storeId = req.params.storeId || req.body.storeId || req.query.storeId;
    const staffFilter = { 'staff.user': req.user._id };
    if (storeId) staffFilter._id = storeId;
    const stores = await Store.find(staffFilter).select('owner status').lean();
    const validStore = stores.find((store) => store.status === 'ACTIVE');
    const owner = validStore ? await User.findById(validStore.owner).select('isActive sellerApprovalStatus').lean() : null;
    if (validStore && owner?.isActive && (owner.sellerApprovalStatus === 'APPROVED' || !owner.sellerApprovalStatus)) return next();
    return sendError(res, { status: 403, code: 'SELLER_APPROVAL_REQUIRED', message: 'Seller owner and store must be Admin-approved before staff access is enabled.' });
  } catch (err) { return next(err); }
}

module.exports = { requireSellerApproved };
