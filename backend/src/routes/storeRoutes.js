const express = require('express');
const storeController = require('../controllers/storeController');
const { authenticate } = require('../middleware/authenticate');
const { authorizeRole } = require('../middleware/authorizeRole');
const { validateStore } = require('../middleware/validateStore');

const router = express.Router();

router.use(authenticate);
router.post('/register', storeController.registerStore);
router.get('/my-stores', authorizeRole('SELLER', 'SELLER_STAFF', 'ADMIN'), storeController.getMyStores);
router.get('/dashboard', authorizeRole('SELLER', 'SELLER_STAFF', 'ADMIN'), validateStore(), storeController.getSellerDashboard);
router.patch('/settings', authorizeRole('SELLER', 'ADMIN'), validateStore({ requireActive: true }), storeController.updateStoreSettings);
router.patch('/address', authorizeRole('SELLER', 'ADMIN'), validateStore(), storeController.updateStoreAddress);
router.post('/staff', authorizeRole('SELLER', 'ADMIN'), validateStore({ requireActive: true }), storeController.addStoreStaff);
router.get('/orders', authorizeRole('SELLER', 'SELLER_STAFF', 'ADMIN'), validateStore(), storeController.getSellerOrders);
router.get('/live-deliveries', authorizeRole('SELLER', 'SELLER_STAFF', 'ADMIN'), validateStore(), storeController.getSellerLiveDeliveries);
router.get('/orders/:id/tracking', authorizeRole('SELLER', 'SELLER_STAFF', 'ADMIN'), validateStore(), storeController.getSellerOrderTracking);
router.post('/orders/:id/retry-dispatch', authorizeRole('SELLER', 'SELLER_STAFF', 'ADMIN'), validateStore({ requireActive: true }), storeController.retrySellerDispatch);
router.patch('/orders/:id/status', authorizeRole('SELLER', 'SELLER_STAFF', 'ADMIN'), validateStore({ requireActive: true }), storeController.updateSellerOrderStatus);
router.post('/orders/:id/substitute', authorizeRole('SELLER', 'SELLER_STAFF', 'ADMIN'), validateStore({ requireActive: true }), storeController.proposeSubstitution);
router.get('/reports', authorizeRole('SELLER', 'ADMIN'), validateStore(), storeController.getSellerReports);

module.exports = router;
