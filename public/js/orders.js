/**
 * Orders Archive & Detailed View Controller
 */

let allOrdersList = [];

async function loadOrdersArchive() {
    try {
        const search = document.getElementById('orders-filter-search')?.value || '';
        const status = document.getElementById('orders-filter-status')?.value || '';
        const payment_status = document.getElementById('orders-filter-payment')?.value || '';

        let query = `/api/orders?limit=100`;
        if (search) query += `&search=${encodeURIComponent(search)}`;
        if (status) query += `&status=${encodeURIComponent(status)}`;
        if (payment_status) query += `&payment_status=${encodeURIComponent(payment_status)}`;

        const res = await api.get(query);
        allOrdersList = res.orders || [];

        renderOrdersTable();
    } catch (err) {
        showToast(err.message || 'فشل في تحميل سجل الطلبات', 'error');
    }
}

function renderOrdersTable() {
    const tbody = document.getElementById('orders-table-body');
    if (!tbody) return;

    if (allOrdersList.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:30px;color:#94a3b8;">لا توجد طلبات تطابق الفلتر المحدد.</td></tr>`;
        return;
    }

    const currency = window.shopCurrency || 'ر.س';
    const isAdmin = window.currentUser?.role === 'admin';

    tbody.innerHTML = allOrdersList.map(order => {
        const orderDate = new Date(order.created_at).toLocaleString('ar-SA', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        const deliveryDate = new Date(order.expected_delivery_date).toLocaleString('ar-SA', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });

        return `
            <tr>
                <td><strong>${order.order_number}</strong></td>
                <td>
                    <div style="font-weight:700;">${escapeHtml(order.customer_name)}</div>
                    <div style="font-size:11.5px;color:#64748b;">${escapeHtml(order.customer_phone)}</div>
                </td>
                <td style="text-align:center;">${order.total_items} قطعة</td>
                <td>
                    <div><strong>${parseFloat(order.total_amount).toFixed(2)} ${currency}</strong></div>
                    ${order.remaining_balance > 0 ? `<div style="font-size:11.5px;color:#dc2626;">متبقي: ${parseFloat(order.remaining_balance).toFixed(2)}</div>` : '<div style="font-size:11.5px;color:#16a34a;">خالص</div>'}
                </td>
                <td>
                    <span class="badge ${order.status_info?.badgeClass || ''}">
                        ${order.status_info?.label || order.status}
                    </span>
                </td>
                <td>
                    <span class="badge ${order.payment_status_info?.badgeClass || ''}">
                        ${order.payment_status_info?.label || order.payment_status}
                    </span>
                </td>
                <td style="font-size:12px;color:#475569;">
                    <div>استلام: ${orderDate}</div>
                    <div>تسليم: ${deliveryDate}</div>
                </td>
                <td>
                    <div style="display:flex;gap:4px;">
                        <button class="btn btn-sm btn-outline" onclick="openOrderDetailsModal(${order.id})" title="عرض التفاصيل">عرض</button>
                        <button class="btn btn-sm btn-outline" onclick="openReceiptModal(${order.id})" title="طباعة الفاتورة"></button>
                        ${isAdmin ? `<button class="btn btn-sm btn-outline" style="color:#dc2626;" onclick="deleteOrderConfirm(${order.id}, '${order.order_number}')" title="حذف الطلب">حذف</button>` : ''}
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

/**
 * Open full Order Details modal
 */
async function openOrderDetailsModal(orderId) {
    try {
        const modal = document.getElementById('order-details-modal');
        const content = document.getElementById('order-details-content');
        content.innerHTML = '<div style="text-align:center;padding:30px;">جاري تحميل التفاصيل...</div>';
        modal.classList.add('show');

        const res = await api.get(`/api/orders/${orderId}`);
        const order = res.order;
        const currency = window.shopCurrency || 'ر.س';

        let itemsHtml = (order.items || []).map(i => `
            <tr>
                <td>
                    <strong>${escapeHtml(i.item_name)}</strong>
                    <div style="font-size:11px;color:#64748b;">${escapeHtml(i.service_type)}</div>
                    ${i.condition_notes ? `<div style="font-size:11.5px;color:#d97706;margin-top:2px;">تنبيه: ملاحظة القطعة: ${escapeHtml(i.condition_notes)}</div>` : ''}
                </td>
                <td style="text-align:center;">${i.quantity}</td>
                <td style="text-align:center;">${parseFloat(i.unit_price).toFixed(2)}</td>
                <td style="text-align:left;">${parseFloat(i.line_total).toFixed(2)} ${currency}</td>
            </tr>
        `).join('');

        let paymentsHtml = (order.payments || []).map(p => `
            <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px dotted #e2e8f0;font-size:12.5px;">
                <span>${new Date(p.created_at).toLocaleString('ar-SA')} - ${p.method_label} (${p.notes || ''})</span>
                <strong>${parseFloat(p.amount).toFixed(2)} ${currency}</strong>
            </div>
        `).join('') || '<div style="color:#94a3b8;font-size:12px;">لم يتم تسجيل أي مدفوعات نقدية بعد.</div>';

        let historyHtml = (order.history || []).map(h => `
            <div style="display:flex;gap:10px;font-size:12px;padding:4px 0;border-bottom:1px dashed #f1f5f9;">
                <span style="color:#64748b;">${new Date(h.created_at).toLocaleString('ar-SA')}</span>
                <span><strong>${h.new_status_label}</strong>: ${escapeHtml(h.notes || '')} ${h.changed_by_name ? `(الموظف: ${escapeHtml(h.changed_by_name)})` : ''}</span>
            </div>
        `).join('');

        content.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
                <div>
                    <h3 style="font-size:18px;font-weight:800;">طلب رقم: ${order.order_number}</h3>
                    <div style="font-size:12px;color:#64748b;">العميل: ${escapeHtml(order.customer_name)} | هاتف: ${escapeHtml(order.customer_phone)}</div>
                </div>
                <div style="display:flex;gap:6px;">
                    <button class="btn btn-sm btn-primary" onclick="openReceiptModal(${order.id})">طباعة الفاتورة</button>
                    ${order.status === 'ready' || order.remaining_balance > 0 ? `<button class="btn btn-sm btn-success" onclick="closeOrderDetailsModal(); goToPickupDesk('${order.order_number}')">تسليم وتحصيل </button>` : ''}
                </div>
            </div>

            <div class="responsive-grid-2 gap-sm" style="margin-bottom:16px;background:#f8fafc;padding:12px;border-radius:8px;">
                <div>
                    <div><strong>الحالة الحالية:</strong> <span class="badge ${order.status_info?.badgeClass || ''}">${order.status_info?.label || order.status}</span></div>
                    <div style="margin-top:4px;"><strong>حالة السداد:</strong> <span class="badge ${order.payment_status_info?.badgeClass || ''}">${order.payment_status_info?.label || order.payment_status}</span></div>
                    <div style="margin-top:4px;"><strong>تاريخ الاستلام:</strong> ${new Date(order.created_at).toLocaleString('ar-SA')}</div>
                </div>
                <div>
                    <div><strong>الإجمالي:</strong> ${parseFloat(order.total_amount).toFixed(2)} ${currency}</div>
                    <div style="margin-top:4px;"><strong>المدفوع:</strong> ${parseFloat(order.paid_amount).toFixed(2)} ${currency}</div>
                    <div style="margin-top:4px;color:${order.remaining_balance > 0 ? '#dc2626' : '#16a34a'};"><strong>المتبقي:</strong> ${parseFloat(order.remaining_balance).toFixed(2)} ${currency}</div>
                </div>
            </div>

            <!-- Items Table -->
            <div style="margin-bottom:16px;">
                <h4 style="font-size:13.5px;font-weight:700;margin-bottom:6px;">بنود الملابس (${order.total_items} قطعة):</h4>
                <div class="table-responsive">
                    <table class="data-table" style="font-size:12.5px;">
                        <thead>
                            <tr>
                                <th>القطعة / الخدمة والملاحظات</th>
                                <th style="text-align:center;">العدد</th>
                                <th style="text-align:center;">السعر</th>
                                <th style="text-align:left;">المجموع</th>
                            </tr>
                        </thead>
                        <tbody>${itemsHtml}</tbody>
                    </table>
                </div>
            </div>

            <!-- Manual Status Changer -->
            <div style="background:#f1f5f9;padding:12px;border-radius:8px;margin-bottom:16px;">
                <div style="font-weight:700;font-size:13px;margin-bottom:6px;">تغيير مرحلة الطلب يدوياً:</div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    <button class="btn btn-sm btn-outline" onclick="changeOrderStageModal(${order.id}, 'received')">مستلم</button>
                    <button class="btn btn-sm btn-outline" style="color:#7c3aed;" onclick="changeOrderStageModal(${order.id}, 'washing')">قيد الغسيل </button>
                    <button class="btn btn-sm btn-outline" style="color:#d97706;" onclick="changeOrderStageModal(${order.id}, 'ironing')">قيد الكي </button>
                    <button class="btn btn-sm btn-outline" style="color:#16a34a;" onclick="changeOrderStageModal(${order.id}, 'ready')">جاهز للاستلام </button>
                    <button class="btn btn-sm btn-outline" style="color:#475569;" onclick="changeOrderStageModal(${order.id}, 'delivered')">تم التسليم </button>
                    <button class="btn btn-sm btn-outline" style="color:#dc2626;" onclick="changeOrderStageModal(${order.id}, 'cancelled')">إلغاء الطلب </button>
                </div>
            </div>

            <!-- Payments & History -->
            <div class="responsive-grid-2 gap-md">
                <div style="background:#ffffff;border:1px solid #e2e8f0;padding:12px;border-radius:8px;">
                    <h5 style="font-size:13px;font-weight:700;margin-bottom:6px;">سجل الدفعات والتحصيلات:</h5>
                    ${paymentsHtml}
                </div>
                <div style="background:#ffffff;border:1px solid #e2e8f0;padding:12px;border-radius:8px;">
                    <h5 style="font-size:13px;font-weight:700;margin-bottom:6px;">سجل مراحل العمل (Audit Trail):</h5>
                    ${historyHtml}
                </div>
            </div>
        `;
    } catch (err) {
        showToast('فشل في عرض تفاصيل الطلب', 'error');
    }
}

async function changeOrderStageModal(orderId, newStatus) {
    try {
        const res = await api.patch(`/api/orders/${orderId}/status`, { status: newStatus });
        showToast(res.message, 'success');
        openOrderDetailsModal(orderId);
        loadOrdersArchive();
    } catch (err) {
        showToast(err.message || 'فشل في تغيير المرحلة', 'error');
    }
}

function closeOrderDetailsModal() {
    document.getElementById('order-details-modal')?.classList.remove('show');
}

async function deleteOrderConfirm(orderId, orderNum) {
    if (!confirm(`هل أنت متأكد من حذف الطلب رقم ${orderNum} نهائياً؟ سيتم حذف جميع بنوده وسجلاته.`)) {
        return;
    }

    try {
        const res = await api.delete(`/api/orders/${orderId}`);
        showToast(res.message, 'success');
        loadOrdersArchive();
    } catch (err) {
        showToast(err.message || 'فشل في حذف الطلب', 'error');
    }
}

window.loadOrdersArchive = loadOrdersArchive;
window.renderOrdersTable = renderOrdersTable;
window.openOrderDetailsModal = openOrderDetailsModal;
window.closeOrderDetailsModal = closeOrderDetailsModal;
window.changeOrderStageModal = changeOrderStageModal;
window.deleteOrderConfirm = deleteOrderConfirm;
