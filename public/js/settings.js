/**
 * Shop Settings & Staff Management Controller
 */

async function loadShopSettings() {
    try {
        const res = await api.get('/api/shop/settings');
        const s = res.settings;

        // Set global variables
        window.shopSettings = s;
        window.shopCurrency = s.currency_symbol || 'ر.س';
        window.shopTaxRate = parseFloat(s.tax_rate || 0);

        // Update brand in header
        const brandTitle = document.getElementById('header-shop-name');
        if (brandTitle) brandTitle.innerText = s.shop_name;

        // Fill form fields
        const nameInput = document.getElementById('set-shop-name');
        const phoneInput = document.getElementById('set-phone');
        const addressInput = document.getElementById('set-address');
        const currencyInput = document.getElementById('set-currency');
        const taxNumInput = document.getElementById('set-tax-number');
        const taxRateInput = document.getElementById('set-tax-rate');
        const paperSizeSelect = document.getElementById('set-paper-size');
        const footerInput = document.getElementById('set-receipt-footer');

        if (nameInput) nameInput.value = s.shop_name || '';
        if (phoneInput) phoneInput.value = s.phone || '';
        if (addressInput) addressInput.value = s.address || '';
        if (currencyInput) currencyInput.value = s.currency_symbol || 'ر.س';
        if (taxNumInput) taxNumInput.value = s.tax_number || '';
        if (taxRateInput) taxRateInput.value = s.tax_rate || '0.00';
        if (paperSizeSelect) paperSizeSelect.value = s.paper_size || '80mm';
        if (footerInput) footerInput.value = s.receipt_footer || '';

        // If admin, load staff list
        if (window.currentUser?.role === 'admin') {
            loadStaffList();
        }
    } catch (err) {
        showToast(err.message || 'فشل في تحميل إعدادات المغسلة', 'error');
    }
}

/**
 * Save Shop Settings from Web UI
 */
async function saveShopSettingsForm() {
    try {
        const shop_name = document.getElementById('set-shop-name')?.value;
        const phone = document.getElementById('set-phone')?.value;
        const address = document.getElementById('set-address')?.value;
        const currency_symbol = document.getElementById('set-currency')?.value;
        const tax_number = document.getElementById('set-tax-number')?.value;
        const tax_rate = document.getElementById('set-tax-rate')?.value;
        const paper_size = document.getElementById('set-paper-size')?.value;
        const receipt_footer = document.getElementById('set-receipt-footer')?.value;

        if (!shop_name || !phone || !address) {
            showToast('يرجى ملء اسم المغسلة ورقم الهاتف والعنوان', 'error');
            return;
        }

        const res = await api.put('/api/shop/settings', {
            shop_name,
            phone,
            address,
            currency_symbol,
            tax_number,
            tax_rate,
            paper_size,
            receipt_footer
        });

        window.shopCurrency = currency_symbol || 'ر.س';
        window.shopTaxRate = parseFloat(tax_rate || 0);

        showToast(res.message, 'success');
        loadShopSettings();
    } catch (err) {
        showToast(err.message || 'فشل في حفظ الإعدادات', 'error');
    }
}

/**
 * Staff Accounts (Admin only)
 */
async function loadStaffList() {
    try {
        const res = await api.get('/api/auth/staff');
        const staff = res.staff || [];
        const tbody = document.getElementById('staff-table-body');
        if (!tbody) return;

        tbody.innerHTML = staff.map(u => `
            <tr>
                <td><strong>${escapeHtml(u.full_name)}</strong></td>
                <td><code>${escapeHtml(u.username)}</code></td>
                <td>
                    <span class="user-role-tag ${u.role === 'admin' ? 'admin' : ''}">
                        ${u.role === 'admin' ? 'مدير النظام' : 'كاشير / استقبال'}
                    </span>
                </td>
                <td>
                    <span class="badge ${u.is_active ? 'badge-ready' : 'badge-cancelled'}">
                        ${u.is_active ? 'نشط ومتاح' : 'معطل'}
                    </span>
                </td>
                <td>
                    ${u.id !== window.currentUser?.id ? `
                        <button class="btn btn-sm btn-outline" onclick="toggleStaffStatus(${u.id})">
                            ${u.is_active ? 'تعطيل الحساب' : 'تفعيل الحساب'}
                        </button>
                        <button class="btn btn-sm" style="background:#dc2626;color:#fff;margin-right:6px;" onclick="deleteStaff(${u.id}, '${escapeHtml(u.full_name)}')">
                            حذف
                        </button>
                    ` : '<span style="font-size:12px;color:#94a3b8;">حسابك الحالي</span>'}
                </td>
            </tr>
        `).join('');
    } catch (err) {
        console.error(err);
    }
}

async function deleteStaff(userId, fullName) {
    if (!confirm(`هل أنت متأكد من حذف الموظف "${fullName}"؟\nسيتم حذف حسابه نهائياً ولا يمكن التراجع.`)) return;
    try {
        const res = await api.delete(`/api/auth/staff/${userId}`);
        showToast(res.message, 'success');
        loadStaffList();
    } catch (err) {
        showToast(err.message || 'فشل في حذف الموظف', 'error');
    }
}

async function toggleStaffStatus(userId) {
    try {
        const res = await api.patch(`/api/auth/staff/${userId}/toggle`);
        showToast(res.message, 'success');
        loadStaffList();
    } catch (err) {
        showToast(err.message || 'فشل في تغيير حالة حساب الموظف', 'error');
    }
}

function openAddStaffModal() {
    document.getElementById('staff-username').value = '';
    document.getElementById('staff-password').value = '';
    document.getElementById('staff-name').value = '';
    document.getElementById('staff-role').value = 'cashier';
    document.getElementById('add-staff-modal')?.classList.add('show');
}

function closeAddStaffModal() {
    document.getElementById('add-staff-modal')?.classList.remove('show');
}

async function saveNewStaff() {
    try {
        const username = document.getElementById('staff-username')?.value;
        const password = document.getElementById('staff-password')?.value;
        const full_name = document.getElementById('staff-name')?.value;
        const role = document.getElementById('staff-role')?.value;

        if (!username || !password || !full_name) {
            showToast('يرجى ملء جميع الحقول المطلوبة', 'error');
            return;
        }

        const res = await api.post('/api/auth/staff', { username, password, full_name, role });
        showToast(res.message, 'success');
        closeAddStaffModal();
        loadStaffList();
    } catch (err) {
        showToast(err.message || 'فشل في إنشاء حساب الموظف', 'error');
    }
}

window.loadShopSettings = loadShopSettings;
window.saveShopSettingsForm = saveShopSettingsForm;
window.loadStaffList = loadStaffList;
window.toggleStaffStatus = toggleStaffStatus;
window.deleteStaff = deleteStaff;
window.openAddStaffModal = openAddStaffModal;
window.closeAddStaffModal = closeAddStaffModal;
window.saveNewStaff = saveNewStaff;
