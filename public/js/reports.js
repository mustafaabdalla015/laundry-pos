/**
 * Accounting, Expenses, and Reports Dashboard Controller
 */

let currentReportPeriod = 'today';

async function initReportsDashboard() {
    await loadDashboardSummary();
    await setReportPeriod('month');
    await loadOverdueOrdersReport();
}

/**
 * Load high level KPIs summary (today's stats & totals)
 */
async function loadDashboardSummary() {
    try {
        const res = await api.get('/api/reports/dashboard');
        const s = res.summary;
        const currency = window.shopCurrency || 'ر.س';

        // KPI values
        document.getElementById('dash-today-sales').innerText = `${parseFloat(s.today.sales_total).toFixed(2)} ${currency}`;
        document.getElementById('dash-today-orders-count').innerText = `${s.today.orders_count} طلب اليوم`;

        document.getElementById('dash-today-collected').innerText = `${parseFloat(s.today.collected_cash).toFixed(2)} ${currency}`;
        document.getElementById('dash-today-expenses').innerText = `${parseFloat(s.today.expenses_total).toFixed(2)} ${currency}`;
        
        const netProfitEl = document.getElementById('dash-today-profit');
        const netProfit = parseFloat(s.today.net_profit);
        netProfitEl.innerText = `${netProfit.toFixed(2)} ${currency}`;
        netProfitEl.style.color = netProfit >= 0 ? '#16a34a' : '#dc2626';

        document.getElementById('dash-total-receivables').innerText = `${parseFloat(s.receivables.total_remaining).toFixed(2)} ${currency}`;
        document.getElementById('dash-unpaid-orders-count').innerText = `${s.receivables.unpaid_orders_count} طلب غير مدفوع`;

        document.getElementById('dash-overdue-count').innerText = `${s.overdue_orders_count} طلب متأخر`;

        // Update overdue badge in top nav
        const overdueBadge = document.getElementById('nav-overdue-badge');
        if (overdueBadge) {
            overdueBadge.innerText = s.overdue_orders_count;
            overdueBadge.style.display = s.overdue_orders_count > 0 ? 'inline-block' : 'none';
        }
    } catch (err) {
        showToast(err.message || 'فشل في تحميل مؤشرات لوحة التحكم', 'error');
    }
}

/**
 * Switch period filter for detailed financial report
 */
async function setReportPeriod(period) {
    currentReportPeriod = period;

    const now = new Date();
    let fromDate, toDate;

    if (period === 'today') {
        fromDate = now.toISOString().split('T')[0];
        toDate = fromDate;
    } else if (period === 'yesterday') {
        const yesterday = new Date(now);
        yesterday.setDate(yesterday.getDate() - 1);
        fromDate = yesterday.toISOString().split('T')[0];
        toDate = fromDate;
    } else if (period === 'week') {
        const lastWeek = new Date(now);
        lastWeek.setDate(lastWeek.getDate() - 7);
        fromDate = lastWeek.toISOString().split('T')[0];
        toDate = now.toISOString().split('T')[0];
    } else if (period === 'month') {
        fromDate = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
        toDate = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().split('T')[0];
    }

    const fromInput = document.getElementById('report-from-date');
    const toInput = document.getElementById('report-to-date');

    if (fromInput && fromDate) fromInput.value = fromDate;
    if (toInput && toDate) toInput.value = toDate;

    // Update active period buttons
    document.querySelectorAll('.period-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.period === period);
    });

    await loadFinancialReportData();
}

/**
 * Fetch detailed financial report
 */
