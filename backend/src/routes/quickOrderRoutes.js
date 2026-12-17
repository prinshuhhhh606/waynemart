const express = require('express');
const quickOrderController = require('../controllers/quickOrderController');
const { authenticate } = require('../middleware/authenticate');

const router = express.Router();

router.use(authenticate);
router.post('/checkout', quickOrderController.checkout);
router.get('/', quickOrderController.getMyOrders);
router.get('/:id', quickOrderController.getOrderById);
router.get('/:id/tracking', quickOrderController.getOrderTracking);
router.post('/:id/resend-otp', quickOrderController.resendDeliveryOtp);
router.post('/:id/cancel', quickOrderController.cancelOrder);
router.post('/:id/reorder', quickOrderController.reorder);
router.post('/:id/ratings', quickOrderController.submitRatings);
router.post('/:id/substitution', quickOrderController.approveSubstitution);
router.get('/:id/invoice', quickOrderController.downloadInvoiceHtml);

module.exports = router;
