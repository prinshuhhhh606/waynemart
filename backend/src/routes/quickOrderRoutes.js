const express = require('express');
const { z } = require('zod');
const quickOrderController = require('../controllers/quickOrderController');
const { authenticate } = require('../middleware/authenticate');
const { validateRequest } = require('../middleware/validateRequest');

const optionalObjectId = z.preprocess(
  (v) => (typeof v === 'string' && !v.trim() ? undefined : v),
  z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid delivery address ID').optional()
);

const optionalCheckoutGps = z.preprocess(
  (v) =>
    v && typeof v === 'object' && v.lat !== null && v.lat !== undefined && v.lng !== null && v.lng !== undefined
      ? v
      : undefined,
  z
    .object({
      lat: z.coerce.number().min(-90).max(90),
      lng: z.coerce.number().min(-180).max(180),
    })
    .optional()
);

const optionalCleanString = (maxLen) =>
  z.preprocess(
    (v) => (v === null || v === undefined ? undefined : String(v)),
    z.string().trim().max(maxLen).optional()
  );

const checkoutSchema = z.object({
  addressId: optionalObjectId,
  address: z.record(z.any()).optional(),
  checkoutGps: optionalCheckoutGps,
  paymentMethod: z.enum(['RAZORPAY', 'UPI', 'CARD', 'NETBANKING', 'COD', 'WALLET']).optional(),
  idempotencyKey: optionalCleanString(120),
  deliveryType: z.enum(['EXPRESS', 'SCHEDULED']).optional(),
  scheduledSlot: optionalCleanString(80),
  contactlessDelivery: z.boolean().optional(),
  deliveryInstructions: optionalCleanString(300),
  couponCode: optionalCleanString(40),
  useWalletBalance: z.boolean().optional(),
  subscriptionFrequency: z.enum(['NONE', 'DAILY', 'WEEKLY', 'MONTHLY']).optional(),
  preferredVehicleType: z.enum(['ANY', 'CYCLE', 'EV_SCOOTER', 'BIKE', 'MINI_VAN']).optional(),
});

const router = express.Router();

router.use(authenticate);
router.post('/checkout', validateRequest(checkoutSchema), quickOrderController.checkout);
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
