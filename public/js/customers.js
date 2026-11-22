/**
 * Customers Management Controller
 */

let customersList = [];
let editingCustomerId = null;

async function loadCustomersList() {
    try {
        const search = document.getElementById('customers-search-input')?.value || '';
        const res = await api.get(`/api/customers?search=${encodeURIComponent(search)}&limit=100`);
        customersList = res.customers || [];
        renderCustomersTable();
    } catch (err) {
        showToast(err.message || 'فشل في تحميل قائمة العملاء', 'error');
    }
}

function renderCustomersTable() {
    const tbody = document.getElementById('customers-table-body');
    if (!tbody) return;

    if (customersList.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:30px;color:#94a3b8;">لا يوجد عملاء يطابقون البحث.</td></tr>`;
        return;
    }

    const currency = window.shopCurrency || 'ر.س';

    tbody.innerHTML = customersList.map(c => `
        <tr>
            <td><strong>${escapeHtml(c.name)}</strong></td>
            <td>هاتف: ${escapeHtml(c.phone)}</td>
            <td>${escapeHtml(c.address || '-')}</td>
            <td style="text-align:center;">${c.total_orders} طلب</td>
            <td>${parseFloat(c.total_spent || 0).toFixed(2)} ${currency}</td>
            <td style="${parseFloat(c.total_unpaid_balance) > 0 ? 'color:#dc2626;font-weight:bold;' : 'color:#16a34a;'}">
                ${parseFloat(c.total_unpaid_balance || 0).toFixed(2)} ${currency}
            </td>
            <td>
                <div style="display:flex;gap:4px;">
                    <button class="btn btn-sm btn-outline" onclick="openEditCustomerModal(${c.id})" title="تعديل"></button>
                    <button class="btn btn-sm btn-outline" onclick="startOrderForCustomer(${c.id})" title="إنشاء طلب للعميل"> طلب جديد</button>
                </div>
            </td>
        </tr>
    `).join('');
}

function openEditCustomerModal(customerId) {
    const customer = customersList.find(c => c.id === customerId);
    if (!customer) return;

    editingCustomerId = customerId;
    document.getElementById('edit-cust-name').value = customer.name;
    document.getElementById('edit-cust-phone').value = customer.phone;
    document.getElementById('edit-cust-address').value = customer.address || '';
    document.getElementById('edit-cust-notes').value = customer.notes || '';

    document.getElementById('edit-customer-modal')?.classList.add('show');
}

function closeEditCustomerModal() {
    editingCustomerId = null;
    document.getElementById('edit-customer-modal')?.classList.remove('show');
}

async function saveCustomerEdit() {
    if (!editingCustomerId) return;
    try {
        const name = document.getElementById('edit-cust-name')?.value;
        const phone = document.getElementById('edit-cust-phone')?.value;
        const address = document.getElementById('edit-cust-address')?.value;
        const notes = document.getElementById('edit-cust-notes')?.value;

        if (!name || !phone) {
            showToast('يرجى إدخال اسم العميل ورقم الهاتف', 'error');
            return;
        }

        const res = await api.put(`/api/customers/${editingCustomerId}`, { name, phone, address, notes });
        showToast(res.message, 'success');
        closeEditCustomerModal();
        loadCustomersList();
    } catch (err) {
        showToast(err.message || 'فشل في تحديث بيانات العميل', 'error');
    }
}

function startOrderForCustomer(customerId) {
    selectCustomerById(customerId);
    window.switchTab('pos');
}

window.loadCustomersList = loadCustomersList;
window.renderCustomersTable = renderCustomersTable;
window.openEditCustomerModal = openEditCustomerModal;
window.closeEditCustomerModal = closeEditCustomerModal;
window.saveCustomerEdit = saveCustomerEdit;
window.startOrderForCustomer = startOrderForCustomer;
