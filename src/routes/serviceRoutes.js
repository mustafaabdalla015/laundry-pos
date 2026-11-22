const express = require('express');
const router = express.Router();
const serviceController = require('../controllers/serviceController');
const { requireAuth, requireAdmin } = require('../middleware/auth');

// Listing services and categories
router.get('/', requireAuth, serviceController.listServices);
router.get('/categories', requireAuth, serviceController.getCategories);

// Admin-only management
router.post('/', requireAuth, requireAdmin, serviceController.createService);
router.put('/:id', requireAuth, requireAdmin, serviceController.updateService);
router.patch('/:id/toggle', requireAuth, requireAdmin, serviceController.toggleService);
router.delete('/:id', requireAuth, requireAdmin, serviceController.deleteService);

module.exports = router;
