/**
 * Laundry Management System - Helper Utilities
 */

/**
 * Generate a unique human-readable order number.
 * Format: ORD-YYYYMMDD-XXXX (e.g., ORD-20261122-0042)
 * Uses client transaction to safely query max daily sequence.
 */
async function generateOrderNumber(client) {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    const prefix = `ORD-${year}${month}${day}-`;

    const result = await client.query(
        `SELECT order_number FROM laundry_pos.orders WHERE order_number LIKE $1 ORDER BY id DESC LIMIT 1`,
        [`${prefix}%`]
    );

    let nextSeq = 1;
    if (result.rows.length > 0) {
        const lastOrderNum = result.rows[0].order_number;
        const lastSeqStr = lastOrderNum.replace(prefix, '');
        const lastSeq = parseInt(lastSeqStr, 10);
        if (!isNaN(lastSeq)) {
            nextSeq = lastSeq + 1;
        }
    }

    return `${prefix}${String(nextSeq).padStart(4, '0')}`;
}

/**
 * Arabic labels and CSS colors for workflow statuses
 */
const STATUS_MAP = {
    received: {
        label: 'مستلم',
        description: 'تم استلام الملابس وتأكيد الطلب',
        badgeClass: 'badge-received',
        color: '#2563eb', // blue
        step: 1
    },
    washing: {
        label: 'قيد الغسيل',
        description: 'الملابس في مرحلة الغسيل والتعقيم',
        badgeClass: 'badge-washing',
        color: '#7c3aed', // purple
        step: 2
    },
    ironing: {
        label: 'قيد الكي والتجهيز',
        description: 'الملابس في مرحلة الكي والتغليف',
        badgeClass: 'badge-ironing',
        color: '#d97706', // amber
        step: 3
    },
    ready: {
        label: 'جاهز للاستلام',
        description: 'الملابس معلقة في رف التسليم وجاهزة للعميل',
        badgeClass: 'badge-ready',
        color: '#16a34a', // green
        step: 4
    },
    delivered: {
        label: 'تم التسليم',
        description: 'تم تسليم الطلب للعميل بنجاح',
        badgeClass: 'badge-delivered',
        color: '#475569', // slate
        step: 5
    },
    cancelled: {
        label: 'ملغي',
        description: 'تم إلغاء الطلب',
        badgeClass: 'badge-cancelled',
        color: '#dc2626', // red
        step: 0
    }
};

/**
 * Arabic payment status labels
 */
const PAYMENT_STATUS_MAP = {
    paid: {
        label: 'مدفوع بالكامل',
        badgeClass: 'badge-paid',
        color: '#16a34a'
    },
    partial: {
        label: 'مدفوع جزئياً (عربون)',
        badgeClass: 'badge-partial',
        color: '#d97706'
    },
    unpaid: {
        label: 'غير مدفوع (عند الاستلام)',
        badgeClass: 'badge-unpaid',
        color: '#dc2626'
    }
};

/**
 * Arabic payment methods
 */
const PAYMENT_METHOD_MAP = {
    cash: 'نقداً',
    card: 'شبكة / بطاقة مدى',
    transfer: 'تحويل بنكي',
    credit: 'آجل / حساب عميل'
};

/**
 * Format currency amount with currency symbol
 */
function formatCurrency(amount, symbol = 'ر.س') {
    const num = parseFloat(amount || 0);
    return `${num.toFixed(2)} ${symbol}`;
}

/**
 * Format date in Arabic localized format
 */
function formatDateArabic(dateInput, includeTime = true) {
    if (!dateInput) return '-';
    const date = new Date(dateInput);
    if (isNaN(date.getTime())) return '-';

    const options = {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        ...(includeTime ? { hour: '2-digit', minute: '2-digit', hour12: true } : {})
    };
    return new Intl.DateTimeFormat('ar-SA', options).format(date);
}

module.exports = {
    generateOrderNumber,
    STATUS_MAP,
    PAYMENT_STATUS_MAP,
    PAYMENT_METHOD_MAP,
    formatCurrency,
    formatDateArabic,
};
