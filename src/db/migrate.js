const fs = require('fs');
const path = require('path');
const { pool } = require('../config/database');

async function migrate() {
    console.log('🔄 جاري تنفيذ ترحيل جداول قاعدة البيانات (Migration)...');
    try {
        const schemaPath = path.join(__dirname, 'schema.sql');
        const sql = fs.readFileSync(schemaPath, 'utf8');
        await pool.query(sql);
        console.log('✅ تم إنشاء وتحديث جميع الجداول والفهارس بنجاح.');
    } catch (error) {
        console.error('❌ فشل في تنفيذ الترحيل:', error);
        process.exit(1);
    } finally {
        // If run standalone, terminate pool
        if (require.main === module) {
            await pool.end();
        }
    }
}

if (require.main === module) {
    migrate();
}

module.exports = migrate;
