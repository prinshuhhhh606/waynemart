const express = require('express');
const customerController = require('../controllers/customerController');
const { authenticate } = require('../middleware/authenticate');
const { upload } = require('../middleware/upload');

const router = express.Router();

router.use(authenticate);
router.patch('/profile', upload.single('avatar'), customerController.updateProfile);
router.patch('/password', customerController.changePassword);
router.post('/addresses', customerController.addAddress);
router.patch('/addresses/:addressId', customerController.editAddress);
router.patch('/addresses/:addressId/default', customerController.setDefaultAddress);
router.delete('/addresses/:addressId', customerController.deleteAddress);
router.get('/wishlist', customerController.getWishlist);
router.post('/wishlist/:productId', customerController.toggleWishlist);
router.get('/wallet-loyalty', customerController.getWalletAndLoyalty);
router.post('/wallet/topup', customerController.topUpWallet);
router.post('/loyalty/redeem', customerController.redeemLoyaltyPoints);
router.post('/membership/subscribe', customerController.subscribeMembership);
router.get('/recommendations', customerController.getRecommendations);

module.exports = router;
