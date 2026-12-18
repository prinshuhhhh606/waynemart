const express = require('express');
const deliveryController = require('../controllers/deliveryController');
const { authenticate } = require('../middleware/authenticate');
const { authorizeRole } = require('../middleware/authorizeRole');
const { validateDeliveryPartner } = require('../middleware/validateDeliveryPartner');

const router = express.Router();

router.use(authenticate);
router.post('/register', deliveryController.registerDeliveryPartner);
router.get('/dashboard', authorizeRole('DELIVERY_PARTNER', 'ADMIN'), validateDeliveryPartner(), deliveryController.getDeliveryDashboard);
router.post('/heartbeat', authorizeRole('DELIVERY_PARTNER', 'ADMIN'), validateDeliveryPartner(), deliveryController.toggleOnlineAndHeartbeat);
router.post('/assignments/:assignmentId/respond', authorizeRole('DELIVERY_PARTNER'), validateDeliveryPartner({ requireActive: true }), deliveryController.respondAssignment);
router.post('/orders/:orderId/arrived', authorizeRole('DELIVERY_PARTNER'), validateDeliveryPartner({ requireActive: true }), deliveryController.markArrivedAtStore);
router.post('/orders/:orderId/pickup', authorizeRole('DELIVERY_PARTNER'), validateDeliveryPartner({ requireActive: true }), deliveryController.verifyPickup);
router.post('/orders/:orderId/deliver', authorizeRole('DELIVERY_PARTNER'), validateDeliveryPartner({ requireActive: true }), deliveryController.confirmDelivery);
router.post('/orders/:orderId/issue', authorizeRole('DELIVERY_PARTNER'), validateDeliveryPartner(), deliveryController.reportDeliveryIssue);

module.exports = router;
