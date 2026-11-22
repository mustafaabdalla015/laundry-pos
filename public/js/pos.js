/**
 * POS (Point of Sale) & Order Intake Controller
 */

let posServices = [];
let posCategories = [];
let selectedCategory = 'all';
let cartItems = [];
let selectedCustomer = null;
let currentPaymentState = 'unpaid'; // 'unpaid' | 'partial' | 'paid'

/**
 * Initialize POS view
 */
async function initPOS() {
    await loadPosServices();
    initCustomerSearch();
    initQuickDeliveryDates();
    renderCart();
}

/**
 * Load active services
 */
async function loadPosServices() {
    try {
        const res = await api.get('/api/services?active_only=true');
        posServices = res.services || [];
        
        // Extract distinct categories
        const cats = new Set(posServices.map(s => s.category).filter(Boolean));
        posCategories = Array.from(cats);

        renderCategoryTabs();
        renderServicesGrid();
    } catch (err) {
        showToast(err.message || 'فشل في تحميل دليل الخدمات', 'error');
    }
}

/**
 * Render category filter tabs
 */
function renderCategoryTabs() {
    const container = document.getElementById('pos-category-tabs');
    if (!container) return;

    let html = `<button class="cat-btn ${selectedCategory === 'all' ? 'active' : ''}" onclick="selectPosCategory('all')">🏷️ جميع الخدمات (${posServices.length})</button>`;
    
    posCategories.forEach(cat => {
        const count = posServices.filter(s => s.category === cat).length;
        html += `<button class="cat-btn ${selectedCategory === cat ? 'active' : ''}" onclick="selectPosCategory('${cat}')">${escapeHtml(cat)} (${count})</button>`;
    });

    container.innerHTML = html;
}

function selectPosCategory(category) {
    selectedCategory = category;
    renderCategoryTabs();
    renderServicesGrid();
}

/**
 * Render services cards grid
 */
function renderServicesGrid() {
    const grid = document.getElementById('pos-services-grid');
    if (!grid) return;

    const filtered = selectedCategory === 'all' 
        ? posServices 
        : posServices.filter(s => s.category === selectedCategory);

    if (filtered.length === 0) {
        grid.innerHTML = '<div style="grid-column: 1/-1; text-align:center; padding: 40px; color:#888;">لا توجد خدمات متاحة في هذا القسم حالياً.</div>';
        return;
    }

    const currency = window.shopCurrency || 'ر.س';

    grid.innerHTML = filtered.map(service => `
        <div class="service-card" onclick="addItemToCart(${service.id})">
            <div>
                <div class="service-card-title">${escapeHtml(service.name)}</div>
                <span class="service-card-type">${escapeHtml(service.service_type)}</span>
            </div>
            <div class="service-card-price">${parseFloat(service.price).toFixed(2)} ${currency}</div>
        </div>
    `).join('');
}

/**
 * Add a service item to the cart
 */
function addItemToCart(serviceId) {
    const service = posServices.find(s => s.id === serviceId);
    if (!service) return;

    // Check if item already in cart with same service_id and no custom notes
    const existingIndex = cartItems.findIndex(i => i.service_id === serviceId && !i.condition_notes);
    
    if (existingIndex > -1) {
        cartItems[existingIndex].quantity += 1;
        cartItems[existingIndex].line_total = parseFloat((cartItems[existingIndex].quantity * cartItems[existingIndex].unit_price).toFixed(2));
    } else {
        cartItems.push({
            temp_id: Date.now() + Math.random(),
            service_id: service.id,
            item_name: service.name,
            service_type: service.service_type,
            quantity: 1,
            unit_price: parseFloat(service.price),
            line_total: parseFloat(service.price),
            condition_notes: ''
        });
    }

    renderCart();
}

/**
 * Update item quantity in cart
 */
function updateItemQuantity(tempId, delta) {
    const item = cartItems.find(i => i.temp_id === tempId);
    if (!item) return;

    item.quantity += delta;
    if (item.quantity <= 0) {
        cartItems = cartItems.filter(i => i.temp_id !== tempId);
    } else {
        item.line_total = parseFloat((item.quantity * item.unit_price).toFixed(2));
    }
    renderCart();
}

/**
 * Update item unit price
 */
