const { pool } = require('../config/database');

/**
 * List services with optional category or active filters
 */
async function listServices(req, res, next) {
    try {
        const { active_only, category, search } = req.query;
        let query = 'SELECT * FROM laundry_pos.services_catalog WHERE 1=1';
        const params = [];

        if (active_only === 'true') {
            query += ' AND is_active = true';
        }

        if (category) {
            params.push(category);
            query += ` AND category = $${params.length}`;
        }

        if (search) {
            params.push(`%${search.trim()}%`);
            query += ` AND (name ILIKE $${params.length} OR service_type ILIKE $${params.length})`;
        }

        query += ' ORDER BY sort_order ASC, id ASC';

        const { rows } = await pool.query(query, params);
        res.json({ success: true, services: rows });
    } catch (error) {
        next(error);
    }
}

/**
 * Get distinct categories
 */
async function getCategories(req, res, next) {
    try {
        const { rows } = await pool.query(
            'SELECT DISTINCT category FROM laundry_pos.services_catalog ORDER BY category ASC'
        );
        const categories = rows.map(r => r.category);
        res.json({ success: true, categories });
    } catch (error) {
        next(error);
    }
}

/**
 * Create a new service in catalog (Admin only)
 */
async function createService(req, res, next) {
    try {
        const { name, category, service_type, price, sort_order } = req.body;

        if (!name || price === undefined || price === null || price === '') {
            return res.status(400).json({
                success: false,
                message: 'يرجى إدخال اسم الخدمة وسعرها الافتراضي.'
            });
        }

        const parsedPrice = parseFloat(price);
        if (isNaN(parsedPrice) || parsedPrice < 0) {
            return res.status(400).json({
                success: false,
                message: 'يجب أن يكون السعر رقماً موجباً.'
            });
        }

        const { rows } = await pool.query(`
            INSERT INTO laundry_pos.services_catalog (name, category, service_type, price, sort_order, is_active)
            VALUES ($1, $2, $3, $4, $5, true)
            RETURNING *
        `, [
            name.trim(),
            (category || 'عام').trim(),
            (service_type || 'غسيل وكي').trim(),
            parsedPrice,
            parseInt(sort_order, 10) || 0
        ]);

        res.status(201).json({
            success: true,
            message: 'تم إضافة الخدمة الجديدة إلى الدليل بنجاح.',
            service: rows[0]
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Update service details (Admin only)
 */
async function updateService(req, res, next) {
    try {
        const { id } = req.params;
        const { name, category, service_type, price, sort_order } = req.body;

        if (!name || price === undefined || price === null) {
            return res.status(400).json({
                success: false,
                message: 'يرجى إدخال اسم الخدمة والسعر.'
            });
        }

        const parsedPrice = parseFloat(price);
        if (isNaN(parsedPrice) || parsedPrice < 0) {
            return res.status(400).json({
                success: false,
                message: 'يجب أن يكون السعر رقماً موجباً.'
            });
        }

        const { rows } = await pool.query(`
            UPDATE laundry_pos.services_catalog
            SET 
                name = $1,
                category = $2,
                service_type = $3,
                price = $4,
                sort_order = $5,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = $6
            RETURNING *
        `, [
            name.trim(),
            (category || 'عام').trim(),
            (service_type || 'غسيل وكي').trim(),
            parsedPrice,
            parseInt(sort_order, 10) || 0,
            id
        ]);

        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: 'الخدمة غير موجودة.' });
        }

        res.json({
            success: true,
            message: 'تم تحديث بيانات الخدمة بنجاح.',
            service: rows[0]
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Toggle active state (Soft Delete / Reactivate - Admin only)
 */
async function toggleService(req, res, next) {
    try {
        const { id } = req.params;
        const { rows } = await pool.query(`
            UPDATE laundry_pos.services_catalog
            SET is_active = NOT is_active, updated_at = CURRENT_TIMESTAMP
            WHERE id = $1
            RETURNING *
        `, [id]);

        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: 'الخدمة غير موجودة.' });
        }

        const service = rows[0];
        res.json({
            success: true,
            message: service.is_active ? 'تم تفعيل الخدمة وإتاحتها في نقطة البيع.' : 'تم تعطيل الخدمة وحجبها عن نقطة البيع مع الحفاظ على سجل الطلبات السابقة.',
            service
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Deactivate service (Soft Delete - Admin only)
 */
async function deleteService(req, res, next) {
    try {
        const { id } = req.params;
        const { rows } = await pool.query(`
            UPDATE laundry_pos.services_catalog
            SET is_active = false, updated_at = CURRENT_TIMESTAMP
            WHERE id = $1
            RETURNING *
        `, [id]);

        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: 'الخدمة غير موجودة.' });
        }

        res.json({
            success: true,
            message: 'تم تعطيل الخدمة بنجاح دون حذف سجلاتها السابقة.',
            service: rows[0]
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    listServices,
    getCategories,
    createService,
    updateService,
    toggleService,
    deleteService,
};
