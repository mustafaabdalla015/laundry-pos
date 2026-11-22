const express = require('express');
const router = express.Router();
const customerController = require('../controllers/customerController');
const { requireAuth } = require('../middleware/auth');

router.get('/', requireAuth, customerController.listCustomers);
router.get('/:id', requireAuth, customerController.getCustomer);
router.post('/', requireAuth, customerController.createCustomer);
router.put('/:id', requireAuth, customerController.updateCustomer);

module.exports = router;
