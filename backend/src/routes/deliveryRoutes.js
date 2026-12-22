const express = require('express');
const deliveryController = require('../controllers/deliveryController');
const { authenticate } = require('../middleware/authenticate');
const { authorizeRole } = require('../middleware/authorizeRole');
const { validateDeliveryPartner } = require('../middleware/validateDeliveryPartner');
const { deliveryDocumentUpload } = require('../middleware/upload');

const router = express.Router();

router.use(authenticate);
router.post('/register', deliveryController.registerDeliveryPartner);
router.post('/documents', authorizeRole('DELIVERY_PARTNER'), validateDeliveryPartner(), deliveryDocumentUpload.fields([
  { name: 'governmentId', maxCount: 1 },
  { name: 'drivingLicence', maxCount: 1 },
  { name: 'vehicleRegistration', maxCount: 1 },
  { name: 'vehicleInsurance', maxCount: 1 },
]), deliveryController.submitDeliveryDocuments);
router.get('/documents/:documentType', authorizeRole('DELIVERY_PARTNER'), validateDeliveryPartner(), deliveryController.getDeliveryDocument);
router.get('/dashboard', authorizeRole('DELIVERY_PARTNER', 'ADMIN'), deliveryController.getDeliveryDashboard);
router.get('/status', authorizeRole('DELIVERY_PARTNER', 'ADMIN'), deliveryController.getDeliveryStatus);
router.get('/history', authorizeRole('DELIVERY_PARTNER'), validateDeliveryPartner(), deliveryController.getDeliveryHistory);
router.post('/heartbeat', authorizeRole('DELIVERY_PARTNER', 'ADMIN'), validateDeliveryPartner(), deliveryController.toggleOnlineAndHeartbeat);
router.post('/availability', authorizeRole('DELIVERY_PARTNER', 'ADMIN'), validateDeliveryPartner(), deliveryController.toggleOnlineAndHeartbeat);
router.patch('/availability', authorizeRole('DELIVERY_PARTNER', 'ADMIN'), validateDeliveryPartner(), deliveryController.toggleOnlineAndHeartbeat);
router.post('/location', authorizeRole('DELIVERY_PARTNER', 'ADMIN'), validateDeliveryPartner(), deliveryController.updateDeliveryLocation);
router.patch('/location', authorizeRole('DELIVERY_PARTNER', 'ADMIN'), validateDeliveryPartner(), deliveryController.updateDeliveryLocation);
router.get('/mapbox/reverse', authorizeRole('DELIVERY_PARTNER', 'ADMIN'), deliveryController.getMapboxReverseGeocode);
router.get('/mapbox/route', authorizeRole('DELIVERY_PARTNER', 'ADMIN'), deliveryController.getMapboxRoute);
router.post('/assignments/:assignmentId/ack', authorizeRole('DELIVERY_PARTNER', 'ADMIN'), validateDeliveryPartner(), deliveryController.ackAssignmentReceipt);
router.post('/assignments/:assignmentId/respond', authorizeRole('DELIVERY_PARTNER', 'ADMIN'), validateDeliveryPartner({ requireActive: true }), deliveryController.respondAssignment);
router.post('/orders/:orderId/arrived', authorizeRole('DELIVERY_PARTNER'), validateDeliveryPartner({ requireActive: true }), deliveryController.markArrivedAtStore);
router.post('/orders/:orderId/pickup', authorizeRole('DELIVERY_PARTNER'), validateDeliveryPartner({ requireActive: true }), deliveryController.verifyPickup);
router.post('/orders/:orderId/deliver', authorizeRole('DELIVERY_PARTNER'), validateDeliveryPartner({ requireActive: true }), deliveryController.confirmDelivery);
router.post('/orders/:orderId/issue', authorizeRole('DELIVERY_PARTNER'), validateDeliveryPartner(), deliveryController.reportDeliveryIssue);

module.exports = router;