function updateItemPrice(tempId, newPrice) {
    const item = cartItems.find(i => i.temp_id === tempId);
    if (!item) return;

    const price = parseFloat(newPrice);
    if (!isNaN(price) && price >= 0) {
        item.unit_price = price;
        item.line_total = parseFloat((item.quantity * item.unit_price).toFixed(2));
        renderCart();
    }
}

/**
 * Update item condition notes
 */
function updateItemNotes(tempId, notes) {
    const item = cartItems.find(i => i.temp_id === tempId);
    if (item) {
        item.condition_notes = notes;
    }
}

/**
 * Quick append condition note
 */
function appendConditionTag(tempId, tagText) {
    const item = cartItems.find(i => i.temp_id === tempId);
    if (!item) return;

    if (!item.condition_notes) {
        item.condition_notes = tagText;
    } else if (!item.condition_notes.includes(tagText)) {
        item.condition_notes += `، ${tagText}`;
    }
    renderCart();
}

/**
 * Remove item from cart
 */
function removeItemFromCart(tempId) {
    cartItems = cartItems.filter(i => i.temp_id !== tempId);
    renderCart();
}

/**
 * Render Cart and update totals
 */
function renderCart() {
    const container = document.getElementById('pos-cart-items');
    if (!container) return;

    if (cartItems.length === 0) {
        container.innerHTML = `
            <div class="cart-empty-message">
                <div style="font-size: 36px; margin-bottom: 8px;">🧺</div>
                <div>سلة الطلب فارغة</div>
                <div style="font-size: 12px; margin-top: 4px;">انقر على الملابس والخدمات لإضافتها للطلب</div>
            </div>
        `;
        updateCartTotals(0, 0, 0, 0);
        return;
    }

    const currency = window.shopCurrency || 'ر.س';

    container.innerHTML = cartItems.map(item => `
        <div class="cart-item-row">
            <div class="cart-item-top">
                <div>
                    <div class="cart-item-name">${escapeHtml(item.item_name)}</div>
                    <div class="cart-item-type">${escapeHtml(item.service_type)}</div>
                </div>
                <button type="button" class="btn btn-sm btn-outline" style="color:#dc2626;padding:2px 6px;" onclick="removeItemFromCart(${item.temp_id})" title="حذف">🗑️</button>
            </div>

            <div class="cart-item-controls">
                <div class="qty-control">
                    <button type="button" class="qty-btn" onclick="updateItemQuantity(${item.temp_id}, -1)">-</button>
                    <span class="qty-val">${item.quantity}</span>
                    <button type="button" class="qty-btn" onclick="updateItemQuantity(${item.temp_id}, 1)">+</button>
                </div>

                <div class="cart-item-price-edit">
                    <span>السعر:</span>
                    <input type="number" step="0.5" min="0" value="${item.unit_price}" onchange="updateItemPrice(${item.temp_id}, this.value)">
                </div>

                <div class="cart-item-total">
                    ${item.line_total.toFixed(2)} ${currency}
                </div>
            </div>

            <!-- Condition notes in Arabic -->
            <div class="item-condition-wrapper">
                <div class="quick-condition-tags">
                    <span class="cond-tag" onclick="appendConditionTag(${item.temp_id}, 'بقعة حبر / دهن')">🏷️ بقعة حبر/دهن</span>
                    <span class="cond-tag" onclick="appendConditionTag(${item.temp_id}, 'زر مقطوع')">🏷️ زر مقطوع</span>
                    <span class="cond-tag" onclick="appendConditionTag(${item.temp_id}, 'تمزق خفيف')">🏷️ تمزق خفيف</span>
                    <span class="cond-tag" onclick="appendConditionTag(${item.temp_id}, 'نشا خفيف')">🏷️ نشا خفيف</span>
                    <span class="cond-tag" onclick="appendConditionTag(${item.temp_id}, 'كي بخار فقط')">🏷️ كي بخار</span>
                    <span class="cond-tag" onclick="appendConditionTag(${item.temp_id}, 'مستعجل')">⚡ مستعجل</span>
                </div>
                <input type="text" class="cart-item-notes-input" placeholder="ملاحظات حالة القطعة (مثل: بقعة على الصدر، زر الياقة...)" 
                       value="${escapeHtml(item.condition_notes)}" 
                       oninput="updateItemNotes(${item.temp_id}, this.value)">
            </div>
        </div>
    `).join('');

    // Calculate totals
    calculateTotals();
}

