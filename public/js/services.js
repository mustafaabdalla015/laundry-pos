/**
 * Services Catalog Admin Controller (دليل الخدمات والأسعار)
 */

let catalogList = [];
let editingServiceId = null;

async function loadServicesCatalog() {
    try {
        const category = document.getElementById('catalog-filter-category')?.value || '';
        const search = document.getElementById('catalog-filter-search')?.value || '';

        let query = '/api/services?1=1';
        if (category) query += `&category=${encodeURIComponent(category)}`;
        if (search) query += `&search=${encodeURIComponent(search)}`;

        const res = await api.get(query);
        catalogList = res.services || [];

        renderCatalogTable();
    } catch (err) {
        showToast(err.message || 'فشل في تحميل دليل الخدمات', 'error');
    }
}

function renderCatalogTable() {
    const tbody = document.getElementById('catalog-table-body');
    if (!tbody) return;

    if (catalogList.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:30px;color:#94a3b8;">لا توجد خدمات مطابقة.</td></tr>`;
        return;
    }

    const currency = window.shopCurrency || 'ر.س';
    const isAdmin = window.currentUser?.role === 'admin';

    tbody.innerHTML = catalogList.map(s => `
        <tr style="${!s.is_active ? 'opacity:0.6;background:#f8fafc;' : ''}">
            <td><strong>${escapeHtml(s.name)}</strong></td>
            <td><span class="badge" style="background:#e0f2fe;color:#0369a1;">${escapeHtml(s.category)}</span></td>
            <td>${escapeHtml(s.service_type)}</td>
            <td><strong style="color:#16a34a;font-size:15px;">${parseFloat(s.price).toFixed(2)} ${currency}</strong></td>
            <td style="text-align:center;">
                <span class="badge ${s.is_active ? 'badge-ready' : 'badge-cancelled'}">
                    ${s.is_active ? 'مفعلة بالطلب' : 'معطلة (أرشيف)'}
                </span>
            </td>
            <td>
                ${isAdmin ? `
                <div style="display:flex;align-items:center;gap:8px;">
                    <label class="toggle-switch" title="${s.is_active ? 'تعطيل الخدمة' : 'تفعيل الخدمة'}">
                        <input type="checkbox" ${s.is_active ? 'checked' : ''} onchange="toggleServiceStatus(${s.id})">
                        <span class="toggle-slider"></span>
                    </label>
                    <button class="btn btn-sm btn-outline" onclick="openEditServiceModal(${s.id})" title="تعديل السعر والبيانات">تعديل تعديل</button>
                </div>` : '<span style="font-size:12px;color:#94a3b8;">عرض فقط</span>'}
            </td>
        </tr>
    `).join('');
}

async function toggleServiceStatus(serviceId) {
    try {
        const res = await api.patch(`/api/services/${serviceId}/toggle`);
        showToast(res.message, 'success');
        loadServicesCatalog();
        if (typeof loadPosServices === 'function') loadPosServices();
    } catch (err) {
        showToast(err.message || 'فشل في تغيير حالة تفعيل الخدمة', 'error');
        loadServicesCatalog();
    }
}

function openAddServiceModal() {
    document.getElementById('service-modal-title').innerText = 'إضافة خدمة / قطعة ملابس جديدة';
    editingServiceId = null;
    document.getElementById('svc-name').value = '';
    document.getElementById('svc-category').value = 'رجالي';
    document.getElementById('svc-type').value = 'غسيل وكي';
    document.getElementById('svc-price').value = '5.00';
    document.getElementById('svc-sort').value = '0';

    document.getElementById('service-edit-modal')?.classList.add('show');
}

function openEditServiceModal(serviceId) {
    const service = catalogList.find(s => s.id === serviceId);
    if (!service) return;

    editingServiceId = serviceId;
    document.getElementById('service-modal-title').innerText = 'تعديل تعديل بيانات وسعر الخدمة';
    document.getElementById('svc-name').value = service.name;
    document.getElementById('svc-category').value = service.category;
    document.getElementById('svc-type').value = service.service_type;
    document.getElementById('svc-price').value = service.price;
    document.getElementById('svc-sort').value = service.sort_order || 0;

    document.getElementById('service-edit-modal')?.classList.add('show');
}

function closeServiceEditModal() {
    editingServiceId = null;
    document.getElementById('service-edit-modal')?.classList.remove('show');
}

async function saveServiceForm() {
    try {
        const name = document.getElementById('svc-name')?.value;
        const category = document.getElementById('svc-category')?.value;
        const service_type = document.getElementById('svc-type')?.value;
        const price = document.getElementById('svc-price')?.value;
        const sort_order = document.getElementById('svc-sort')?.value;

        if (!name || price === '') {
            showToast('يرجى ملء اسم الخدمة وسعرها', 'error');
            return;
        }

        const payload = { name, category, service_type, price, sort_order };

        if (editingServiceId) {
            const res = await api.put(`/api/services/${editingServiceId}`, payload);
            showToast(res.message, 'success');
        } else {
            const res = await api.post('/api/services', payload);
            showToast(res.message, 'success');
        }

        closeServiceEditModal();
        loadServicesCatalog();
        if (typeof loadPosServices === 'function') loadPosServices();
    } catch (err) {
        showToast(err.message || 'فشل في حفظ الخدمة', 'error');
    }
}

window.loadServicesCatalog = loadServicesCatalog;
window.renderCatalogTable = renderCatalogTable;
window.toggleServiceStatus = toggleServiceStatus;
window.openAddServiceModal = openAddServiceModal;
window.openEditServiceModal = openEditServiceModal;
window.closeServiceEditModal = closeServiceEditModal;
window.saveServiceForm = saveServiceForm;
