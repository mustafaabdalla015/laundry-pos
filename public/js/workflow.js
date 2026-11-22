/**
 * Workflow and Operations Board (Kanban & Order Stages Tracker)
 */

async function loadWorkflowBoard() {
    try {
        const res = await api.get('/api/orders/board');
        const board = res.board || {};

        renderKanbanColumn('received', board.received || []);
        renderKanbanColumn('washing', board.washing || []);
        renderKanbanColumn('ironing', board.ironing || []);
        renderKanbanColumn('ready', board.ready || []);
    } catch (err) {
        showToast(err.message || 'فشل في تحميل لوحة متابعة العمليات', 'error');
    }
}

function renderKanbanColumn(statusKey, orders) {
    const colCount = document.getElementById(`kanban-count-${statusKey}`);
    const colBody = document.getElementById(`kanban-cards-${statusKey}`);

    if (colCount) colCount.innerText = orders.length;
    if (!colBody) return;

    if (orders.length === 0) {
        colBody.innerHTML = `
            <div style="text-align:center; padding:30px 10px; color:#94a3b8; font-size:12.5px;">
                لا توجد طلبات في هذه المرحلة
            </div>
        `;
        return;
    }

    const currency = window.shopCurrency || 'ر.س';

    colBody.innerHTML = orders.map(order => {
        const deliveryDate = new Date(order.expected_delivery_date);
        const isOverdue = deliveryDate < new Date();
        const dateStr = deliveryDate.toLocaleString('ar-SA', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });

        let nextActionBtn = '';
        if (statusKey === 'received') {
            nextActionBtn = `<button class="btn btn-sm btn-outline" style="color:#7c3aed;border-color:#7c3aed;" onclick="event.stopPropagation(); advanceOrderStatus(${order.id}, 'washing')">غسيل 🧼 ⬅️</button>`;
        } else if (statusKey === 'washing') {
            nextActionBtn = `<button class="btn btn-sm btn-outline" style="color:#d97706;border-color:#d97706;" onclick="event.stopPropagation(); advanceOrderStatus(${order.id}, 'ironing')">كي 👔 ⬅️</button>`;
        } else if (statusKey === 'ironing') {
            nextActionBtn = `<button class="btn btn-sm btn-success" onclick="event.stopPropagation(); advanceOrderStatus(${order.id}, 'ready')">جاهز ✨ ⬅️</button>`;
        } else if (statusKey === 'ready') {
            nextActionBtn = `<button class="btn btn-sm btn-primary" onclick="event.stopPropagation(); goToPickupDesk('${order.order_number}')">تسليم 🤝</button>`;
        }

        return `
            <div class="order-kanban-card ${isOverdue ? 'overdue' : ''}" onclick="openOrderDetailsModal(${order.id})">
                <div class="card-top">
                    <span class="order-num-chip">${order.order_number}</span>
                    <span class="badge ${order.payment_status_info?.badgeClass || 'badge-unpaid'}">
                        ${order.payment_status_info?.label || order.payment_status}
                    </span>
                </div>

                <div>
                    <div class="card-customer">👤 ${escapeHtml(order.customer_name)}</div>
                    <div class="card-phone">📞 ${escapeHtml(order.customer_phone)}</div>
                </div>

                <div class="card-meta-row">
                    <span>${order.total_items} قطعة | <strong>${parseFloat(order.total_amount).toFixed(2)} ${currency}</strong></span>
                    <span style="${isOverdue ? 'color:#dc2626;font-weight:bold;' : ''}">
                        ${isOverdue ? '⚠️ متأخر! ' : '🕒 '} ${dateStr}
                    </span>
                </div>

                ${order.remaining_balance > 0 ? `
                <div style="font-size:11.5px;color:#dc2626;font-weight:600;">
                    متبقي عليه: ${parseFloat(order.remaining_balance).toFixed(2)} ${currency}
                </div>` : ''}

                <div style="display:flex; justify-content:space-between; align-items:center; margin-top:4px;">
                    <button class="btn btn-sm btn-outline" onclick="event.stopPropagation(); openReceiptModal(${order.id})" title="طباعة الفاتورة">🖨️</button>
                    ${nextActionBtn}
                </div>
            </div>
        `;
    }).join('');
}

/**
 * Move order to next stage
 */
async function advanceOrderStatus(orderId, newStatus) {
    try {
        const res = await api.patch(`/api/orders/${orderId}/status`, { status: newStatus });
        showToast(res.message, 'success');
        loadWorkflowBoard();
    } catch (err) {
        showToast(err.message || 'فشل في تحديث مرحلة الطلب', 'error');
    }
}

/**
 * Quick navigate to Pickup settlement desk
 */
function goToPickupDesk(orderNumber) {
    window.switchTab('pickup');
    const input = document.getElementById('pickup-search-input');
    if (input) {
        input.value = orderNumber;
        searchPickupOrders();
    }
}

window.loadWorkflowBoard = loadWorkflowBoard;
window.advanceOrderStatus = advanceOrderStatus;
window.goToPickupDesk = goToPickupDesk;