/**
 * Calculate totals and update view
 */
function calculateTotals() {
    const currency = window.shopCurrency || 'ر.س';
    const subtotal = cartItems.reduce((sum, item) => sum + item.line_total, 0);

    const discountInput = document.getElementById('pos-discount-input');
    const discount = Math.max(0, parseFloat(discountInput?.value || 0));

    const afterDiscount = Math.max(0, subtotal - discount);

    const taxRate = parseFloat(window.shopTaxRate || 0);
    const taxAmount = (afterDiscount * taxRate) / 100;

    const grandTotal = parseFloat((afterDiscount + taxAmount).toFixed(2));

    // Handle payment input
    const depositInput = document.getElementById('pos-deposit-input');
    let paidAmount = 0;

    if (currentPaymentState === 'paid') {
        paidAmount = grandTotal;
        if (depositInput) depositInput.value = grandTotal.toFixed(2);
    } else if (currentPaymentState === 'partial') {
        paidAmount = Math.min(grandTotal, Math.max(0, parseFloat(depositInput?.value || 0)));
    } else {
        paidAmount = 0;
        if (depositInput) depositInput.value = '0.00';
    }

    const remainingBalance = Math.max(0, parseFloat((grandTotal - paidAmount).toFixed(2)));

    // Update DOM
    document.getElementById('pos-subtotal-val').innerText = `${subtotal.toFixed(2)} ${currency}`;
    document.getElementById('pos-tax-val').innerText = `${taxAmount.toFixed(2)} ${currency}`;
    document.getElementById('pos-total-val').innerText = `${grandTotal.toFixed(2)} ${currency}`;
    document.getElementById('pos-balance-val').innerText = `${remainingBalance.toFixed(2)} ${currency}`;
    document.getElementById('pos-items-count-val').innerText = `${cartItems.reduce((sum, i) => sum + i.quantity, 0)} قطعة`;
}

/**
 * Change payment state (paid in full, deposit, unpaid)
 */
function setPaymentState(state) {
    currentPaymentState = state;

    document.querySelectorAll('.pay-state-btn').forEach(btn => {
        btn.classList.remove('active');
        if (btn.dataset.state === state) {
            btn.classList.add('active');
        }
    });

    const depositWrapper = document.getElementById('pos-deposit-wrapper');
    const paymentMethodWrapper = document.getElementById('pos-payment-method-wrapper');

    if (state === 'partial') {
        depositWrapper.style.display = 'block';
        paymentMethodWrapper.style.display = 'block';
    } else if (state === 'paid') {
        depositWrapper.style.display = 'none';
        paymentMethodWrapper.style.display = 'block';
    } else {
        depositWrapper.style.display = 'none';
        paymentMethodWrapper.style.display = 'none';
    }

    calculateTotals();
}

/**
 * Customer Search autocomplete & setup
 */
function initCustomerSearch() {
    const input = document.getElementById('pos-customer-search');
    const resultsBox = document.getElementById('pos-customer-results');
    if (!input || !resultsBox) return;

    let debounceTimer;

    input.addEventListener('input', (e) => {
        clearTimeout(debounceTimer);
        const q = e.target.value.trim();

        if (q.length < 2) {
            resultsBox.style.display = 'none';
            return;
        }

        debounceTimer = setTimeout(async () => {
            try {
                const res = await api.get(`/api/customers?search=${encodeURIComponent(q)}&limit=5`);
                const customers = res.customers || [];

                if (customers.length === 0) {
                    resultsBox.innerHTML = `
                        <div style="padding:10px 14px; color:#64748b; font-size:12.5px;">
                            لا يوجد عميل مطابق. 
                            <a href="javascript:void(0)" onclick="openNewCustomerModal('${escapeHtml(q)}')" style="color:var(--primary);font-weight:bold;">
                                ➕ إضافة عميل جديد
                            </a>
                        </div>
                    `;
                } else {
                    resultsBox.innerHTML = customers.map(c => `
                        <div class="customer-result-item" style="padding:8px 12px;border-bottom:1px solid #f1f5f9;cursor:pointer;" onclick="selectCustomerById(${c.id})">
                            <div style="font-weight:700;">${escapeHtml(c.name)}</div>
                            <div style="font-size:12px;color:#64748b;">📞 ${escapeHtml(c.phone)} ${c.total_unpaid_balance > 0 ? `<span style="color:#dc2626;font-weight:bold;">(عليه متبقي: ${c.total_unpaid_balance} ر.س)</span>` : ''}</div>
                        </div>
                    `).join('');
                }
                resultsBox.style.display = 'block';
            } catch (err) {
                console.error(err);
            }
        }, 250);
    });

    document.addEventListener('click', (e) => {
        if (!input.contains(e.target) && !resultsBox.contains(e.target)) {
            resultsBox.style.display = 'none';
        }
    });
}

