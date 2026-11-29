const fs = require('fs');
const path = require('path');
const { pool } = require('../config/database');

async function seed() {
    console.log('🌱 جاري زراعة البيانات الأولية باللغة العربية (Seeding)...');
    try {
        const seedSqlPath = path.join(__dirname, 'seed.sql');
        const sql = fs.readFileSync(seedSqlPath, 'utf8');
        await pool.query(sql);

        // No demo customers, services, or orders — user enters their own data via the web UI.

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
