const express = require('express');
const { z } = require('zod');
const cartController = require('../controllers/cartController');
const { authenticate } = require('../middleware/authenticate');
const { validateRequest } = require('../middleware/validateRequest');

const router = express.Router();

router.use(authenticate);
router.get('/', cartController.getCart);
router.post(
  '/items',
  validateRequest(
    z.object({
      productId: z.string().min(10),
      quantity: z.number().int().min(1).max(50).optional(),
      variantLabel: z.string().optional(),
      allowSubstitution: z.boolean().optional(),
    })
  ),
  cartController.addToCart
);
router.patch(
  '/items',
  validateRequest(
    z.object({
      productId: z.string().min(10),
      quantity: z.number().int().min(0).max(50),
      variantLabel: z.string().optional(),
    })
  ),
  cartController.updateCartItemQuantity
);
router.patch('/preferences', cartController.updateCartPreferences);
router.delete('/', cartController.clearCart);

module.exports = router;
