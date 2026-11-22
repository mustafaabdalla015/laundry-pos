const express = require('express');
const router = express.Router();
const shopController = require('../controllers/shopController');
const { requireAuth, requireAdmin } = require('../middleware/auth');

// Any authenticated staff can read shop settings for receipts & currency
router.get('/settings', requireAuth, shopController.getSettings);

// Public settings route for receipt printing & branding if accessed directly
router.get('/public-settings', shopController.getSettings);

// Admin only can update shop settings
router.put('/settings', requireAuth, requireAdmin, shopController.updateSettings);

module.exports = router;
