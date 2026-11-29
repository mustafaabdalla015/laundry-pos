const { pool } = require('../config/database');

/**
 * Get current shop settings
 */
async function getSettings(req, res, next) {
    try {
        const { rows } = await pool.query('SELECT * FROM laundry_pos.shop_settings WHERE id = 1');
        if (rows.length === 0) {
            // Create default row if missing
            const insertResult = await pool.query(`
                INSERT INTO laundry_pos.shop_settings (id, shop_name, phone, address, currency_symbol, receipt_footer, paper_size)
                VALUES (1, 'مغسلة النقاء والأناقة الحديثة', '0551234567', 'المملكة العربية السعودية، الرياض', 'ر.س', 'شكراً لزيارتكم!', '80mm')
                RETURNING *
            `);
            return res.json({ success: true, settings: insertResult.rows[0] });
        }
        res.json({ success: true, settings: rows[0] });
    } catch (error) {
        next(error);
    }
}

/**
 * Update shop settings (Admin only)
 */
async function updateSettings(req, res, next) {
    try {
        const {
            shop_name,
            phone,
            address,
            currency_symbol,
            tax_number,
            tax_rate,
            receipt_footer,
            paper_size
        } = req.body;

        if (!shop_name || !phone || !address) {
            return res.status(400).json({
                success: false,
                message: 'يرجى إدخال اسم المغسلة، رقم الهاتف، والعنوان على الأقل.'
            });
        }

        const validPaperSize = paper_size === '58mm' ? '58mm' : '80mm';
        const parsedTaxRate = parseFloat(tax_rate || 0);

        const { rows } = await pool.query(`
            UPDATE laundry_pos.shop_settings
            SET 
                shop_name = $1,
                phone = $2,
                address = $3,
                currency_symbol = $4,
                tax_number = $5,
                tax_rate = $6,
                receipt_footer = $7,
                paper_size = $8,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = 1
            RETURNING *
        `, [
            shop_name.trim(),
            phone.trim(),
            address.trim(),
            (currency_symbol || 'ر.س').trim(),
            (tax_number || '').trim(),
            isNaN(parsedTaxRate) ? 0 : parsedTaxRate,
            (receipt_footer || '').trim(),
            validPaperSize
        ]);

        res.json({
            success: true,
            message: 'تم حفظ وتحديث إعدادات المغسلة بنجاح.',
            settings: rows[0]
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    getSettings,
    updateSettings,
};
