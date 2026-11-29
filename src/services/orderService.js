const { withTransaction, pool } = require('../config/database');
const { generateOrderNumber, STATUS_MAP, PAYMENT_STATUS_MAP, PAYMENT_METHOD_MAP } = require('../utils/helpers');
const { generateQRCodeDataUrl, generateCode39Svg } = require('../utils/barcode');

/**
 * Create Order within a safe PostgreSQL transaction
 */
async function createOrderTx(orderData, userId) {
    return await withTransaction(async (client) => {
        const {
            customer_id,
            items,
            expected_delivery_date,
            discount = 0.00,
            paid_amount = 0.00,
            payment_method = 'cash',
            notes = ''
        } = orderData;

        // 1. Validation
        if (!customer_id) {
            throw new Error('يرجى تحديد العميل المرتبط بالطلب.');
        }

        if (!Array.isArray(items) || items.length === 0) {
            throw new Error('يجب إضافة قطعة أو خدمة واحدة على الأقل في الطلب.');
        }

        // Verify customer exists
        const customerCheck = await client.query('SELECT * FROM laundry_pos.customers WHERE id = $1', [customer_id]);
        if (customerCheck.rows.length === 0) {
            throw new Error('العميل المحدد غير موجود.');
        }
        const customer = customerCheck.rows[0];

        // 2. Calculate items totals with exact numeric precision
        let totalItemsCount = 0;
        let subtotal = 0.00;
        const processedItems = [];

        for (const item of items) {
            const qty = parseInt(item.quantity, 10);
            if (isNaN(qty) || qty <= 0) {
                throw new Error(`الكمية غير صالحة للصنف: ${item.item_name || 'غير محدد'}`);
            }

            const unitPrice = parseFloat(item.unit_price);
            if (isNaN(unitPrice) || unitPrice < 0) {
                throw new Error(`السعر غير صالح للصنف: ${item.item_name || 'غير محدد'}`);
            }

            const lineTotal = parseFloat((qty * unitPrice).toFixed(2));
            totalItemsCount += qty;
            subtotal = parseFloat((subtotal + lineTotal).toFixed(2));

            processedItems.push({
                service_id: item.service_id || null,
                item_name: (item.item_name || 'قطعة ملابس').trim(),
                service_type: (item.service_type || 'غسيل وكي').trim(),
                quantity: qty,
                unit_price: unitPrice,
                line_total: lineTotal,
                condition_notes: (item.condition_notes || '').trim()
            });
        }

        // 3. Discount, Tax and Totals
        const parsedDiscount = Math.max(0, parseFloat(discount) || 0);
        const subtotalAfterDiscount = Math.max(0, parseFloat((subtotal - parsedDiscount).toFixed(2)));
        
        // Fetch tax rate from settings
        const settingsRes = await client.query('SELECT tax_rate FROM laundry_pos.shop_settings WHERE id = 1');
        const taxRate = parseFloat(settingsRes.rows[0]?.tax_rate || 0);
        const taxAmount = parseFloat(((subtotalAfterDiscount * taxRate) / 100).toFixed(2));
        const totalAmount = parseFloat((subtotalAfterDiscount + taxAmount).toFixed(2));

        // 4. Payment calculations
        const parsedPaid = Math.max(0, parseFloat(paid_amount) || 0);
        const actualPaid = Math.min(parsedPaid, totalAmount);
        const remainingBalance = parseFloat(Math.max(0, totalAmount - actualPaid).toFixed(2));

        let paymentStatus = 'unpaid';
        if (actualPaid >= totalAmount && totalAmount > 0) {
            paymentStatus = 'paid';
        } else if (actualPaid > 0) {
            paymentStatus = 'partial';
        }

        // 5. Generate human-readable order number (ORD-YYYYMMDD-XXXX)
        const orderNumber = await generateOrderNumber(client);

        // 6. Expected delivery date (default to 24 hours if not supplied)
        let deliveryDate = expected_delivery_date ? new Date(expected_delivery_date) : null;
        if (!deliveryDate || isNaN(deliveryDate.getTime())) {
            deliveryDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
        }

        // 7. Insert Order
        const orderInsertQuery = `
            INSERT INTO laundry_pos.orders (
                order_number, customer_id, status, total_items, subtotal, discount,
                tax_amount, total_amount, paid_amount, remaining_balance, payment_status,
                expected_delivery_date, notes, created_by
            ) VALUES ($1, $2, 'received', $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
            RETURNING *
        `;

        const orderResult = await client.query(orderInsertQuery, [
            orderNumber,
            customer_id,
            totalItemsCount,
            subtotal,
            parsedDiscount,
            taxAmount,
            totalAmount,
            actualPaid,
            remainingBalance,
            paymentStatus,
            deliveryDate,
            (notes || '').trim(),
            userId || null
        ]);

        const order = orderResult.rows[0];

        // 8. Insert Order Items
        for (const item of processedItems) {
            await client.query(`
                INSERT INTO laundry_pos.order_items (
                    order_id, service_id, item_name, service_type, quantity,
                    unit_price, line_total, condition_notes
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            `, [
                order.id,
                item.service_id,
                item.item_name,
                item.service_type,
                item.quantity,
                item.unit_price,
                item.line_total,
                item.condition_notes
            ]);
        }

        // 9. Insert Payment Record if paid > 0
        if (actualPaid > 0) {
            const paymentType = actualPaid >= totalAmount ? 'full_payment' : 'deposit';
            const paymentNote = paymentType === 'full_payment' ? 'دفعة كاملة عند إنشاء الطلب' : 'عربون استلام الطلب';

            await client.query(`
                INSERT INTO laundry_pos.payments (
                    order_id, amount, payment_method, payment_type, notes, created_by
                ) VALUES ($1, $2, $3, $4, $5, $6)
            `, [
                order.id,
                actualPaid,
                payment_method || 'cash',
                paymentType,
                paymentNote,
                userId || null
            ]);
        }

        // 10. Insert Initial Status Audit Trail
        await client.query(`
            INSERT INTO laundry_pos.order_status_history (
                order_id, old_status, new_status, changed_by, notes
            ) VALUES ($1, NULL, 'received', $2, 'تم تسجيل الطلب واستلام الملابس في نقطة البيع')
        `, [order.id, userId || null]);

        return {
            ...order,
            customer,
            items: processedItems
        };
    });
}

