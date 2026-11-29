const { pool } = require('../config/database');

const EXPENSE_CATEGORIES = [
    'منظفات ومواد غسيل',
    'أكياس وتغليف وشماعات',
    'كهرباء ومياه وغاز',
    'صيانة معدات وغسالات',
    'رواتب وأجور عمالة',
    'إيجار ومصاريف تشغيل',
    'نثريات ومصروفات أخرى'
];

/**
 * List expenses with date and category filters
 */
async function listExpenses(req, res, next) {
    try {
        const { category, from_date, to_date, limit = 50, offset = 0 } = req.query;
        let query = `
            SELECT e.*, u.full_name as creator_name
            FROM laundry_pos.expenses e
            LEFT JOIN laundry_pos.users u ON u.id = e.created_by
            WHERE 1=1
        `;
        const params = [];

        if (category) {
            params.push(category);
            query += ` AND e.category = $${params.length}`;
        }

        if (from_date) {
            params.push(from_date);
            query += ` AND e.expense_date >= $${params.length}::date`;
        }

        if (to_date) {
            params.push(to_date);
            query += ` AND e.expense_date <= $${params.length}::date`;
        }

        // Clone query for total sum calculation
        const sumQuery = `SELECT COALESCE(SUM(amount), 0.00)::numeric(10,2) as total_expenses FROM (${query}) sub`;
        const sumRes = await pool.query(sumQuery, params);

        query += ` ORDER BY e.expense_date DESC, e.id DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
        params.push(parseInt(limit, 10));
        params.push(parseInt(offset, 10));

        const { rows } = await pool.query(query, params);

        res.json({
            success: true,
            expenses: rows,
            total_sum: sumRes.rows[0]?.total_expenses || '0.00'
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Get expense categories
 */
function getCategories(req, res) {
    res.json({ success: true, categories: EXPENSE_CATEGORIES });
}

/**
 * Create a new expense
 */
async function createExpense(req, res, next) {
    try {
        const { category, title, amount, expense_date, notes } = req.body;

        if (!category || !title || !amount) {
            return res.status(400).json({
                success: false,
                message: 'يرجى إدخال بند المصروف، الوصف، والمبلغ.'
            });
        }

        const parsedAmount = parseFloat(amount);
        if (isNaN(parsedAmount) || parsedAmount <= 0) {
            return res.status(400).json({
                success: false,
                message: 'يجب أن يكون مبلغ المصروف أكبر من الصفر.'
            });
        }

        const targetDate = expense_date ? new Date(expense_date) : new Date();

        const { rows } = await pool.query(`
            INSERT INTO laundry_pos.expenses (category, title, amount, expense_date, notes, created_by)
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING *
        `, [
            category.trim(),
            title.trim(),
            parsedAmount,
            targetDate,
            (notes || '').trim(),
            req.user.id
        ]);

        res.status(201).json({
            success: true,
            message: 'تم تسجيل سند المصروف بنجاح.',
            expense: rows[0]
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Delete expense (Admin only)
 */
async function deleteExpense(req, res, next) {
    try {
        const { id } = req.params;
        const { rows } = await pool.query('DELETE FROM laundry_pos.expenses WHERE id = $1 RETURNING *', [id]);
        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: 'سند المصروف غير موجود.' });
        }
        res.json({
            success: true,
            message: 'تم حذف سند المصروف بنجاح.'
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    listExpenses,
    getCategories,
    createExpense,
    deleteExpense,
};
