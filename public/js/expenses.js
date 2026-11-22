/**
 * Operational Expenses Controller (المصروفات التشغيلية)
 */

let expensesList = [];

async function loadExpensesList() {
    try {
        const category = document.getElementById('expense-filter-cat')?.value || '';
        const from_date = document.getElementById('expense-filter-from')?.value || '';
        const to_date = document.getElementById('expense-filter-to')?.value || '';

        let query = '/api/expenses?limit=100';
        if (category) query += `&category=${encodeURIComponent(category)}`;
        if (from_date) query += `&from_date=${encodeURIComponent(from_date)}`;
        if (to_date) query += `&to_date=${encodeURIComponent(to_date)}`;

        const res = await api.get(query);
        expensesList = res.expenses || [];

        const totalBanner = document.getElementById('expense-total-banner');
        if (totalBanner) {
            const currency = window.shopCurrency || 'ر.س';
            totalBanner.innerText = `${parseFloat(res.total_sum || 0).toFixed(2)} ${currency}`;
        }

        renderExpensesTable();
    } catch (err) {
        showToast(err.message || 'فشل في تحميل سجل المصروفات', 'error');
    }
}

function renderExpensesTable() {
    const tbody = document.getElementById('expenses-table-body');
    if (!tbody) return;

    if (expensesList.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:30px;color:#94a3b8;">لا توجد مصروفات مسجلة في هذه الفترة.</td></tr>`;
        return;
    }

    const currency = window.shopCurrency || 'ر.س';
    const isAdmin = window.currentUser?.role === 'admin';

    tbody.innerHTML = expensesList.map(e => `
        <tr>
            <td><strong>${escapeHtml(e.title)}</strong></td>
            <td><span class="badge" style="background:#fef3c7;color:#92400e;">${escapeHtml(e.category)}</span></td>
            <td><strong style="color:#dc2626;font-size:15px;">${parseFloat(e.amount).toFixed(2)} ${currency}</strong></td>
            <td>${new Date(e.expense_date).toLocaleDateString('ar-SA')}</td>
            <td style="font-size:12px;color:#64748b;">${escapeHtml(e.notes || '-')}</td>
            <td style="font-size:12px;">${escapeHtml(e.creator_name || 'الموظف')}</td>
            <td>
                ${isAdmin ? `
                    <button class="btn btn-sm btn-outline" style="color:#dc2626;" onclick="deleteExpenseConfirm(${e.id})" title="حذف">حذف</button>
                ` : '-'}
            </td>
        </tr>
    `).join('');
}

function openAddExpenseModal() {
    document.getElementById('new-expense-title').value = '';
    document.getElementById('new-expense-amount').value = '';
    document.getElementById('new-expense-notes').value = '';
    document.getElementById('new-expense-date').value = new Date().toISOString().split('T')[0];

    document.getElementById('add-expense-modal')?.classList.add('show');
}

function closeAddExpenseModal() {
    document.getElementById('add-expense-modal')?.classList.remove('show');
}

async function saveNewExpense() {
    try {
        const category = document.getElementById('new-expense-cat')?.value;
        const title = document.getElementById('new-expense-title')?.value;
        const amount = document.getElementById('new-expense-amount')?.value;
        const expense_date = document.getElementById('new-expense-date')?.value;
        const notes = document.getElementById('new-expense-notes')?.value;

        if (!title || !amount) {
            showToast('يرجى إدخال وصف المصروف والمبلغ', 'error');
            return;
        }

        const res = await api.post('/api/expenses', {
            category,
            title,
            amount: parseFloat(amount),
            expense_date,
            notes
        });

        showToast(res.message, 'success');
        closeAddExpenseModal();
        loadExpensesList();
    } catch (err) {
        showToast(err.message || 'فشل في تسجيل المصروف', 'error');
    }
}

async function deleteExpenseConfirm(expenseId) {
    if (!confirm('هل أنت متأكد من حذف هذا المصروف؟')) return;
    try {
        const res = await api.delete(`/api/expenses/${expenseId}`);
        showToast(res.message, 'success');
        loadExpensesList();
    } catch (err) {
        showToast(err.message || 'فشل في حذف المصروف', 'error');
    }
}

window.loadExpensesList = loadExpensesList;
window.renderExpensesTable = renderExpensesTable;
window.openAddExpenseModal = openAddExpenseModal;
window.closeAddExpenseModal = closeAddExpenseModal;
window.saveNewExpense = saveNewExpense;
window.deleteExpenseConfirm = deleteExpenseConfirm;
