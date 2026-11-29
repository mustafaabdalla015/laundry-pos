const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/database');
const { JWT_SECRET, COOKIE_NAME } = require('../middleware/auth');

/**
 * Staff Login (Admin or Cashier)
 */
async function login(req, res, next) {
    try {
        const { username, password } = req.body;

        if (!username || !password) {
            return res.status(400).json({
                success: false,
                message: 'يرجى إدخال اسم المستخدم وكلمة المرور.'
            });
        }

        const { rows } = await pool.query(
            'SELECT * FROM laundry_pos.users WHERE username = $1',
            [username.trim().toLowerCase()]
        );

        if (rows.length === 0) {
            return res.status(401).json({
                success: false,
                message: 'اسم المستخدم أو كلمة المرور غير صحيحة.'
            });
        }

        const user = rows[0];

        if (!user.is_active) {
            return res.status(403).json({
                success: false,
                message: 'هذا الحساب معطل حالياً. يرجى التواصل مع إدارة المغسلة.'
            });
        }

        const isMatch = await bcrypt.compare(password, user.password_hash);
        if (!isMatch) {
            return res.status(401).json({
                success: false,
                message: 'اسم المستخدم أو كلمة المرور غير صحيحة.'
            });
        }

        // Generate JWT
        const token = jwt.sign(
            { id: user.id, username: user.username, role: user.role },
            JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
        );

        // Set secure HTTP-only cookie
        res.cookie(COOKIE_NAME, token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
        });

        res.json({
            success: true,
            message: 'تم تسجيل الدخول بنجاح.',
            token,
            user: {
                id: user.id,
                username: user.username,
                full_name: user.full_name,
                role: user.role
            }
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Logout
 */
function logout(req, res) {
    res.clearCookie(COOKIE_NAME);
    res.json({
        success: true,
        message: 'تم تسجيل الخروج بنجاح.'
    });
}

/**
 * Get current authenticated user
 */
function getMe(req, res) {
    res.json({
        success: true,
        user: req.user
    });
}

/**
 * Admin: List staff users
 */
async function listStaff(req, res, next) {
    try {
        const { rows } = await pool.query(
            'SELECT id, username, full_name, role, is_active, created_at FROM laundry_pos.users ORDER BY id ASC'
        );
        res.json({ success: true, staff: rows });
    } catch (error) {
        next(error);
    }
}

/**
 * Admin: Create new staff user
 */
async function createStaff(req, res, next) {
    try {
        const { username, password, full_name, role } = req.body;

        if (!username || !password || !full_name) {
            return res.status(400).json({
                success: false,
                message: 'يرجى إكمال جميع الحقول المطلوبة (اسم المستخدم، كلمة المرور، الاسم الكامل).'
            });
        }

        const validRole = role === 'admin' ? 'admin' : 'cashier';
        const passwordHash = await bcrypt.hash(password, 10);

        const { rows } = await pool.query(
            `INSERT INTO laundry_pos.users (username, password_hash, full_name, role, is_active)
             VALUES ($1, $2, $3, $4, true)
             RETURNING id, username, full_name, role, is_active, created_at`,
            [username.trim().toLowerCase(), passwordHash, full_name.trim(), validRole]
        );

        res.status(201).json({
            success: true,
            message: 'تم إنشاء حساب الموظف بنجاح.',
            staff: rows[0]
        });
    } catch (error) {
        if (error.code === '23505') {
            return res.status(400).json({
                success: false,
                message: 'اسم المستخدم مسجل مسبقاً. يرجى اختيار اسم مستخدم آخر.'
            });
        }
        next(error);
    }
}

/**
 * Admin: Delete a staff user permanently
 */
async function deleteStaff(req, res, next) {
    try {
        const { id } = req.params;
        const userId = parseInt(id, 10);

        // Cannot delete yourself
        if (userId === req.user.id) {
            return res.status(400).json({
                success: false,
                message: 'لا يمكنك حذف حسابك الشخصي.'
            });
        }

        // Check the user exists
        const { rows: existing } = await pool.query('SELECT id, username FROM laundry_pos.users WHERE id = $1', [userId]);
        if (existing.length === 0) {
            return res.status(404).json({ success: false, message: 'الموظف غير موجود.' });
        }

        // Nullify created_by references in orders/payments/expenses to preserve records
        await pool.query('UPDATE laundry_pos.orders SET created_by = NULL WHERE created_by = $1', [userId]);
        await pool.query('UPDATE laundry_pos.payments SET created_by = NULL WHERE created_by = $1', [userId]);
        await pool.query('UPDATE laundry_pos.expenses SET created_by = NULL WHERE created_by = $1', [userId]);
        await pool.query('UPDATE laundry_pos.order_status_history SET changed_by = NULL WHERE changed_by = $1', [userId]);

        await pool.query('DELETE FROM laundry_pos.users WHERE id = $1', [userId]);

        res.json({
            success: true,
            message: `تم حذف الموظف "${existing[0].username}" بنجاح.`
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Admin: Toggle staff active state
 */
async function toggleStaffStatus(req, res, next) {
    try {
        const { id } = req.params;
        
        // Prevent disabling oneself
        if (parseInt(id, 10) === req.user.id) {
            return res.status(400).json({
                success: false,
                message: 'لا يمكنك تعطيل حسابك الشخصي الحالي.'
            });
        }

        const { rows } = await pool.query(
            `UPDATE laundry_pos.users SET is_active = NOT is_active, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING id, username, full_name, role, is_active`,
            [id]
        );

        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: 'الموظف غير موجود.' });
        }

        res.json({
            success: true,
            message: rows[0].is_active ? 'تم تفعيل حساب الموظف.' : 'تم تعطيل حساب الموظف.',
            staff: rows[0]
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    login,
    logout,
    getMe,
    listStaff,
    createStaff,
    toggleStaffStatus,
    deleteStaff,
};
