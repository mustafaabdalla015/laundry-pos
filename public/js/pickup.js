/**
 * Pickup Settlement Desk Controller (تسليم الطلبات والتحصيل)
 */

let activePickupOrder = null;

function initPickupDesk() {
    const input = document.getElementById('pickup-search-input');
    if (input) {
        input.focus();
        input.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                searchPickupOrders();
            }
        });
    }
}

async function searchPickupOrders() {
    const input = document.getElementById('pickup-search-input');
    const query = input?.value.trim();
    if (!query) {
        showToast('يرجى إدخال أو مسح رقم الطلب أو هاتف العميل', 'info');
        return;
    }

    try {
        const res = await api.get(`/api/orders/lookup?query=${encodeURIComponent(query)}`);
        const results = res.results || [];

        const resultsContainer = document.getElementById('pickup-search-results');
        const detailContainer = document.getElementById('pickup-active-order-box');

        if (results.length === 0) {
            resultsContainer.innerHTML = '<div style="padding:16px;text-align:center;color:#64748b;">لم يتم العثور على أي طلب يطابق هذا البحث أو الباركود.</div>';
            resultsContainer.style.display = 'block';
            detailContainer.style.display = 'none';
            return;
        }

        if (results.length === 1) {
            // Direct load
            resultsContainer.style.display = 'none';
            loadPickupOrderDetails(results[0].id);
        } else {
            // Multiple results
            resultsContainer.innerHTML = `
                <div style="font-weight:700;margin-bottom:8px;font-size:13px;color:#475569;">تم العثور على ${results.length} طلبات مطابقة:</div>
                <div style="display:flex;flex-direction:column;gap:6px;">
                    ${results.map(r => `
                        <div class="card-item" style="padding:10px 14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;" onclick="loadPickupOrderDetails(${r.id})">
                            <div>
                                <strong>${r.order_number}</strong> - 👤 ${escapeHtml(r.customer_name)} (📞 ${escapeHtml(r.customer_phone)})
                            </div>
                            <div>
                                <span class="badge ${r.status_info?.badgeClass || ''}">${r.status_info?.label || r.status}</span>
                                <span class="badge ${r.payment_status_info?.badgeClass || ''}">${r.payment_status_info?.label || r.payment_status}</span>
                            </div>
                        </div>
                    `).join('')}
                </div>
            `;
            resultsContainer.style.display = 'block';
            detailContainer.style.display = 'none';
        }
    } catch (err) {
        showToast(err.message || 'فشل في البحث عن الطلب', 'error');
    }
}

async function loadPickupOrderDetails(orderId) {
    try {
        const res = await api.get(`/api/orders/${orderId}`);
        activePickupOrder = res.order;

        const resultsContainer = document.getElementById('pickup-search-results');
        const detailContainer = document.getElementById('pickup-active-order-box');
        if (resultsContainer) resultsContainer.style.display = 'none';
        if (detailContainer) detailContainer.style.display = 'block';

        renderActivePickupOrder();
    } catch (err) {
        showToast('فشل في تحميل بيانات الطلب', 'error');
    }
}

