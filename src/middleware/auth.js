const jwt = require('jsonwebtoken');
const { pool } = require('../config/database');

const JWT_SECRET = process.env.JWT_SECRET || 'laundry_pos_super_secret_jwt_key_2026_arab_rtl';
const COOKIE_NAME = process.env.COOKIE_NAME || 'laundry_pos_token';

/**
 * Authentication Middleware: Verify token from cookie or header
 */
async function requireAuth(req, res, next) {
    try {
        let token = req.cookies?.[COOKIE_NAME];

        if (!token && req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
            token = req.headers.authorization.split(' ')[1];
        }

        if (!token && req.query.token) {
            token = req.query.token;
        }

        if (!token) {
            return res.status(401).json({
                success: false,
                message: 'يرجى تسجيل الدخول للوصول إلى هذه الصفحة أو الخدمة.'
            });
        }

        const decoded = jwt.verify(token, JWT_SECRET);
        
        // Fetch active user from database
        const { rows } = await pool.query(
            'SELECT id, username, full_name, role, is_active FROM laundry_pos.users WHERE id = $1',
            [decoded.id]
        );

        if (rows.length === 0 || !rows[0].is_active) {
            return res.status(401).json({
                success: false,
                message: 'الحساب غير متاح أو تم تعطيله. يرجى مراجعة مدير النظام.'
            });
        }

        req.user = rows[0];
        next();
    } catch (error) {
        if (error.name === 'TokenExpiredError') {
            return res.status(401).json({
                success: false,
                message: 'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً.'
            });
        }
        return res.status(401).json({
            success: false,
            message: 'رمز التحقق غير صالح، يرجى تسجيل الدخول.'
        });
    }
}

/**
 * Role-based Authorization: Admin only
 */
function requireAdmin(req, res, next) {
    if (!req.user || req.user.role !== 'admin') {
        return res.status(403).json({
            success: false,
            message: 'عذراً، هذه العملية مخصصة لمدير النظام فقط.'
        });
    }
    next();
}

module.exports = {
    requireAuth,
    requireAdmin,
    JWT_SECRET,
    COOKIE_NAME,
};
