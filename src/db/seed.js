const fs = require('fs');
const path = require('path');
const { pool, withTransaction } = require('../config/database');

async function seed() {
    console.log('🌱 جاري زراعة البيانات الأولية باللغة العربية (Seeding)...');
    try {
        const seedSqlPath = path.join(__dirname, 'seed.sql');
        const sql = fs.readFileSync(seedSqlPath, 'utf8');
        await pool.query(sql);

        // Check if sample orders exist; if not, create 2 realistic sample orders in different workflow states
        const { rows: orderCount } = await pool.query('SELECT COUNT(*) as count FROM orders');
        if (parseInt(orderCount[0].count, 10) === 0) {
            console.log('📦 جاري إنشاء طلبات تجريبية لتوضيح مراحل العمل ونقاط البيع...');
            
            // Get customers and services
            const { rows: customers } = await pool.query('SELECT * FROM customers LIMIT 2');
            const { rows: adminUser } = await pool.query("SELECT id FROM users WHERE username = 'admin' LIMIT 1");
            const adminId = adminUser[0]?.id || null;

            if (customers.length >= 2) {
                // Order 1: Received, Unpaid (2 items)
                await withTransaction(async (client) => {
                    const orderNum1 = 'ORD-20261122-0001';
                    const expectedDate1 = new Date(Date.now() + 24 * 3600 * 1000); // Tomorrow
                    const insertOrder1 = await client.query(`
                        INSERT INTO orders (
                            order_number, customer_id, status, total_items, subtotal, discount,
                            tax_amount, total_amount, paid_amount, remaining_balance, payment_status,
                            expected_delivery_date, notes, created_by
                        ) VALUES ($1, $2, 'washing', 3, 20.00, 0.00, 0.00, 20.00, 10.00, 10.00, 'partial', $3, 'العميل مستعجل يفضل الاستلام غداً ظهراً', $4)
                        RETURNING id
                    `, [orderNum1, customers[0].id, expectedDate1, adminId]);

                    const oId1 = insertOrder1.rows[0].id;
                    
                    // Order 1 items
                    await client.query(`
                        INSERT INTO order_items (order_id, item_name, service_type, quantity, unit_price, line_total, condition_notes)
                        VALUES
                            ($1, 'ثوب رجالي', 'غسيل وكي', 2, 7.00, 14.00, 'بقعة حبر صغيرة على الجيب الأيمن - يرجى معالجتها'),
                            ($1, 'قميص رجالي', 'غسيل وكي', 1, 6.00, 6.00, 'زر مفقود بالياقة')
                    `, [oId1]);

                    // Payment record (deposit)
                    await client.query(`
                        INSERT INTO payments (order_id, amount, payment_method, payment_type, notes, created_by)
                        VALUES ($1, 10.00, 'cash', 'deposit', 'عربون استلام الطلب نقداً', $2)
                    `, [oId1, adminId]);

                    // Status audit trail
                    await client.query(`
                        INSERT INTO order_status_history (order_id, old_status, new_status, changed_by, notes)
                        VALUES
                            ($1, NULL, 'received', $2, 'تم استلام الملابس من العميل'),
                            ($1, 'received', 'washing', $2, 'تم إرسال الملابس إلى قسم الغسيل')
                    `, [oId1, adminId]);
                });

                // Order 2: Ready for pickup, Paid in full
                await withTransaction(async (client) => {
                    const orderNum2 = 'ORD-20261122-0002';
                    const expectedDate2 = new Date(); // Ready today
                    const insertOrder2 = await client.query(`
                        INSERT INTO orders (
                            order_number, customer_id, status, total_items, subtotal, discount,
                            tax_amount, total_amount, paid_amount, remaining_balance, payment_status,
                            expected_delivery_date, notes, created_by
                        ) VALUES ($1, $2, 'ready', 2, 37.00, 2.00, 0.00, 35.00, 35.00, 0.00, 'paid', $3, 'تم التغليف بالنايلون الفاخر', $4)
                        RETURNING id
                    `, [orderNum2, customers[1].id, expectedDate2, adminId]);

                    const oId2 = insertOrder2.rows[0].id;

                    await client.query(`
                        INSERT INTO order_items (order_id, item_name, service_type, quantity, unit_price, line_total, condition_notes)
                        VALUES
                            ($1, 'عباية نسائية', 'غسيل وكي بالبخار', 1, 12.00, 12.00, 'قماش حرير حساس'),
                            ($1, 'بطانية كبير (نفرين)', 'غسيل وتعقيم وتغليف', 1, 25.00, 25.00, 'تعقيم مضاعف')
                    `, [oId2]);

                    await client.query(`
                        INSERT INTO payments (order_id, amount, payment_method, payment_type, notes, created_by)
                        VALUES ($1, 35.00, 'card', 'full_payment', 'دفع إلكتروني شبكة مدى', $2)
                    `, [oId2, adminId]);

                    await client.query(`
                        INSERT INTO order_status_history (order_id, old_status, new_status, changed_by, notes)
                        VALUES
                            ($1, NULL, 'received', $2, 'استلام'),
                            ($1, 'received', 'washing', $2, 'غسيل'),
                            ($1, 'washing', 'ironing', $2, 'كي وتجهيز'),
                            ($1, 'ironing', 'ready', $2, 'الملابس جاهزة في رف التسليم رقم B-12')
                    `, [oId2, adminId]);
                });
            }
        }

        console.log('✅ اكتملت زراعة البيانات بنجاح.');
    } catch (error) {
        console.error('❌ خطأ أثناء زراعة البيانات:', error);
        process.exit(1);
    } finally {
        if (require.main === module) {
            await pool.end();
        }
    }
}

if (require.main === module) {
    seed();
}

module.exports = seed;
