const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { requireAuth, requireAdmin } = require('../middleware/auth');

router.post('/login', authController.login);
router.post('/logout', authController.logout);
router.get('/me', requireAuth, authController.getMe);

// Admin-only staff management
router.get('/staff', requireAuth, requireAdmin, authController.listStaff);
router.post('/staff', requireAuth, requireAdmin, authController.createStaff);
router.patch('/staff/:id/toggle', requireAuth, requireAdmin, authController.toggleStaffStatus);
router.delete('/staff/:id', requireAuth, requireAdmin, authController.deleteStaff);

module.exports = router;
