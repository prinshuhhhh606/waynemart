const express = require('express');
const supportController = require('../controllers/supportController');
const { authenticate } = require('../middleware/authenticate');

const router = express.Router();

router.use(authenticate);
router.post('/tickets', supportController.createTicket);
router.get('/tickets', supportController.listTickets);
router.post('/tickets/:id/reply', supportController.replyToTicket);

module.exports = router;
