
const express = require('express');
const adminController = require('../controllers/quickCommerceAdminController');
const { authenticate } = require('../middleware/authenticate');
const {
  authorizeRole,
  authorizePermission,
} = require('../middleware/authorizeRole');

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
router.patch('/sellers/:storeId/status', authorizePermission('APPROVE_SELLERS'), adminController.updateSellerStatus);

router.patch(
  '/sellers/:storeId/review',
  authorizePermission('APPROVE_SELLERS'),
  adminController.reviewSellerApplication
);

router.patch('/sellers/:storeId/service-zone', adminController.assignStoreServiceZone);
router.get('/sellers/:storeId/inventory', adminController.getStoreInventoryForAdmin);

router.get(
  '/sellers/:storeId/documents/:filename',
  authorizePermission('APPROVE_SELLERS'),
  adminController.getSellerApplicationDocument
);

router.get('/delivery-partners', adminController.listDeliveryPartners);

router.get(
  '/delivery-partners/:partnerId/documents/:documentType',
  authorizePermission('APPROVE_DELIVERY'),
  adminController.getDeliveryPartnerDocument
);

router.get('/locations', adminController.getLocationMonitoring);
router.patch('/delivery-partners/:partnerId/status', authorizePermission('APPROVE_DELIVERY'), adminController.updateDeliveryPartnerStatus);

router.get('/orders', adminController.listAllOrders);

router.get('/zones', adminController.manageZones);
router.post('/zones', adminController.manageZones);
router.patch('/zones/:zoneId', adminController.manageZones);

router.get('/cities', adminController.manageCities);
router.post('/cities', adminController.manageCities);
router.patch('/cities/:cityId', adminController.manageCities);

router.get('/catalogue', adminController.manageGlobalCatalogue);
router.post('/catalogue', adminController.manageGlobalCatalogue);

router.get('/coupons', adminController.manageCoupons);
router.post('/coupons', adminController.manageCoupons);

router.get('/config', adminController.getOrUpdatePlatformConfig);
router.patch(
  '/config',
  authorizeRole('SUPER_ADMIN'),
  adminController.getOrUpdatePlatformConfig
);

router.get('/staff', authorizeRole('SUPER_ADMIN'), adminController.manageAdminStaff);
router.post('/staff', authorizeRole('SUPER_ADMIN'), adminController.manageAdminStaff);

router.get(
  '/audit-fraud',
  authorizeRole('SUPER_ADMIN'),
  adminController.getAuditAndFraudAlerts
);

router.get(
  '/super/overview',
  authorizeRole('SUPER_ADMIN'),
  adminController.getOverview
);

module.exports = router;
