const express = require('express');
const router = express.Router();
const orderController = require('../controllers/orderController');
const { requireAuth, requireAdmin } = require('../middleware/auth');

router.post('/', requireAuth, orderController.createOrder);
router.get('/', requireAuth, orderController.listOrders);
router.get('/lookup', requireAuth, orderController.lookupOrder);
router.get('/board', requireAuth, orderController.getWorkflowBoard);
router.get('/:id', requireAuth, orderController.getOrder);
router.get('/:id/receipt', requireAuth, orderController.getReceiptData);
router.patch('/:id/status', requireAuth, orderController.updateOrderStatus);
router.post('/:id/settle-pickup', requireAuth, orderController.settlePickup);

// Admin-only order deletion
router.delete('/:id', requireAuth, requireAdmin, orderController.deleteOrder);

module.exports = router;
