const express = require('express');
const router = express.Router();
const reportController = require('../controllers/reportController');
const { requireAuth } = require('../middleware/auth');

router.get('/dashboard', requireAuth, reportController.getDashboardSummary);
router.get('/financial', requireAuth, reportController.getFinancialReport);
router.get('/overdue', requireAuth, reportController.getOverdueOrders);

module.exports = router;
