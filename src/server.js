require('dotenv').config();
const express = require('express');
const path = require('path');
const cors = require('cors');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');

const migrate = require('./db/migrate');
const seed = require('./db/seed');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');

// Route imports
const authRoutes = require('./routes/authRoutes');
const shopRoutes = require('./routes/shopRoutes');
const serviceRoutes = require('./routes/serviceRoutes');
const customerRoutes = require('./routes/customerRoutes');
const orderRoutes = require('./routes/orderRoutes');
const expenseRoutes = require('./routes/expenseRoutes');
const reportRoutes = require('./routes/reportRoutes');

const app = express();
const PORT = process.env.PORT || 3000;

// Trust Render's reverse proxy for HTTPS & cookies
app.set('trust proxy', 1);

// Middleware
app.use(morgan('dev'));
app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Serve static assets from public/
app.use(express.static(path.join(__dirname, '..', 'public')));

// Health check
app.get('/api/health', (req, res) => {
    res.json({
        success: true,
        status: 'online',
        name: 'Laundry Management System (نظام إدارة المغاسل)',
        timestamp: new Date().toISOString()
    });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/shop', shopRoutes);
app.use('/api/services', serviceRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/reports', reportRoutes);

// Fallback to index.html for SPA frontend routing
app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
        return res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
    }
    next();
});

// Error handling
app.use(notFoundHandler);
app.use(errorHandler);

// Initialize DB and Start Server
async function startServer() {
    try {
        console.log('🚀 جاري فحص وتهيئة قاعدة البيانات...');
        await migrate();
        await seed();

        app.listen(PORT, '0.0.0.0', () => {
            console.log(`====================================================`);
            console.log(`🧺 نظام إدارة المغاسل المتكامل (نقطة البيع والتشغيل)`);
            console.log(`🌐 الخادم يعمل على: http://0.0.0.0:${PORT}`);
            console.log(`👤 مدير النظام: admin / كلمة المرور: admin123`);
            console.log(`👤 الكاشير: cashier / كلمة المرور: cashier123`);
            console.log(`====================================================`);
        });
    } catch (err) {
        console.error('❌ خطأ فادح في بدء الخادم:', err);
        process.exit(1);
    }
}

startServer();
