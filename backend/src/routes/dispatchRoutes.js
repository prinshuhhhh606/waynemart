const express = require('express');
const dispatchController = require('../controllers/dispatchController');
const { authenticate } = require('../middleware/authenticate');
const { authorizeRole } = require('../middleware/authorizeRole');

const router = express.Router();

router.use(authenticate, authorizeRole('ADMIN', 'OPS_ADMIN', 'DELIVERY_ADMIN'));
router.get('/monitor', dispatchController.getDispatchMonitor);
router.post('/orders/:orderId/auto', dispatchController.triggerAutoDispatch);
router.post('/orders/:orderId/manual-assign', dispatchController.manualAssign);

module.exports = router;
