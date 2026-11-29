/**
 * Thermal Receipt Printing Controller (80mm & 58mm Arabic RTL)
 */

let currentReceiptData = null;
let currentPaperSize = '80mm';

/**
 * Open and render receipt modal
 */
async function openReceiptModal(orderId, paperSize = null) {
    try {
        const modal = document.getElementById('receipt-modal');
        const previewContainer = document.getElementById('receipt-preview-content');
        
        previewContainer.innerHTML = '<div style="text-align:center;padding:40px;color:#fff;">جاري تحميل بيانات الفاتورة...</div>';
        modal.classList.add('show');

        const res = await api.get(`/api/orders/${orderId}/receipt`);
        currentReceiptData = res.receipt;

        // Use shop preference or argument
        currentPaperSize = paperSize || currentReceiptData.shop?.paper_size || '80mm';

        renderReceiptHTML();
    } catch (err) {
        showToast(err.message || 'فشل في تحميل بيانات الفاتورة', 'error');
    }
}

/**
 * Switch paper size between 80mm and 58mm
 */
function setReceiptPaperSize(size) {
    currentPaperSize = size;
    renderReceiptHTML();
}

/**
 * Render Receipt HTML into DOM
 */
function renderReceiptHTML() {
    if (!currentReceiptData) return;

    const { shop, order } = currentReceiptData;
    const is58mm = currentPaperSize === '58mm';
    const currency = shop.currency_symbol || 'ر.س';

    // Format dates in Arabic
    const orderDate = new Date(order.created_at).toLocaleString('ar-SA', {
        year: 'numeric', month: 'numeric', day: 'numeric',
        hour: '2-digit', minute: '2-digit', hour12: true
    });
    
    const deliveryDate = new Date(order.expected_delivery_date).toLocaleString('ar-SA', {
        year: 'numeric', month: 'numeric', day: 'numeric',
        hour: '2-digit', minute: '2-digit', hour12: true
    });

    // Build items rows
    let itemsRows = '';
    (order.items || []).forEach((item, idx) => {
        const conditionNoteHtml = item.condition_notes 
            ? `<span class="receipt-item-condition">ملاحظة: ${escapeHtml(item.condition_notes)}</span>` 
            : '';

        itemsRows += `
            <tr>
                <td>
                    <strong>${escapeHtml(item.item_name)}</strong>
                    <div style="font-size:10px;color:#555;">${escapeHtml(item.service_type)}</div>
                    ${conditionNoteHtml}
                </td>
                <td class="text-center">${item.quantity}</td>
                <td class="text-center">${parseFloat(item.unit_price).toFixed(2)}</td>
                <td class="text-left">${parseFloat(item.line_total).toFixed(2)}</td>
            </tr>
        `;
    });

    // Payment status badge
    let paymentBadgeText = 'غير مدفوع (عند الاستلام)';
    if (order.payment_status === 'paid') paymentBadgeText = 'مدفوع بالكامل';
    else if (order.payment_status === 'partial') paymentBadgeText = 'مدفوع جزئياً (عربون)';

    // Workflow status label
    const statusLabels = {
        received: 'مستلم',
        washing: 'قيد الغسيل',
        ironing: 'قيد الكي',
        ready: 'جاهز للاستلام',
        delivered: 'تم التسليم',
        cancelled: 'ملغي'
    };
    const orderStatusText = statusLabels[order.status] || order.status;

    const receiptHtml = `
        <div class="receipt-paper ${is58mm ? 'paper-58mm' : 'paper-80mm'}">
            <!-- Header -->
            <div class="receipt-header">
                
                <div class="receipt-shop-name">${escapeHtml(shop.shop_name || 'مغسلة ملابس')}</div>
                <div class="receipt-shop-info">الهاتف: ${escapeHtml(shop.phone || '')}</div>
                <div class="receipt-shop-info">العنوان: ${escapeHtml(shop.address || '')}</div>
                ${shop.tax_number ? `<div class="receipt-shop-info">الرقم الضريبي: ${escapeHtml(shop.tax_number)}</div>` : ''}
            </div>

            <!-- Title Box -->
            <div class="receipt-title-box">
                فاتورة استلام ملابس / إيصال مغسلة
            </div>

            <!-- Barcode & Order Number -->
            <div class="receipt-barcode-box">
                ${order.barcode_svg || ''}
                <div class="receipt-order-num-text">${order.order_number}</div>
            </div>

            <!-- Meta Details -->
            <div class="receipt-meta-grid">
                <div class="receipt-meta-row">
                    <span class="label">تاريخ الاستلام:</span>
                    <span>${orderDate}</span>
                </div>
                <div class="receipt-meta-row">
                    <span class="label">موعد التسليم المتوقع:</span>
                    <span><strong>${deliveryDate}</strong></span>
                </div>
                <div class="receipt-meta-row">
                    <span class="label">العميل:</span>
                    <span><strong>${escapeHtml(order.customer_name)}</strong></span>
                </div>
                <div class="receipt-meta-row">
                    <span class="label">رقم الهاتف:</span>
                    <span>${escapeHtml(order.customer_phone)}</span>
                </div>
                ${order.creator_name ? `
                <div class="receipt-meta-row">
                    <span class="label">الموظف:</span>
                    <span>${escapeHtml(order.creator_name)}</span>
                </div>` : ''}
                <div class="receipt-meta-row">
                    <span class="label">حالة الطلب:</span>
                    <span><strong>${orderStatusText}</strong></span>
                </div>
            </div>

            <!-- Items Table -->
            <table class="receipt-table">
                <thead>
                    <tr>
                        <th>القطعة / الخدمة</th>
                        <th class="text-center">العدد</th>
                        <th class="text-center">السعر</th>
                        <th class="text-left">الإجمالي</th>
                    </tr>
                </thead>
                <tbody>
                    ${itemsRows}
                </tbody>
            </table>

            <!-- Totals -->
            <div class="receipt-totals">
                <div class="receipt-total-row">
                    <span>عدد القطع الإجمالي:</span>
                    <span><strong>${order.total_items} قطعة</strong></span>
                </div>
                <div class="receipt-total-row">
                    <span>المجموع الفرعي:</span>
                    <span>${parseFloat(order.subtotal).toFixed(2)} ${currency}</span>
                </div>
                ${parseFloat(order.discount) > 0 ? `
                <div class="receipt-total-row">
                    <span>الخصم:</span>
                    <span>- ${parseFloat(order.discount).toFixed(2)} ${currency}</span>
                </div>` : ''}
                ${parseFloat(order.tax_amount) > 0 ? `
                <div class="receipt-total-row">
                    <span>ضريبة القيمة المضافة:</span>
                    <span>${parseFloat(order.tax_amount).toFixed(2)} ${currency}</span>
                </div>` : ''}
                <div class="receipt-total-row receipt-grand-total">
                    <span>المبلغ الإجمالي:</span>
                    <span>${parseFloat(order.total_amount).toFixed(2)} ${currency}</span>
                </div>
                <div class="receipt-total-row">
                    <span>المبلغ المدفوع:</span>
                    <span>${parseFloat(order.paid_amount).toFixed(2)} ${currency}</span>
                </div>
                <div class="receipt-total-row receipt-balance-row">
                    <span>المتبقي للتحصيل:</span>
                    <span>${parseFloat(order.remaining_balance).toFixed(2)} ${currency}</span>
                </div>
            </div>

            <!-- Payment Badge -->
            <div class="receipt-status-badge">
                ${paymentBadgeText}
            </div>

            <!-- QR Code -->
            ${order.qr_code_url ? `
            <div class="receipt-qr-box">
                <img src="${order.qr_code_url}" alt="QR Code" />
                <div style="font-size:9.5px;color:#555;">امسح الرمز لتتبع واستلام الطلب</div>
            </div>` : ''}

            <!-- Footer Notes -->
            <div class="receipt-footer-text">
                ${escapeHtml(shop.receipt_footer || 'شكراً لزيارتكم!')}
            </div>
        </div>
    `;

    // Render in modal preview only
    const previewContainer = document.getElementById('receipt-preview-content');
    if (previewContainer) {
        previewContainer.innerHTML = receiptHtml;
    }

    // Keep a hidden copy for the print window to clone
    let printSection = document.getElementById('print-section');
    if (!printSection) {
        printSection = document.createElement('div');
        printSection.id = 'print-section';
        printSection.style.display = 'none';
        document.body.appendChild(printSection);
    }
    printSection.innerHTML = receiptHtml;

    // Update paper size buttons
    const btn80 = document.getElementById('btn-receipt-80mm');
    const btn58 = document.getElementById('btn-receipt-58mm');
    if (btn80 && btn58) {
        btn80.classList.toggle('active', currentPaperSize === '80mm');
        btn58.classList.toggle('active', currentPaperSize === '58mm');
    }
}

