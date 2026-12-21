const express = require('express');
const { z } = require('zod');
const authController = require('../controllers/authController');
const { authenticate } = require('../middleware/authenticate');
const { validateRequest } = require('../middleware/validateRequest');
const { authLimiter } = require('../middleware/rateLimiter');
const { sellerDocumentUpload } = require('../middleware/upload');
const { parseSellerRegistrationForm } = require('../middleware/parseSellerRegistrationForm');

const router = express.Router();

const optionalPhone = z.preprocess(
  (v) => (typeof v === 'string' && !v.trim() ? undefined : v),
  z.string().min(8).optional()
);

const registerSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: optionalPhone,
  password: z.string().min(6),
  role: z.string().optional(),
  referralCode: z.string().optional(),
});

const registerSellerSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(8),
  password: z.string().min(6),
  storeName: z.string().min(2),
  storeCategory: z.string().optional(),
  address: z
    .object({
      shopNumber: z.string().optional(),
      houseNumber: z.string().optional(),
      street: z.string().optional(),
      area: z.string().optional(),
      landmark: z.string().optional(),
      line1: z.string().min(2).optional(),
      line2: z.string().optional(),
      city: z.string().min(2),
      state: z.string().optional(),
      pincode: z.string().regex(/^\d{6}$/),
    })
    .refine((address) => Boolean(address.line1 || address.street || address.shopNumber), 'Store street address is required'),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  documents: z.record(z.any()).optional(),
  bankDetails: z.record(z.any()).optional(),
});

const registerDeliverySchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(8),
  password: z.string().min(6),
  vehicleType: z.enum(['CYCLE', 'EV_SCOOTER', 'BIKE', 'MINI_VAN']).optional(),
  vehicleNumber: z.string().min(4).optional(),
  governmentIdType: z.enum(['AADHAAR', 'PAN', 'PASSPORT', 'VOTER_ID']).optional(),
  governmentIdNumber: z.string().optional(),
  drivingLicenceNumber: z.string().optional(),
  bankDetails: z.record(z.any()).optional(),
  lat: z.number().nullable().optional(),
  lng: z.number().nullable().optional(),
});

const loginSchema = z.object({
  identifier: z.string().optional(),
  email: z.string().optional(),
  password: z.string().min(1),
  portal: z.string().optional(),
});

router.post('/register', authLimiter, validateRequest(registerSchema), authController.register);
router.post('/register-seller', authLimiter, sellerDocumentUpload.fields([{ name: 'identityDocument', maxCount: 1 }, { name: 'businessDocument', maxCount: 1 }]), parseSellerRegistrationForm, validateRequest(registerSellerSchema), authController.registerSeller);
router.post('/register-delivery', authLimiter, validateRequest(registerDeliverySchema), authController.registerDelivery);
router.post('/login', authLimiter, validateRequest(loginSchema), authController.login);
router.post('/refresh', authController.refresh);
router.post('/logout', authController.logout);
router.post('/forgot-password', authLimiter, authController.forgotPassword);
router.post('/reset-password', authLimiter, authController.resetPassword);
router.get('/me', authenticate, authController.getMe);
router.get('/sessions', authenticate, authController.getActiveSessions);
router.post('/sessions/revoke-all', authenticate, authController.revokeAllSessions);
router.get('/privacy/export', authenticate, authController.exportMyData);

module.exports = router;