/**
 * Fetch Order by ID with complete relations, QR code and barcode
 */
async function getOrderDetails(orderId) {
    const orderQuery = `
        SELECT 
            o.*,
            c.name as customer_name,
            c.phone as customer_phone,
            c.address as customer_address,
            u.full_name as creator_name
        FROM laundry_pos.orders o
        JOIN laundry_pos.customers c ON c.id = o.customer_id
        LEFT JOIN laundry_pos.users u ON u.id = o.created_by
        WHERE o.id = $1
    `;
    const { rows: orderRows } = await pool.query(orderQuery, [orderId]);
    if (orderRows.length === 0) return null;

    const order = orderRows[0];

    // Fetch items
    const { rows: items } = await pool.query(
        'SELECT * FROM laundry_pos.order_items WHERE order_id = $1 ORDER BY id ASC',
        [orderId]
    );

    // Fetch payments
    const { rows: payments } = await pool.query(`
        SELECT p.*, u.full_name as recorder_name
        FROM laundry_pos.payments p
        LEFT JOIN laundry_pos.users u ON u.id = p.created_by
        WHERE p.order_id = $1
        ORDER BY p.created_at ASC
    `, [orderId]);

    // Fetch status history
    const { rows: history } = await pool.query(`
        SELECT h.*, u.full_name as changed_by_name
        FROM laundry_pos.order_status_history h
        LEFT JOIN laundry_pos.users u ON u.id = h.changed_by
        WHERE h.order_id = $1
        ORDER BY h.created_at ASC
    `, [orderId]);

    // Generate QR Code data (e.g. order lookup payload)
    const qrPayload = JSON.stringify({
        order_number: order.order_number,
        customer_phone: order.customer_phone,
        total: order.total_amount,
        remaining: order.remaining_balance,
        status: order.status
    });
    const qrCodeUrl = await generateQRCodeDataUrl(qrPayload, { width: 140 });

    // Generate Code39 SVG barcode
    const barcodeSvg = generateCode39Svg(order.order_number, { width: 220, height: 42 });

    return {
        ...order,
        status_info: STATUS_MAP[order.status] || {},
        payment_status_info: PAYMENT_STATUS_MAP[order.payment_status] || {},
        items,
        payments: payments.map(p => ({
            ...p,
            method_label: PAYMENT_METHOD_MAP[p.payment_method] || p.payment_method
        })),
        history: history.map(h => ({
            ...h,
            old_status_label: h.old_status ? STATUS_MAP[h.old_status]?.label : 'بداية الطلب',
            new_status_label: STATUS_MAP[h.new_status]?.label || h.new_status
        })),
        qr_code_url: qrCodeUrl,
        barcode_svg: barcodeSvg
    };
}

module.exports = {
    createOrderTx,
    getOrderDetails,
};