/**
 * Execute native print — opens a dedicated print window with receipt HTML only
 */
function printReceipt() {
    if (!currentReceiptData) return;

    const printSection = document.getElementById('print-section');
    const receiptHTML = printSection ? printSection.innerHTML : '';

    // Grab the receipt CSS link href so the popup can load it
    const receiptCssLink = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
        .find(l => l.href && l.href.includes('receipt.css'));
    const receiptCssHref = receiptCssLink ? receiptCssLink.href : '/css/receipt.css';

    const googleFontLink = `<link rel="preconnect" href="https://fonts.googleapis.com">
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap" rel="stylesheet">`;

    const printWin = window.open('', '_blank', 'width=400,height=700,toolbar=0,menubar=0,scrollbars=1');
    if (!printWin) {
        showToast('يرجى السماح بالنوافذ المنبثقة لطباعة الفاتورة', 'error');
        return;
    }

    printWin.document.write(`<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>فاتورة - ${currentReceiptData.order?.order_number || ''}</title>
    ${googleFontLink}
    <link rel="stylesheet" href="${receiptCssHref}">
    <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
            background: #fff;
            font-family: 'Cairo', sans-serif;
            direction: rtl;
            margin: 0;
            padding: 0;
        }
        @media print {
            body * { visibility: visible !important; }
            @page { margin: 0; size: auto; }
        }
    </style>
</head>
<body>
    ${receiptHTML}
    <script>
        window.onload = function() {
            setTimeout(function() {
                window.print();
                window.onafterprint = function() { window.close(); };
            }, 600);
        };
    <\/script>
</body>
</html>`);

    printWin.document.close();
}

function closeReceiptModal() {
    const modal = document.getElementById('receipt-modal');
    if (modal) modal.classList.remove('show');
}

function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

window.openReceiptModal = openReceiptModal;
window.setReceiptPaperSize = setReceiptPaperSize;
window.printReceipt = printReceipt;
window.closeReceiptModal = closeReceiptModal;
