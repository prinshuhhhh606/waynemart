const express = require('express');
const inventoryController = require('../controllers/inventoryController');
const { authenticate } = require('../middleware/authenticate');
const { authorizeRole } = require('../middleware/authorizeRole');
const { validateStore } = require('../middleware/validateStore');
const { requireSellerApproved } = require('../middleware/requireSellerApproved');

const router = express.Router();

router.use(authenticate, authorizeRole('SELLER', 'SELLER_STAFF', 'ADMIN'), requireSellerApproved);
router.get('/', validateStore(), inventoryController.getStoreInventory);
router.post('/adjust', validateStore({ requireActive: true }), inventoryController.updateStock);
router.get('/forecast', validateStore(), inventoryController.getInventoryForecast);
router.get('/warehouses', validateStore(), inventoryController.getWarehouses);
router.post('/warehouses', validateStore({ requireActive: true }), inventoryController.createWarehouse);
router.post('/warehouses/:warehouseId/grn', validateStore({ requireActive: true }), inventoryController.recordWarehouseGrn);
router.post('/transfer', inventoryController.transferBranchStock);

module.exports = router;