function renderActivePickupOrder() {
    if (!activePickupOrder) return;
    const order = activePickupOrder;
    const currency = window.shopCurrency || 'ر.س';

    const container = document.getElementById('pickup-active-order-box');
    const remaining = parseFloat(order.remaining_balance);
    const isFullyPaid = remaining <= 0;
    const isDelivered = order.status === 'delivered';

    let itemsTable = (order.items || []).map(i => `
        <tr>
            <td>
                <strong>${escapeHtml(i.item_name)}</strong> (${escapeHtml(i.service_type)})
                ${i.condition_notes ? `<div style="font-size:11.5px;color:#d97706;">⚠️ ملاحظة: ${escapeHtml(i.condition_notes)}</div>` : ''}
            </td>
            <td style="text-align:center;">${i.quantity}</td>
            <td style="text-align:center;">${parseFloat(i.unit_price).toFixed(2)}</td>
            <td style="text-align:left;">${parseFloat(i.line_total).toFixed(2)} ${currency}</td>
        </tr>
    `).join('');

    container.innerHTML = `
        <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:22px;box-shadow:var(--shadow-sm);">
            <!-- Top Banner -->
            <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:14px;margin-bottom:16px;">
                <div>
                    <h2 style="font-size:20px;font-weight:800;color:#0f172a;">طلب رقم: ${order.order_number}</h2>
                    <div style="font-size:12.5px;color:#64748b;">تاريخ الطلب: ${new Date(order.created_at).toLocaleString('ar-SA')}</div>
                </div>
                <div style="display:flex;gap:8px;">
                    <span class="badge ${order.status_info?.badgeClass || ''}" style="font-size:13px;padding:6px 12px;">
                        حالة العمل: ${order.status_info?.label || order.status}
                    </span>
                    <span class="badge ${order.payment_status_info?.badgeClass || ''}" style="font-size:13px;padding:6px 12px;">
                        ${order.payment_status_info?.label || order.payment_status}
                    </span>
                </div>
            </div>

            <!-- Customer Details Card -->
            <div style="background:#f8fafc;border-radius:8px;padding:14px;margin-bottom:16px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px;">
                <div>
                    <div style="font-size:12px;color:#64748b;">بيانات العميل</div>
                    <div style="font-size:16px;font-weight:800;color:#0f172a;">👤 ${escapeHtml(order.customer_name)}</div>
                    <div style="font-size:13px;color:#334155;">📞 ${escapeHtml(order.customer_phone)}</div>
                </div>
                <div>
                    <div style="font-size:12px;color:#64748b;">موعد التسليم المتوقع</div>
                    <div style="font-size:14px;font-weight:700;">🕒 ${new Date(order.expected_delivery_date).toLocaleString('ar-SA')}</div>
                </div>
                <div>
                    <button class="btn btn-sm btn-outline" onclick="openReceiptModal(${order.id})">🖨️ طباعة الفاتورة</button>
                </div>
            </div>

            <!-- Items -->
            <div style="margin-bottom:18px;">
                <h4 style="font-size:14px;font-weight:700;margin-bottom:8px;">محتويات الملابس والخدمات (${order.total_items} قطعة):</h4>
                <div class="table-responsive">
                    <table class="data-table" style="font-size:13px;">
                        <thead>
                            <tr>
                                <th>القطعة / الخدمة</th>
                                <th style="text-align:center;">العدد</th>
                                <th style="text-align:center;">السعر</th>
                                <th style="text-align:left;">الإجمالي</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${itemsTable}
                        </tbody>
                    </table>
                </div>
            </div>

            <!-- Financial Summary Box -->
            <div style="background:#f1f5f9;border-radius:8px;padding:16px;margin-bottom:20px;display:grid;grid-template-columns:repeat(3, 1fr);gap:14px;text-align:center;">
                <div>
                    <div style="font-size:12px;color:#64748b;">إجمالي الفاتورة</div>
                    <div style="font-size:18px;font-weight:800;">${parseFloat(order.total_amount).toFixed(2)} ${currency}</div>
                </div>
                <div>
                    <div style="font-size:12px;color:#64748b;">المدفوع مسبقاً</div>
                    <div style="font-size:18px;font-weight:800;color:#16a34a;">${parseFloat(order.paid_amount).toFixed(2)} ${currency}</div>
                </div>
                <div>
                    <div style="font-size:12px;color:#64748b;">المتبقي للتحصيل</div>
                    <div style="font-size:20px;font-weight:900;color:${remaining > 0 ? '#dc2626' : '#16a34a'};">
                        ${remaining.toFixed(2)} ${currency}
                    </div>
                </div>
            </div>

            <!-- Action Area -->
            ${isDelivered ? `
                <div style="background:#dcfce7;border:1px solid #86efac;color:#15803d;padding:14px;border-radius:8px;text-align:center;font-weight:700;">
                    ✅ تم تسليم هذا الطلب للعميل بنجاح بتاريخ: ${order.delivered_at ? new Date(order.delivered_at).toLocaleString('ar-SA') : 'سابقاً'}
                </div>
            ` : `
                <div style="border-top:1px solid #e2e8f0;padding-top:18px;">
                    ${remaining > 0 ? `
                        <div style="background:#fef2f2;border:1px solid #fecaca;padding:14px;border-radius:8px;margin-bottom:16px;">
                            <div style="font-weight:800;color:#991b1b;margin-bottom:8px;">تحصيل المبلغ المتبقي عند الاستلام:</div>
                            <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;">
                                <div style="flex:1;min-width:140px;">
                                    <label class="form-label">المبلغ المحصل الآن:</label>
                                    <input type="number" step="0.5" id="pickup-collect-amount" class="form-control" value="${remaining.toFixed(2)}">
                                </div>
                                <div style="flex:1;min-width:140px;">
                                    <label class="form-label">طريقة الدفع:</label>
                                    <select id="pickup-payment-method" class="form-control">
                                        <option value="cash">نقداً (كاش)</option>
                                        <option value="card">شبكة / مدى</option>
                                        <option value="transfer">تحويل بنكي</option>
                                    </select>
                                </div>
                                <div style="flex:2;min-width:200px;">
                                    <label class="form-label">ملاحظات التحصيل:</label>
                                    <input type="text" id="pickup-notes" class="form-control" placeholder="ملاحظات اختيارية">
                                </div>
                            </div>
                        </div>

                        <button class="btn btn-primary btn-lg btn-block" onclick="executePickupSettlement(${order.id})">
                            💰 تحصيل المبلغ المتبقي (${remaining.toFixed(2)} ${currency}) وتسليم الملابس للعميل 🤝
                        </button>
                    ` : `
                        <button class="btn btn-success btn-lg btn-block" onclick="executeDirectDelivery(${order.id})">
                            ✅ تسليم الملابس للعميل (الطلب مدفوع بالكامل مسبقاً) 🤝
                        </button>
                    `}
                </div>
            `}
        </div>
    `;
}

