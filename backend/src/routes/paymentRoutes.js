const express = require('express');
const paymentController = require('../controllers/paymentController');
const { authenticate } = require('../middleware/authenticate');
const { authorizeRole } = require('../middleware/authorizeRole');
const { requireSellerApproved } = require('../middleware/requireSellerApproved');

const router = express.Router();

// Razorpay server-to-server webhook (verified via HMAC signature inside controller)
router.post('/webhook/razorpay', paymentController.razorpayWebhook);

router.use(authenticate);
router.post('/verify', paymentController.verifyPayment);
router.get('/ledger', authorizeRole('ADMIN', 'FINANCE_ADMIN'), paymentController.getFinancialLedger);
router.get('/settlements', authorizeRole('ADMIN', 'FINANCE_ADMIN', 'SELLER', 'DELIVERY_PARTNER'), requireSellerApproved, paymentController.listSettlements);
router.post('/settlements/generate', authorizeRole('ADMIN', 'FINANCE_ADMIN'), paymentController.generateSettlementBatch);
router.post('/settlements/:id/approve', authorizeRole('ADMIN', 'FINANCE_ADMIN'), paymentController.approveAndPaySettlement);
router.post('/refunds', authorizeRole('ADMIN', 'FINANCE_ADMIN', 'SUPPORT_ADMIN'), paymentController.adminInitiateRefund);

module.exports = router;
