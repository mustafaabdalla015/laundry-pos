const { pool } = require('../config/database');

/**
 * List / search customers with debt and order metrics
 */
async function listCustomers(req, res, next) {
    try {
        const { search, limit = 50, offset = 0 } = req.query;
        let whereClause = '';
        const params = [];

        if (search && search.trim()) {
            params.push(`%${search.trim()}%`);
            whereClause = `WHERE (c.name ILIKE $1 OR c.phone ILIKE $1)`;
        }

        const query = `
            SELECT 
                c.*,
                COUNT(o.id)::int as total_orders,
                COALESCE(SUM(o.total_amount), 0.00)::numeric(10,2) as total_spent,
                COALESCE(SUM(o.remaining_balance), 0.00)::numeric(10,2) as total_unpaid_balance
            FROM laundry_pos.customers c
            LEFT JOIN laundry_pos.orders o ON o.customer_id = c.id AND o.status != 'cancelled'
            ${whereClause}
            GROUP BY c.id
            ORDER BY c.updated_at DESC
            LIMIT $${params.length + 1} OFFSET $${params.length + 2}
        `;

        params.push(parseInt(limit, 10));
        params.push(parseInt(offset, 10));

        const { rows } = await pool.query(query, params);
        res.json({ success: true, customers: rows });
    } catch (error) {
        next(error);
    }
}

/**
 * Get customer by ID with recent orders
 */
async function getCustomer(req, res, next) {
    try {
        const { id } = req.params;

        const { rows: customerRows } = await pool.query(
            'SELECT * FROM laundry_pos.customers WHERE id = $1',
            [id]
        );

        if (customerRows.length === 0) {
            return res.status(404).json({ success: false, message: 'العميل غير موجود.' });
        }

        const customer = customerRows[0];

        // Fetch recent orders
        const { rows: recentOrders } = await pool.query(`
            SELECT id, order_number, status, total_amount, paid_amount, remaining_balance, payment_status, created_at, expected_delivery_date
            FROM laundry_pos.orders
            WHERE customer_id = $1
            ORDER BY created_at DESC
            LIMIT 10
        `, [id]);

        res.json({
            success: true,
            customer,
            recent_orders: recentOrders
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Create a new customer
 */
async function createCustomer(req, res, next) {
    try {
        const { name, phone, address, notes } = req.body;

        if (!name || !phone) {
            return res.status(400).json({
                success: false,
                message: 'يرجى إدخال اسم العميل ورقم هاتفه.'
            });
        }

        // Clean phone number
        const cleanPhone = phone.trim().replace(/\s+/g, '');

        const { rows } = await pool.query(`
            INSERT INTO laundry_pos.customers (name, phone, address, notes)
            VALUES ($1, $2, $3, $4)
            RETURNING *
        `, [
            name.trim(),
            cleanPhone,
            (address || '').trim(),
            (notes || '').trim()
        ]);

        res.status(201).json({
            success: true,
            message: 'تم إضافة العميل بنجاح.',
            customer: rows[0]
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Update customer profile
 */
async function updateCustomer(req, res, next) {
    try {
        const { id } = req.params;
        const { name, phone, address, notes } = req.body;

        if (!name || !phone) {
            return res.status(400).json({
                success: false,
                message: 'يرجى إدخال اسم العميل ورقم هاتفه.'
            });
        }

        const cleanPhone = phone.trim().replace(/\s+/g, '');

        const { rows } = await pool.query(`
            UPDATE laundry_pos.customers
            SET 
                name = $1,
                phone = $2,
                address = $3,
                notes = $4,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = $5
            RETURNING *
        `, [
            name.trim(),
            cleanPhone,
            (address || '').trim(),
            (notes || '').trim(),
            id
        ]);

        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: 'العميل غير موجود.' });
        }

        res.json({
            success: true,
            message: 'تم تحديث بيانات العميل بنجاح.',
            customer: rows[0]
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    listCustomers,
    getCustomer,
    createCustomer,
    updateCustomer,
};
