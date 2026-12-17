const express = require('express');
const productController = require('../controllers/productController');
const { authenticate } = require('../middleware/authenticate');
const { authorizeRole } = require('../middleware/authorizeRole');
const { validateStore } = require('../middleware/validateStore');
const { upload } = require('../middleware/upload');

const router = express.Router();

router.use(authenticate);
router.get('/global-master', productController.getGlobalMasterCatalogue);
router.get('/', authorizeRole('SELLER', 'SELLER_STAFF', 'ADMIN'), validateStore(), productController.getSellerProducts);
router.post('/', authorizeRole('SELLER', 'ADMIN'), validateStore({ requireActive: true }), upload.array('images', 5), productController.createProduct);
router.post('/bulk-import', authorizeRole('SELLER', 'ADMIN'), validateStore({ requireActive: true }), productController.bulkImportProducts);
router.patch('/:id', authorizeRole('SELLER', 'ADMIN'), validateStore({ requireActive: true }), productController.updateProduct);
router.delete('/:id', authorizeRole('SELLER', 'ADMIN'), validateStore({ requireActive: true }), productController.deleteProduct);

module.exports = router;
