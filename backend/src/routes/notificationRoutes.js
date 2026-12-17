const express = require('express');
const notificationController = require('../controllers/notificationController');
const { authenticate } = require('../middleware/authenticate');

const router = express.Router();

router.use(authenticate);
router.get('/', notificationController.getMyNotifications);
router.patch('/:id/read', notificationController.markAsRead);
router.patch('/preferences', notificationController.updatePreferences);

module.exports = router;