async function selectCustomerById(customerId) {
    try {
        const res = await api.get(`/api/customers/${customerId}`);
        selectedCustomer = res.customer;
        renderSelectedCustomer();

        const resultsBox = document.getElementById('pos-customer-results');
        const input = document.getElementById('pos-customer-search');
        if (resultsBox) resultsBox.style.display = 'none';
        if (input) input.value = '';
    } catch (err) {
        showToast('فشل في جلب بيانات العميل', 'error');
    }
}

function renderSelectedCustomer() {
    const card = document.getElementById('pos-selected-customer-card');
    const placeholder = document.getElementById('pos-customer-placeholder');

    if (!selectedCustomer) {
        if (card) card.style.display = 'none';
        if (placeholder) placeholder.style.display = 'block';
        return;
    }

    if (placeholder) placeholder.style.display = 'none';
    if (card) {
        card.style.display = 'flex';
        card.innerHTML = `
            <div>
                <div style="font-weight:800; font-size:14.5px;">👤 ${escapeHtml(selectedCustomer.name)}</div>
                <div style="font-size:12px; color:#475569;">📞 ${escapeHtml(selectedCustomer.phone)} ${selectedCustomer.address ? `| 📍 ${escapeHtml(selectedCustomer.address)}` : ''}</div>
                ${selectedCustomer.notes ? `<div style="font-size:11px;color:#b45309;">⚠️ ${escapeHtml(selectedCustomer.notes)}</div>` : ''}
            </div>
            <button type="button" class="btn btn-sm btn-outline" onclick="clearSelectedCustomer()">تغيير ✕</button>
        `;
    }
}

function clearSelectedCustomer() {
    selectedCustomer = null;
    renderSelectedCustomer();
}

/**
 * Quick Delivery Date buttons (+24h, +48h, Tonight)
 */
function initQuickDeliveryDates() {
    const dateInput = document.getElementById('pos-delivery-date');
    if (!dateInput) return;

    // Default to tomorrow 18:00
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(18, 0, 0, 0);

    // Format local datetime-local
    dateInput.value = formatDateTimeLocal(tomorrow);
}

function setQuickDelivery(hoursFromNow) {
    const dateInput = document.getElementById('pos-delivery-date');
    if (!dateInput) return;

    const target = new Date();
    target.setHours(target.getHours() + hoursFromNow);
    dateInput.value = formatDateTimeLocal(target);
}

function formatDateTimeLocal(date) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Submit Order (POS)
 */
