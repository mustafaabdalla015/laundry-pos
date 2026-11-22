/**
 * Centralized Error Handling Middleware
 */
function errorHandler(err, req, res, next) {
    console.error('❌ Server Error:', err);

    const statusCode = err.statusCode || 500;
    const message = err.message || 'حدث خطأ غير متوقع في الخادم. يرجى المحاولة لاحقاً.';

    res.status(statusCode).json({
        success: false,
        message,
        ...(process.env.NODE_ENV === 'development' ? { stack: err.stack } : {})
    });
}

/**
 * 404 Route Not Found Middleware
 */
function notFoundHandler(req, res, next) {
    if (req.accepts('json') || req.path.startsWith('/api')) {
        return res.status(404).json({
            success: false,
            message: 'المسار أو المورد المطلوب غير موجود.'
        });
    }
    next();
}

module.exports = {
    errorHandler,
    notFoundHandler,
};
