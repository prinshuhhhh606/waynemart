const express = require('express');
const productController = require('../controllers/productController');
const { authenticate } = require('../middleware/authenticate');
const { authorizeRole } = require('../middleware/authorizeRole');
const { validateStore } = require('../middleware/validateStore');
const { upload } = require('../middleware/upload');
const { requireSellerApproved } = require('../middleware/requireSellerApproved');

const router = express.Router();

router.use(authenticate);
router.get('/global-master', productController.getGlobalMasterCatalogue);
router.get('/', authorizeRole('SELLER', 'SELLER_STAFF', 'ADMIN'), requireSellerApproved, validateStore(), productController.getSellerProducts);
// Approved sellers can prepare and submit listings while their store awaits activation.
// The storefront still hides these listings until the store itself becomes ACTIVE.
router.post('/', authorizeRole('SELLER', 'ADMIN'), requireSellerApproved, validateStore({ allowedStatuses: ['ACTIVE', 'PENDING_APPROVAL'] }), upload.array('images', 5), productController.createProduct);
router.post('/bulk-import', authorizeRole('SELLER', 'ADMIN'), requireSellerApproved, validateStore({ requireActive: true }), productController.bulkImportProducts);
router.patch('/:id', authorizeRole('SELLER', 'ADMIN'), requireSellerApproved, validateStore({ requireActive: true }), productController.updateProduct);
router.delete('/:id', authorizeRole('SELLER', 'ADMIN'), requireSellerApproved, validateStore({ requireActive: true }), productController.deleteProduct);

module.exports = router;