async function submitOrder(andPrint = true) {
    try {
        if (!selectedCustomer) {
            showToast('يرجى تحديد أو إضافة عميل أولاً', 'error');
            document.getElementById('pos-customer-search')?.focus();
            return;
        }

        if (cartItems.length === 0) {
            showToast('السلة فارغة! أضف ملابس أو خدمات للطلب', 'error');
            return;
        }

        const deliveryDateVal = document.getElementById('pos-delivery-date')?.value;
        const discountVal = parseFloat(document.getElementById('pos-discount-input')?.value || 0);
        const orderNotesVal = document.getElementById('pos-order-notes')?.value || '';
        const paymentMethodVal = document.getElementById('pos-payment-method')?.value || 'cash';

        const subtotal = cartItems.reduce((sum, item) => sum + item.line_total, 0);
        const afterDiscount = Math.max(0, subtotal - discountVal);
        const taxRate = parseFloat(window.shopTaxRate || 0);
        const grandTotal = parseFloat((afterDiscount + (afterDiscount * taxRate) / 100).toFixed(2));

        let paidAmount = 0;
        if (currentPaymentState === 'paid') {
            paidAmount = grandTotal;
        } else if (currentPaymentState === 'partial') {
            paidAmount = parseFloat(document.getElementById('pos-deposit-input')?.value || 0);
        }

        const payload = {
            customer_id: selectedCustomer.id,
            items: cartItems.map(i => ({
                service_id: i.service_id,
                item_name: i.item_name,
                service_type: i.service_type,
                quantity: i.quantity,
                unit_price: i.unit_price,
                condition_notes: i.condition_notes
            })),
            expected_delivery_date: deliveryDateVal ? new Date(deliveryDateVal).toISOString() : null,
            discount: discountVal,
            paid_amount: paidAmount,
            payment_method: paymentMethodVal,
            notes: orderNotesVal
        };

        const res = await api.post('/api/orders', payload);
        const createdOrder = res.order;

        showToast(res.message || 'تم حفظ الطلب بنجاح', 'success');

        // Reset cart and customer
        cartItems = [];
        clearSelectedCustomer();
        document.getElementById('pos-discount-input').value = '0';
        document.getElementById('pos-order-notes').value = '';
        setPaymentState('unpaid');
        initQuickDeliveryDates();
        renderCart();

        // Print or show success
        if (andPrint && createdOrder?.id) {
            openReceiptModal(createdOrder.id);
        }
    } catch (err) {
        showToast(err.message || 'فشل في حفظ الطلب', 'error');
    }
}

/**
 * Open Quick Customer Modal
 */
function openNewCustomerModal(initialSearch = '') {
    const modal = document.getElementById('new-customer-modal');
    const nameInput = document.getElementById('new-cust-name');
    const phoneInput = document.getElementById('new-cust-phone');
    const addressInput = document.getElementById('new-cust-address');
    const notesInput = document.getElementById('new-cust-notes');

    if (nameInput) nameInput.value = isNaN(initialSearch) ? initialSearch : '';
    if (phoneInput) phoneInput.value = !isNaN(initialSearch) ? initialSearch : '';
    if (addressInput) addressInput.value = '';
    if (notesInput) notesInput.value = '';

    modal.classList.add('show');
    if (nameInput && !nameInput.value) nameInput.focus();
    else if (phoneInput) phoneInput.focus();
}

function closeNewCustomerModal() {
    document.getElementById('new-customer-modal')?.classList.remove('show');
}

async function saveNewCustomer() {
    try {
        const name = document.getElementById('new-cust-name')?.value;
        const phone = document.getElementById('new-cust-phone')?.value;
        const address = document.getElementById('new-cust-address')?.value;
        const notes = document.getElementById('new-cust-notes')?.value;

        if (!name || !phone) {
            showToast('يرجى إدخال اسم العميل ورقم الهاتف', 'error');
            return;
        }

        const res = await api.post('/api/customers', { name, phone, address, notes });
        selectedCustomer = res.customer;
        renderSelectedCustomer();
        closeNewCustomerModal();
        showToast('تمت إضافة العميل وتحديده للطلب بنجاح', 'success');
    } catch (err) {
        showToast(err.message || 'فشل في إضافة العميل', 'error');
    }
}

window.initPOS = initPOS;
window.selectPosCategory = selectPosCategory;
window.addItemToCart = addItemToCart;
window.updateItemQuantity = updateItemQuantity;
window.updateItemPrice = updateItemPrice;
window.updateItemNotes = updateItemNotes;
window.appendConditionTag = appendConditionTag;
window.removeItemFromCart = removeItemFromCart;
window.calculateTotals = calculateTotals;
window.setPaymentState = setPaymentState;
window.selectCustomerById = selectCustomerById;
window.clearSelectedCustomer = clearSelectedCustomer;
window.setQuickDelivery = setQuickDelivery;
window.submitOrder = submitOrder;
window.openNewCustomerModal = openNewCustomerModal;
window.closeNewCustomerModal = closeNewCustomerModal;
window.saveNewCustomer = saveNewCustomer;