async function loadFinancialReportData() {
    try {
        const fromDate = document.getElementById('report-from-date')?.value || '';
        const toDate = document.getElementById('report-to-date')?.value || '';

        const res = await api.get(`/api/reports/financial?from_date=${fromDate}&to_date=${toDate}`);
        const data = res;
        const currency = window.shopCurrency || 'ر.س';

        // 1. Sales & Revenue
        document.getElementById('rep-net-sales').innerText = `${parseFloat(data.sales_summary.net_sales || 0).toFixed(2)} ${currency}`;
        document.getElementById('rep-gross-sales').innerText = `${parseFloat(data.sales_summary.gross_subtotal || 0).toFixed(2)} ${currency}`;
        document.getElementById('rep-discounts').innerText = `${parseFloat(data.sales_summary.total_discounts || 0).toFixed(2)} ${currency}`;
        document.getElementById('rep-orders-count').innerText = `${data.sales_summary.total_orders || 0} طلب (${data.sales_summary.total_items_processed || 0} قطعة)`;
        
        // 2. Collections by method
        document.getElementById('rep-collected-cash').innerText = `${parseFloat(data.sales_summary.collected_payments || 0).toFixed(2)} ${currency}`;
        document.getElementById('rep-pay-cash').innerText = `${data.sales_summary.payments_by_method.cash} ${currency}`;
        document.getElementById('rep-pay-card').innerText = `${data.sales_summary.payments_by_method.card} ${currency}`;
        document.getElementById('rep-pay-transfer').innerText = `${data.sales_summary.payments_by_method.transfer} ${currency}`;
        document.getElementById('rep-pending-debt').innerText = `${parseFloat(data.sales_summary.pending_receivables || 0).toFixed(2)} ${currency}`;

        // 3. Expenses & Profit
        document.getElementById('rep-total-expenses').innerText = `${parseFloat(data.expenses_summary.total_expenses || 0).toFixed(2)} ${currency}`;
        
        const netCashflow = parseFloat(data.profit_loss.net_cashflow || 0);
        const profitEl = document.getElementById('rep-net-profit');
        profitEl.innerText = `${netCashflow.toFixed(2)} ${currency}`;
        profitEl.style.color = netCashflow >= 0 ? '#16a34a' : '#dc2626';

        // Expenses breakdown list
        const expList = document.getElementById('rep-expenses-breakdown');
        if (expList) {
            if (data.expenses_summary.by_category.length === 0) {
                expList.innerHTML = '<div style="color:#94a3b8;font-size:12px;padding:8px 0;">لا توجد مصروفات مسجلة لهذه الفترة.</div>';
            } else {
                expList.innerHTML = data.expenses_summary.by_category.map(c => `
                    <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px dashed #e2e8f0;font-size:13px;">
                        <span>🏷️ ${escapeHtml(c.category)} (${c.count} سند)</span>
                        <strong style="color:#dc2626;">${parseFloat(c.total_amount).toFixed(2)} ${currency}</strong>
                    </div>
                `).join('');
            }
        }

        // Daily trend table
        const trendTbody = document.getElementById('rep-trend-tbody');
        if (trendTbody) {
            if (data.daily_trend.length === 0) {
                trendTbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:16px;">لا توجد بيانات للأيام المحددة.</td></tr>';
            } else {
                trendTbody.innerHTML = data.daily_trend.map(row => {
                    const dayDate = new Date(row.day).toLocaleDateString('ar-SA', { weekday: 'short', year: 'numeric', month: 'numeric', day: 'numeric' });
                    const sales = parseFloat(row.sales);
                    const collected = parseFloat(row.collected);
                    const expenses = parseFloat(row.expenses);
                    const net = collected - expenses;

                    return `
                        <tr>
                            <td><strong>${dayDate}</strong></td>
                            <td>${sales.toFixed(2)} ${currency}</td>
                            <td style="color:#16a34a;font-weight:700;">${collected.toFixed(2)} ${currency}</td>
                            <td style="color:#dc2626;">${expenses.toFixed(2)} ${currency}</td>
                            <td style="font-weight:800;color:${net >= 0 ? '#16a34a' : '#dc2626'};">${net.toFixed(2)} ${currency}</td>
                        </tr>
                    `;
                }).join('');
            }
        }
    } catch (err) {
        showToast(err.message || 'فشل في تحميل التقرير المالي', 'error');
    }
}

/**
 * Load overdue orders list for operations alert
 */
async function loadOverdueOrdersReport() {
    try {
        const res = await api.get('/api/reports/overdue');
        const orders = res.overdue_orders || [];
        const container = document.getElementById('rep-overdue-container');
        if (!container) return;

        if (orders.length === 0) {
            container.innerHTML = `
                <div style="background:#f0fdf4;border:1px solid #bbf7d0;color:#15803d;padding:14px;border-radius:8px;text-align:center;font-weight:700;">
                    🎉 ممتاز! لا توجد أي طلبات متأخرة عن موعد التسليم حالياً.
                </div>
            `;
            return;
        }

        const currency = window.shopCurrency || 'ر.س';

        container.innerHTML = `
            <div style="background:#fff1f2;border:1px solid #fecdd3;padding:12px 16px;border-radius:8px;margin-bottom:12px;display:flex;align-items:center;gap:10px;color:#9f1239;">
                <span style="font-size:20px;">⚠️</span>
                <strong>يوجد ${orders.length} طلبات تجاوزت موعد التسليم المحدد وتحتاج إلى متابعة عاجلة:</strong>
            </div>
            <div class="table-responsive">
                <table class="data-table" style="font-size:13px;">
                    <thead>
                        <tr>
                            <th>رقم الطلب</th>
                            <th>العميل</th>
                            <th>الموعد المتوقع</th>
                            <th>ساعات التأخير</th>
                            <th>المرحلة</th>
                            <th>المبلغ</th>
                            <th>إجراء</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${orders.map(o => `
                            <tr>
                                <td><strong>${o.order_number}</strong></td>
                                <td>${escapeHtml(o.customer_name)} (📞 ${escapeHtml(o.customer_phone)})</td>
                                <td>${new Date(o.expected_delivery_date).toLocaleString('ar-SA')}</td>
                                <td><span class="badge badge-unpaid">متأخر ${Math.max(1, o.hours_overdue)} ساعة</span></td>
                                <td><span class="badge ${o.status_info?.badgeClass || ''}">${o.status_info?.label || o.status}</span></td>
                                <td>${parseFloat(o.total_amount).toFixed(2)} ${currency}</td>
                                <td>
                                    <button class="btn btn-sm btn-primary" onclick="openOrderDetailsModal(${o.id})">متابعة 🔍</button>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    } catch (err) {
        console.error('Error loading overdue orders:', err);
    }
}

function printFinancialReport() {
    window.print();
}

window.initReportsDashboard = initReportsDashboard;
window.loadDashboardSummary = loadDashboardSummary;
window.setReportPeriod = setReportPeriod;
window.loadFinancialReportData = loadFinancialReportData;
window.loadOverdueOrdersReport = loadOverdueOrdersReport;
window.printFinancialReport = printFinancialReport;
