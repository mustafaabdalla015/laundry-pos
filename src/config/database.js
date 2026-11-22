require('dotenv').config();
const { Pool } = require('pg');

const connectionString = process.env.DATABASE_URL || 'postgresql://mustafa@localhost:5432/submission_form';

// Automatically detect if SSL is required (e.g. Supabase, Render, Neon, Heroku)
const isCloudDatabase = 
    connectionString.includes('supabase.com') ||
    connectionString.includes('pooler.supabase.com') ||
    connectionString.includes('render.com') ||
    connectionString.includes('neon.tech') ||
    process.env.DB_SSL === 'true';

const pool = new Pool({
    connectionString,
    ssl: isCloudDatabase ? { rejectUnauthorized: false } : false,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
    console.error('⚠️ خطأ غير متوقع في مجمع اتصالات قاعدة البيانات:', err.message);
});

/**
 * Execute a single query using pool
 */
const query = (text, params) => pool.query(text, params);

/**
 * Acquire a dedicated client for transaction management
 */
const getClient = () => pool.connect();

/**
 * Helper to run a callback inside a managed transaction
 */
const withTransaction = async (callback) => {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const result = await callback(client);
        await client.query('COMMIT');
        return result;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
};

module.exports = {
    pool,
    query,
    getClient,
    withTransaction,
};
