const express = require('express');
const quickCommerceController = require('../controllers/quickCommerceController');

const router = express.Router();

router.get('/categories', quickCommerceController.getCategories);
router.get('/zones', quickCommerceController.getServiceableZones);
router.get('/stores/nearby', quickCommerceController.getNearbyStores);
router.get('/products', quickCommerceController.getProducts);
router.get('/products/:id', quickCommerceController.getProductDetails);

module.exports = router;