async function executePickupSettlement(orderId) {
    try {
        const amountInput = document.getElementById('pickup-collect-amount');
        const methodSelect = document.getElementById('pickup-payment-method');
        const notesInput = document.getElementById('pickup-notes');

        const amount = parseFloat(amountInput?.value || 0);
        const payment_method = methodSelect?.value || 'cash';
        const notes = notesInput?.value || '';

        const res = await api.post(`/api/orders/${orderId}/settle-pickup`, {
            amount,
            payment_method,
            notes
        });

        showToast(res.message || 'تم تسليم الطلب وتحصيل المبلغ بنجاح', 'success');

        // Reload order
        await loadPickupOrderDetails(orderId);

        // Offer to reprint updated receipt
        openReceiptModal(orderId);
    } catch (err) {
        showToast(err.message || 'فشل في تسليم الطلب', 'error');
    }
}

async function executeDirectDelivery(orderId) {
    try {
        const res = await api.post(`/api/orders/${orderId}/settle-pickup`, {
            amount: 0,
            payment_method: 'cash',
            notes: 'تسليم مباشر - خالص الحساب'
        });

        showToast(res.message || 'تم تسليم الطلب للعميل بنجاح', 'success');
        await loadPickupOrderDetails(orderId);
    } catch (err) {
        showToast(err.message || 'فشل في تحديث حالة التسليم', 'error');
    }
}

window.initPickupDesk = initPickupDesk;
window.searchPickupOrders = searchPickupOrders;
window.loadPickupOrderDetails = loadPickupOrderDetails;
window.executePickupSettlement = executePickupSettlement;
window.executeDirectDelivery = executeDirectDelivery;
