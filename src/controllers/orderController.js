const { pool, withTransaction } = require('../config/database');
const { createOrderTx, getOrderDetails } = require('../services/orderService');
const { STATUS_MAP, PAYMENT_STATUS_MAP, PAYMENT_METHOD_MAP } = require('../utils/helpers');

/**
 * Create a new order (POS)
 */
async function createOrder(req, res, next) {
    try {
        const order = await createOrderTx(req.body, req.user.id);
        res.status(201).json({
            success: true,
            message: `تم إنشاء الطلب رقم ${order.order_number} بنجاح.`,
            order
        });
    } catch (error) {
        next(error);
    }
}

/**
 * List orders with search and filters
 */
async function listOrders(req, res, next) {
    try {
        const {
            search,
            status,
            payment_status,
            from_date,
            to_date,
            limit = 50,
            offset = 0
        } = req.query;

        let query = `
            SELECT 
                o.*,
                c.name as customer_name,
                c.phone as customer_phone,
                u.full_name as creator_name
            FROM laundry_pos.orders o
            JOIN laundry_pos.customers c ON c.id = o.customer_id
            LEFT JOIN laundry_pos.users u ON u.id = o.created_by
            WHERE 1=1
        `;
        const params = [];

        if (search && search.trim()) {
            params.push(`%${search.trim()}%`);
            query += ` AND (o.order_number ILIKE $${params.length} OR c.name ILIKE $${params.length} OR c.phone ILIKE $${params.length})`;
        }

        if (status) {
            params.push(status);
            query += ` AND o.status = $${params.length}`;
        }

        if (payment_status) {
            params.push(payment_status);
            query += ` AND o.payment_status = $${params.length}`;
        }

        if (from_date) {
            params.push(from_date);
            query += ` AND o.created_at >= $${params.length}::timestamptz`;
        }

        if (to_date) {
            params.push(`${to_date} 23:59:59`);
            query += ` AND o.created_at <= $${params.length}::timestamptz`;
        }

        query += ` ORDER BY o.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
        params.push(parseInt(limit, 10));
        params.push(parseInt(offset, 10));

        const { rows } = await pool.query(query, params);

        const formattedOrders = rows.map(order => ({
            ...order,
            status_info: STATUS_MAP[order.status] || {},
            payment_status_info: PAYMENT_STATUS_MAP[order.payment_status] || {}
        }));

        res.json({
            success: true,
            orders: formattedOrders
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Get single order by ID
 */
async function getOrder(req, res, next) {
    try {
        const order = await getOrderDetails(req.params.id);
        if (!order) {
            return res.status(404).json({ success: false, message: 'الطلب غير موجود.' });
        }
        res.json({ success: true, order });
    } catch (error) {
        next(error);
    }
}

/**
 * Quick search order by order_number, barcode, or customer phone for pickup
 */
async function lookupOrder(req, res, next) {
    try {
        const { query } = req.query;
        if (!query || !query.trim()) {
            return res.status(400).json({ success: false, message: 'يرجى إدخال رقم الطلب أو رقم هاتف العميل.' });
        }

        const clean = query.trim();

        const sql = `
            SELECT o.id, o.order_number, o.status, o.payment_status, o.total_amount, o.paid_amount, o.remaining_balance, o.created_at, o.expected_delivery_date, c.name as customer_name, c.phone as customer_phone
            FROM laundry_pos.orders o
            JOIN laundry_pos.customers c ON c.id = o.customer_id
            WHERE o.order_number ILIKE $1 
               OR c.phone ILIKE $1
               OR c.name ILIKE $1
            ORDER BY o.created_at DESC
            LIMIT 10
        `;

        const { rows } = await pool.query(sql, [`%${clean}%`]);

        res.json({
            success: true,
            results: rows.map(r => ({
                ...r,
                status_info: STATUS_MAP[r.status] || {},
                payment_status_info: PAYMENT_STATUS_MAP[r.payment_status] || {}
            }))
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Get Receipt payload for thermal printer (80mm / 58mm)
 */
async function getReceiptData(req, res, next) {
    try {
        const order = await getOrderDetails(req.params.id);
        if (!order) {
            return res.status(404).json({ success: false, message: 'الطلب غير موجود.' });
        }

        const { rows: settingsRows } = await pool.query('SELECT * FROM laundry_pos.shop_settings WHERE id = 1');
        const shopSettings = settingsRows[0] || {};

        res.json({
            success: true,
            receipt: {
                shop: shopSettings,
                order
            }
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Update order stage (Workflow transition)
 */
async function updateOrderStatus(req, res, next) {
    try {
        const { id } = req.params;
        const { status, notes } = req.body;

        if (!status || !STATUS_MAP[status]) {
            return res.status(400).json({
                success: false,
                message: 'حالة الطلب المحددة غير صالحة.'
            });
        }

        const result = await withTransaction(async (client) => {
            const { rows: currentRows } = await client.query('SELECT * FROM laundry_pos.orders WHERE id = $1', [id]);
            if (currentRows.length === 0) {
                throw new Error('الطلب غير موجود.');
            }

            const current = currentRows[0];
            const oldStatus = current.status;

            let deliveredAt = current.delivered_at;
            if (status === 'delivered' && !deliveredAt) {
                deliveredAt = new Date();
            }

            const updateQuery = `
                UPDATE laundry_pos.orders
                SET 
                    status = $1,
                    delivered_at = $2,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = $3
                RETURNING *
            `;

            const { rows: updatedRows } = await client.query(updateQuery, [status, deliveredAt, id]);

            // Add to audit trail
            await client.query(`
                INSERT INTO laundry_pos.order_status_history (order_id, old_status, new_status, changed_by, notes)
                VALUES ($1, $2, $3, $4, $5)
            `, [
                id,
                oldStatus,
                status,
                req.user.id,
                notes || `تغيير الحالة من [${STATUS_MAP[oldStatus]?.label || oldStatus}] إلى [${STATUS_MAP[status]?.label || status}]`
            ]);

            return updatedRows[0];
        });

        res.json({
            success: true,
            message: `تم تحديث حالة الطلب إلى "${STATUS_MAP[status]?.label}".`,
            order: result
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Settle remaining balance at pickup and mark delivered
 */
async function settlePickup(req, res, next) {
    try {
        const { id } = req.params;
        const { amount, payment_method = 'cash', notes = '' } = req.body;

        const result = await withTransaction(async (client) => {
            const { rows: orderRows } = await client.query('SELECT * FROM laundry_pos.orders WHERE id = $1', [id]);
            if (orderRows.length === 0) {
                throw new Error('الطلب غير موجود.');
            }

            const order = orderRows[0];

            if (order.status === 'cancelled') {
                throw new Error('لا يمكن تسليم طلب ملغي.');
            }

            const currentRemaining = parseFloat(order.remaining_balance);
            const collectAmount = amount !== undefined && amount !== null && amount !== '' 
                ? parseFloat(amount) 
                : currentRemaining;

            if (isNaN(collectAmount) || collectAmount < 0) {
                throw new Error('المبلغ المحصل غير صالح.');
            }

            if (collectAmount > currentRemaining + 0.01) {
                throw new Error(`المبلغ المدخل (${collectAmount}) أكبر من الرصيد المتبقي على العميل (${currentRemaining}).`);
            }

            // Record payment if collection amount > 0
            if (collectAmount > 0) {
                await client.query(`
                    INSERT INTO laundry_pos.payments (order_id, amount, payment_method, payment_type, notes, created_by)
                    VALUES ($1, $2, $3, 'pickup_settlement', $4, $5)
                `, [
                    id,
                    collectAmount,
                    payment_method,
                    notes || 'تحصيل المتبقي عند استلام العميل للملابس',
                    req.user.id
                ]);
            }

            const newPaidAmount = parseFloat((parseFloat(order.paid_amount) + collectAmount).toFixed(2));
            const newRemaining = Math.max(0, parseFloat((parseFloat(order.total_amount) - newPaidAmount).toFixed(2)));
            const newPaymentStatus = newRemaining <= 0 ? 'paid' : (newPaidAmount > 0 ? 'partial' : 'unpaid');

            // Update order status to delivered
            const updateRes = await client.query(`
                UPDATE laundry_pos.orders
                SET 
                    paid_amount = $1,
                    remaining_balance = $2,
                    payment_status = $3,
                    status = 'delivered',
                    delivered_at = CURRENT_TIMESTAMP,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = $4
                RETURNING *
            `, [newPaidAmount, newRemaining, newPaymentStatus, id]);

            // Add history
            await client.query(`
                INSERT INTO laundry_pos.order_status_history (order_id, old_status, new_status, changed_by, notes)
                VALUES ($1, $2, 'delivered', $3, $4)
            `, [
                id,
                order.status,
                req.user.id,
                `تسليم الطلب للعميل ${collectAmount > 0 ? `وتحصيل مبلغ ${collectAmount} ${PAYMENT_METHOD_MAP[payment_method] || payment_method}` : '(خالص سابقاً)'}`
            ]);

            return updateRes.rows[0];
        });

        res.json({
            success: true,
            message: 'تم تسليم الطلب للعميل وتسجيل العملية بنجاح.',
            order: result
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Get orders grouped for visual workflow Kanban board
 */
async function getWorkflowBoard(req, res, next) {
    try {
        const query = `
            SELECT 
                o.*,
                c.name as customer_name,
                c.phone as customer_phone
            FROM laundry_pos.orders o
            JOIN laundry_pos.customers c ON c.id = o.customer_id
            WHERE o.status IN ('received', 'washing', 'ironing', 'ready')
            ORDER BY o.created_at ASC
        `;
        const { rows } = await pool.query(query);

        const board = {
            received: [],
            washing: [],
            ironing: [],
            ready: []
        };

        rows.forEach(order => {
            if (board[order.status]) {
                board[order.status].push({
                    ...order,
                    status_info: STATUS_MAP[order.status],
                    payment_status_info: PAYMENT_STATUS_MAP[order.payment_status],
                    is_overdue: new Date(order.expected_delivery_date) < new Date()
                });
            }
        });

        res.json({ success: true, board });
    } catch (error) {
        next(error);
    }
}

/**
 * Delete order (Admin only)
 */
async function deleteOrder(req, res, next) {
    try {
        const { id } = req.params;
        const { rows } = await pool.query('DELETE FROM laundry_pos.orders WHERE id = $1 RETURNING order_number', [id]);
        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: 'الطلب غير موجود.' });
        }
        res.json({
            success: true,
            message: `تم حذف الطلب رقم ${rows[0].order_number} وكافة بنوده وسجلاته بنجاح.`
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    createOrder,
    listOrders,
    getOrder,
    lookupOrder,
    getReceiptData,
    updateOrderStatus,
    settlePickup,
    getWorkflowBoard,
    deleteOrder,
};
