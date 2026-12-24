const express = require('express');
const storeController = require('../controllers/storeController');
const { authenticate } = require('../middleware/authenticate');
const { authorizeRole } = require('../middleware/authorizeRole');
const { validateStore } = require('../middleware/validateStore');
const { requireSellerApproved } = require('../middleware/requireSellerApproved');
const { sellerDocumentUpload } = require('../middleware/upload');
const { parseSellerRegistrationForm } = require('../middleware/parseSellerRegistrationForm');
const { sendError } = require('../views/apiResponseView');

const router = express.Router();

function requireSellerCorrection(req, res, next) {
  if (req.user?.role !== 'SELLER' || req.user?.sellerApprovalStatus !== 'CORRECTION_REQUESTED') {
    return sendError(res, { status: 403, message: 'Document updates are available only while Admin has requested application corrections.', code: 'SELLER_CORRECTION_REQUIRED' });
  }
  return next();
}

router.use(authenticate);
router.post('/register', authorizeRole('SELLER', 'ADMIN'), sellerDocumentUpload.fields([{ name: 'identityDocument', maxCount: 1 }, { name: 'businessDocument', maxCount: 1 }]), parseSellerRegistrationForm, storeController.registerStore);
router.get('/my-stores', authorizeRole('SELLER', 'SELLER_STAFF', 'ADMIN'), storeController.getMyStores);
router.get('/dashboard', authorizeRole('SELLER', 'SELLER_STAFF', 'ADMIN'), requireSellerApproved, validateStore(), storeController.getSellerDashboard);
router.patch('/settings', authorizeRole('SELLER', 'ADMIN'), requireSellerApproved, validateStore({ requireActive: true }), storeController.updateStoreSettings);
router.patch('/address', authorizeRole('SELLER', 'ADMIN'), validateStore(), storeController.updateStoreAddress);
router.patch('/application-documents', authorizeRole('SELLER'), requireSellerCorrection, validateStore(), sellerDocumentUpload.fields([{ name: 'identityDocument', maxCount: 1 }, { name: 'businessDocument', maxCount: 1 }]), storeController.updateSellerApplicationDocuments);
router.post('/staff', authorizeRole('SELLER', 'ADMIN'), requireSellerApproved, validateStore({ requireActive: true }), storeController.addStoreStaff);
router.get('/orders', authorizeRole('SELLER', 'SELLER_STAFF', 'ADMIN'), requireSellerApproved, validateStore(), storeController.getSellerOrders);
router.get('/live-deliveries', authorizeRole('SELLER', 'SELLER_STAFF', 'ADMIN'), requireSellerApproved, validateStore(), storeController.getSellerLiveDeliveries);
router.get('/orders/:id/tracking', authorizeRole('SELLER', 'SELLER_STAFF', 'ADMIN'), requireSellerApproved, validateStore(), storeController.getSellerOrderTracking);
router.post('/orders/:id/retry-dispatch', authorizeRole('SELLER', 'SELLER_STAFF', 'ADMIN'), requireSellerApproved, validateStore({ requireActive: true }), storeController.retrySellerDispatch);
router.patch('/orders/:id/status', authorizeRole('SELLER', 'SELLER_STAFF', 'ADMIN'), requireSellerApproved, validateStore({ requireActive: true }), storeController.updateSellerOrderStatus);
router.post('/orders/:id/substitute', authorizeRole('SELLER', 'SELLER_STAFF', 'ADMIN'), requireSellerApproved, validateStore({ requireActive: true }), storeController.proposeSubstitution);
router.get('/reports', authorizeRole('SELLER', 'ADMIN'), requireSellerApproved, validateStore(), storeController.getSellerReports);

module.exports = router;
