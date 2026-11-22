const express = require('express');
const router = express.Router();
const expenseController = require('../controllers/expenseController');
const { requireAuth, requireAdmin } = require('../middleware/auth');

router.get('/', requireAuth, expenseController.listExpenses);
router.get('/categories', requireAuth, expenseController.getCategories);
router.post('/', requireAuth, expenseController.createExpense);
router.delete('/:id', requireAuth, requireAdmin, expenseController.deleteExpense);

module.exports = router;
