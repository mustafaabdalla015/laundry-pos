const { pool } = require('../config/database');
const { STATUS_MAP, PAYMENT_STATUS_MAP, PAYMENT_METHOD_MAP } = require('../utils/helpers');

/**
 * High-level Dashboard KPI Summary (Today & All-Time)
 */
async function getDashboardSummary(req, res, next) {
    try {
        // Today's boundaries
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);

        // 1. Today's sales
        const todaySalesRes = await pool.query(`
            SELECT 
                COUNT(*)::int as today_orders_count,
                COALESCE(SUM(total_amount), 0.00)::numeric(10,2) as today_sales_total,
                COALESCE(SUM(paid_amount), 0.00)::numeric(10,2) as today_orders_paid
            FROM laundry_pos.orders
            WHERE created_at >= $1 AND status != 'cancelled'
        `, [todayStart]);

        // 2. Today's actual collections (from payments table, including pickup settlements)
        const todayCollectionsRes = await pool.query(`
            SELECT 
                COALESCE(SUM(amount), 0.00)::numeric(10,2) as today_collected_cash
            FROM laundry_pos.payments
            WHERE created_at >= $1
        `, [todayStart]);

        // 3. Today's expenses
        const todayExpensesRes = await pool.query(`
            SELECT 
                COALESCE(SUM(amount), 0.00)::numeric(10,2) as today_expenses_total
            FROM laundry_pos.expenses
            WHERE expense_date = CURRENT_DATE
        `, []);

        // 4. Total outstanding debt / receivables from all active orders
        const receivablesRes = await pool.query(`
            SELECT 
                COALESCE(SUM(remaining_balance), 0.00)::numeric(10,2) as total_receivables,
                COUNT(CASE WHEN remaining_balance > 0 THEN 1 END)::int as unpaid_orders_count
            FROM laundry_pos.orders
            WHERE status != 'cancelled'
        `);

        // 5. Orders count by status
        const statusCountsRes = await pool.query(`
            SELECT status, COUNT(*)::int as count
            FROM laundry_pos.orders
            GROUP BY status
        `);

        const statusCounts = {
            received: 0,
            washing: 0,
            ironing: 0,
            ready: 0,
            delivered: 0,
            cancelled: 0
        };

        statusCountsRes.rows.forEach(r => {
            if (statusCounts[r.status] !== undefined) {
                statusCounts[r.status] = r.count;
            }
        });

        // 6. Overdue orders count (expected date passed & not delivered/cancelled)
        const overdueRes = await pool.query(`
            SELECT COUNT(*)::int as overdue_count
            FROM laundry_pos.orders
            WHERE expected_delivery_date < CURRENT_TIMESTAMP
              AND status NOT IN ('delivered', 'cancelled')
        `);

        // 7. Recent 5 orders
        const recentOrdersRes = await pool.query(`
            SELECT o.*, c.name as customer_name, c.phone as customer_phone
            FROM laundry_pos.orders o
            JOIN laundry_pos.customers c ON c.id = o.customer_id
            ORDER BY o.created_at DESC
            LIMIT 5
        `);

        // Calculate net cashflow today (Collected - Expenses)
        const todayCollected = parseFloat(todayCollectionsRes.rows[0]?.today_collected_cash || 0);
        const todayExpenses = parseFloat(todayExpensesRes.rows[0]?.today_expenses_total || 0);
        const todayNetProfit = parseFloat((todayCollected - todayExpenses).toFixed(2));

        res.json({
            success: true,
            summary: {
                today: {
                    orders_count: todaySalesRes.rows[0]?.today_orders_count || 0,
                    sales_total: todaySalesRes.rows[0]?.today_sales_total || '0.00',
                    collected_cash: todayCollected.toFixed(2),
                    expenses_total: todayExpenses.toFixed(2),
                    net_profit: todayNetProfit.toFixed(2)
                },
                receivables: {
                    total_remaining: receivablesRes.rows[0]?.total_receivables || '0.00',
                    unpaid_orders_count: receivablesRes.rows[0]?.unpaid_orders_count || 0
                },
                status_counts: statusCounts,
                overdue_orders_count: overdueRes.rows[0]?.overdue_count || 0,
                recent_orders: recentOrdersRes.rows.map(o => ({
                    ...o,
                    status_info: STATUS_MAP[o.status] || {},
                    payment_status_info: PAYMENT_STATUS_MAP[o.payment_status] || {}
                }))
            }
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Detailed Financial & Operations Report (by Date Range)
 */
async function getFinancialReport(req, res, next) {
    try {
        const { from_date, to_date } = req.query;

        // Default to current month if not specified
        const now = new Date();
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
        const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().split('T')[0];

        const startDate = from_date || startOfMonth;
        const endDate = to_date || endOfMonth;

        // 1. Sales & Orders Totals
        const salesRes = await pool.query(`
            SELECT 
                COUNT(*)::int as total_orders,
                COALESCE(SUM(total_items), 0)::int as total_items_processed,
                COALESCE(SUM(subtotal), 0.00)::numeric(10,2) as gross_subtotal,
                COALESCE(SUM(discount), 0.00)::numeric(10,2) as total_discounts,
                COALESCE(SUM(tax_amount), 0.00)::numeric(10,2) as total_tax,
                COALESCE(SUM(total_amount), 0.00)::numeric(10,2) as net_sales,
                COALESCE(SUM(remaining_balance), 0.00)::numeric(10,2) as pending_receivables
            FROM laundry_pos.orders
            WHERE created_at >= $1::timestamptz 
              AND created_at <= ($2 || ' 23:59:59')::timestamptz
              AND status != 'cancelled'
        `, [startDate, endDate]);

        // 2. Payments Collected in period (by payment method)
        const paymentsRes = await pool.query(`
            SELECT 
                payment_method,
                COALESCE(SUM(amount), 0.00)::numeric(10,2) as total_amount,
                COUNT(*)::int as count
            FROM laundry_pos.payments
            WHERE created_at >= $1::timestamptz 
              AND created_at <= ($2 || ' 23:59:59')::timestamptz
            GROUP BY payment_method
        `, [startDate, endDate]);

        let totalCollected = 0.00;
        const paymentsByMethod = {
            cash: '0.00',
            card: '0.00',
            transfer: '0.00',
            credit: '0.00'
        };

        paymentsRes.rows.forEach(p => {
            const amt = parseFloat(p.total_amount);
            totalCollected += amt;
            if (paymentsByMethod[p.payment_method] !== undefined) {
                paymentsByMethod[p.payment_method] = amt.toFixed(2);
            }
        });

        // 3. Expenses in period (by category)
        const expensesRes = await pool.query(`
            SELECT 
                category,
                COALESCE(SUM(amount), 0.00)::numeric(10,2) as total_amount,
                COUNT(*)::int as count
            FROM laundry_pos.expenses
            WHERE expense_date >= $1::date AND expense_date <= $2::date
            GROUP BY category
            ORDER BY total_amount DESC
        `, [startDate, endDate]);

        let totalExpenses = 0.00;
        expensesRes.rows.forEach(e => {
            totalExpenses += parseFloat(e.total_amount);
        });

        // Net Profit Calculation
        // Net Operational Profit = Collected Revenue - Expenses
        const netCashflow = parseFloat((totalCollected - totalExpenses).toFixed(2));
        const netSales = parseFloat(salesRes.rows[0]?.net_sales || 0);
        const netAccrualProfit = parseFloat((netSales - totalExpenses).toFixed(2));

        // 4. Daily Sales & Expense Trend for charts/reports
        const dailyTrendRes = await pool.query(`
            SELECT 
                d::date as day,
                COALESCE(o.sales, 0.00)::numeric(10,2) as sales,
                COALESCE(p.collected, 0.00)::numeric(10,2) as collected,
                COALESCE(e.expenses, 0.00)::numeric(10,2) as expenses
            FROM generate_series($1::date, $2::date, '1 day'::interval) d
            LEFT JOIN (
                SELECT created_at::date as order_day, SUM(total_amount) as sales
                FROM laundry_pos.orders
                WHERE status != 'cancelled'
                GROUP BY created_at::date
            ) o ON o.order_day = d::date
            LEFT JOIN (
                SELECT created_at::date as pay_day, SUM(amount) as collected
                FROM laundry_pos.payments
                GROUP BY created_at::date
            ) p ON p.pay_day = d::date
            LEFT JOIN (
                SELECT expense_date, SUM(amount) as expenses
                FROM laundry_pos.expenses
                GROUP BY expense_date
            ) e ON e.expense_date = d::date
            ORDER BY d ASC
        `, [startDate, endDate]);

        res.json({
            success: true,
            period: {
                start_date: startDate,
                end_date: endDate
            },
            sales_summary: {
                ...salesRes.rows[0],
                collected_payments: totalCollected.toFixed(2),
                payments_by_method: paymentsByMethod
            },
            expenses_summary: {
                total_expenses: totalExpenses.toFixed(2),
                by_category: expensesRes.rows
            },
            profit_loss: {
                net_cashflow: netCashflow.toFixed(2),
                net_accrual_profit: netAccrualProfit.toFixed(2),
                status: netCashflow >= 0 ? 'ربح صافي' : 'عجز / خسارة'
            },
            daily_trend: dailyTrendRes.rows
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Get overdue orders list
 */
async function getOverdueOrders(req, res, next) {
    try {
        const query = `
            SELECT 
                o.*,
                c.name as customer_name,
                c.phone as customer_phone,
                ROUND(EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - o.expected_delivery_date))/3600)::int as hours_overdue
            FROM laundry_pos.orders o
            JOIN laundry_pos.customers c ON c.id = o.customer_id
            WHERE o.expected_delivery_date < CURRENT_TIMESTAMP
              AND o.status NOT IN ('delivered', 'cancelled')
            ORDER BY o.expected_delivery_date ASC
        `;
        const { rows } = await pool.query(query);

        res.json({
            success: true,
            overdue_orders: rows.map(r => ({
                ...r,
                status_info: STATUS_MAP[r.status] || {},
                payment_status_info: PAYMENT_STATUS_MAP[r.payment_status] || {}
            }))
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    getDashboardSummary,
    getFinancialReport,
    getOverdueOrders,
};
