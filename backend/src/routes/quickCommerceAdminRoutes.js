const express = require('express');
const adminController = require('../controllers/quickCommerceAdminController');
const { authenticate } = require('../middleware/authenticate');
const { authorizeRole } = require('../middleware/authorizeRole');

const router = express.Router();

router.use(authenticate, authorizeRole('ADMIN'));
router.get('/overview', adminController.getOverview);
router.get('/users', adminController.listUsers);
router.patch('/users/:userId/status', adminController.updateUserStatus);
router.get('/products', adminController.listAllProductsForModeration);
router.get('/products/history', adminController.getProductApprovalHistory);
router.get('/products/:productId', adminController.getAdminProductDetails);
router.patch('/products/:productId/approve', adminController.approveProduct);
router.patch('/products/:productId/reject', adminController.rejectProduct);
router.patch('/products/:productId/moderation', adminController.moderateProduct);
router.get('/sellers', adminController.listSellers);
router.patch('/sellers/:storeId/status', adminController.updateSellerStatus);
router.get('/sellers/:storeId/inventory', adminController.getStoreInventoryForAdmin);
router.get('/delivery-partners', adminController.listDeliveryPartners);
router.patch('/delivery-partners/:partnerId/status', adminController.updateDeliveryPartnerStatus);
router.get('/orders', adminController.listAllOrders);
router.get('/zones', adminController.manageZones);
router.post('/zones', adminController.manageZones);
router.get('/catalogue', adminController.manageGlobalCatalogue);
router.post('/catalogue', adminController.manageGlobalCatalogue);
router.get('/coupons', adminController.manageCoupons);
router.post('/coupons', adminController.manageCoupons);
router.get('/config', adminController.getOrUpdatePlatformConfig);
router.patch('/config', authorizeRole('SUPER_ADMIN'), adminController.getOrUpdatePlatformConfig);
router.get('/staff', authorizeRole('SUPER_ADMIN'), adminController.manageAdminStaff);
router.post('/staff', authorizeRole('SUPER_ADMIN'), adminController.manageAdminStaff);
router.get('/audit-fraud', authorizeRole('SUPER_ADMIN'), adminController.getAuditAndFraudAlerts);
router.get('/super/overview', authorizeRole('SUPER_ADMIN'), adminController.getOverview);

module.exports = router;
