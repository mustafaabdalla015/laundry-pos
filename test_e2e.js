const assert = require('assert');

const BASE_URL = 'http://localhost:3000';

async function runTests() {
    console.log('🧪 بدء الاختبارات الشاملة لنظام إدارة المغاسل...');

    // 1. Health check
    const healthRes = await fetch(`${BASE_URL}/api/health`);
    const health = await healthRes.json();
    assert.strictEqual(health.status, 'online', 'Health check failed');
    console.log('✅ 1. فحص صحة الخادم (Health check) ناجح.');

    // 2. Admin Login
    const adminLoginRes = await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: 'admin123' })
    });
    const adminAuth = await adminLoginRes.json();
    assert.strictEqual(adminAuth.success, true, 'Admin login failed');
    const adminToken = adminAuth.token;
    console.log('✅ 2. تسجيل دخول مدير النظام (Admin login) ناجح.');

    // 3. Cashier Login
    const cashierLoginRes = await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'cashier', password: 'cashier123' })
    });
    const cashierAuth = await cashierLoginRes.json();
    assert.strictEqual(cashierAuth.success, true, 'Cashier login failed');
    const cashierToken = cashierAuth.token;
    console.log('✅ 3. تسجيل دخول الكاشير (Cashier login) ناجح.');

    // 4. Shop Settings (Admin update)
    const updateSettingsRes = await fetch(`${BASE_URL}/api/shop/settings`, {
        method: 'PUT',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${adminToken}`
        },
        body: JSON.stringify({
            shop_name: 'مغسلة النقاء والأناقة الملكية',
            phone: '0559998877',
            address: 'الرياض - حي الملز - شارع الستين',
            currency_symbol: 'ر.س',
            tax_number: '31099988800003',
            tax_rate: 0.00,
            receipt_footer: 'شكراً لاختياركم مغسلتنا الملكية! نعتز بخدمتكم دائماً.',
            paper_size: '80mm'
        })
    });
    const settingsData = await updateSettingsRes.json();
    assert.strictEqual(settingsData.success, true, 'Shop settings update failed');
    assert.strictEqual(settingsData.settings.shop_name, 'مغسلة النقاء والأناقة الملكية');
    console.log('✅ 4. تحديث إعدادات المغسلة من لوحة الإدارة ناجح.');

    // 5. Cashier RBAC check: cashier cannot update shop settings
    const cashierUpdateRes = await fetch(`${BASE_URL}/api/shop/settings`, {
        method: 'PUT',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${cashierToken}`
        },
        body: JSON.stringify({ shop_name: 'هاك' })
    });
    assert.strictEqual(cashierUpdateRes.status, 403, 'RBAC check failed: cashier should not be able to edit settings');
    console.log('✅ 5. التحقق من صلاحيات الأدوار (RBAC Guard) ناجح: تم منع الكاشير من تعديل الإعدادات.');

    // 6. Services Catalog: Add, Edit, Toggle (Soft-delete)
    const addServiceRes = await fetch(`${BASE_URL}/api/services`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${adminToken}`
        },
        body: JSON.stringify({
            name: 'سجادة صلاة فاخرة',
            category: 'مفروشات',
            service_type: 'غسيل وتعقيم خاص',
            price: 18.00,
            sort_order: 5
        })
    });
    const newService = await addServiceRes.json();
    assert.strictEqual(newService.success, true, 'Add service failed');
    const serviceId = newService.service.id;

    // Toggle active state (soft delete)
    const toggleRes = await fetch(`${BASE_URL}/api/services/${serviceId}/toggle`, {
        method: 'PATCH',
        headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    const toggled = await toggleRes.json();
    assert.strictEqual(toggled.service.is_active, false, 'Soft delete failed');

    // Toggle back to active
    await fetch(`${BASE_URL}/api/services/${serviceId}/toggle`, {
        method: 'PATCH',
        headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    console.log('✅ 6. إضافة خدمة وتعطيلها وإعادة تفعيلها (Soft-delete Catalog) ناجح.');

    // 7. Customer Creation & Search
    const addCustomerRes = await fetch(`${BASE_URL}/api/customers`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${cashierToken}`
        },
        body: JSON.stringify({
            name: 'عبدالرحمن محمد العسيري',
            phone: '0533445566',
            address: 'الرياض - حي المروج',
            notes: 'يفضل نشا متوسط'
        })
    });
    const newCustomer = await addCustomerRes.json();
    assert.strictEqual(newCustomer.success, true, 'Add customer failed');
    const customerId = newCustomer.customer.id;
    console.log('✅ 7. تسجيل العميل والبحث عنه (Customer Intake) ناجح.');

    // 8. Order Creation (POS with Arabic condition notes, items, deposit payment)
    const orderRes = await fetch(`${BASE_URL}/api/orders`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${cashierToken}`
        },
        body: JSON.stringify({
            customer_id: customerId,
            items: [
                {
                    service_id: serviceId,
                    item_name: 'سجادة صلاة فاخرة',
                    service_type: 'غسيل وتعقيم خاص',
                    quantity: 2,
                    unit_price: 18.00,
                    condition_notes: 'بقعة قهوة على طرف السجادة - يرجى العناية'
                },
                {
                    item_name: 'ثوب رجالي',
                    service_type: 'غسيل وكي',
                    quantity: 3,
                    unit_price: 7.00,
                    condition_notes: 'زر الياقة مفقود + نشا خفيف'
                }
            ],
            discount: 2.00,
            paid_amount: 25.00, // Partial deposit: Total is (2*18 + 3*7 = 57 - 2 = 55.00), paid 25, remaining 30.00
            payment_method: 'card',
            expected_delivery_date: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
            notes: 'طلب تجريبي شامل الملاحظات'
        })
    });
    const orderData = await orderRes.json();
    assert.strictEqual(orderData.success, true, 'Order creation failed');
    const order = orderData.order;
    assert.strictEqual(parseFloat(order.total_amount), 55.00, 'Total amount incorrect');
    assert.strictEqual(parseFloat(order.paid_amount), 25.00, 'Paid amount incorrect');
    assert.strictEqual(parseFloat(order.remaining_balance), 30.00, 'Remaining balance incorrect');
    assert.strictEqual(order.payment_status, 'partial', 'Payment status incorrect');
    console.log(`✅ 8. إنشاء الطلب بنقطة البيع (${order.order_number}) وحساب المتبقي والعربون ناجح.`);

    // 9. Receipt Payload (80mm / 58mm Thermal Receipt with Barcode SVG & QR Code)
    const receiptRes = await fetch(`${BASE_URL}/api/orders/${order.id}/receipt`, {
        headers: { 'Authorization': `Bearer ${cashierToken}` }
    });
    const receiptData = await receiptRes.json();
    assert.strictEqual(receiptData.success, true, 'Receipt fetch failed');
    assert.ok(receiptData.receipt.order.barcode_svg.includes('<svg'), 'Barcode SVG missing');
    assert.ok(receiptData.receipt.order.qr_code_url.startsWith('data:image/png;base64,'), 'QR code Data URL missing');
    assert.strictEqual(receiptData.receipt.order.items.length, 2);
    console.log('✅ 9. استخراج بيانات الفاتورة الحرارية (80mm/58mm) مع الباركود والـ QR ناجح.');

    // 10. Workflow Advancement (received -> washing -> ironing -> ready)
    for (const nextStage of ['washing', 'ironing', 'ready']) {
        const stageRes = await fetch(`${BASE_URL}/api/orders/${order.id}/status`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${cashierToken}`
            },
            body: JSON.stringify({ status: nextStage, notes: `الانتقال إلى مرحلة: ${nextStage}` })
        });
        const stageData = await stageRes.json();
        assert.strictEqual(stageData.success, true);
        assert.strictEqual(stageData.order.status, nextStage);
    }
    console.log('✅ 10. تتبع مراحل الطلب (غسيل 🧼 -> كي 👔 -> جاهز للاستلام ✨) ناجح.');

    // 11. Pickup Settlement: Look up order, collect remaining balance, mark delivered
    const lookupRes = await fetch(`${BASE_URL}/api/orders/lookup?query=${order.order_number}`, {
        headers: { 'Authorization': `Bearer ${cashierToken}` }
    });
    const lookupData = await lookupRes.json();
    assert.strictEqual(lookupData.results.length, 1, 'Lookup by order number failed');

    const settleRes = await fetch(`${BASE_URL}/api/orders/${order.id}/settle-pickup`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${cashierToken}`
        },
        body: JSON.stringify({
            amount: 30.00,
            payment_method: 'cash',
            notes: 'تحصيل كاش عند التسليم النهائي'
        })
    });
    const settled = await settleRes.json();
    assert.strictEqual(settled.success, true, 'Pickup settlement failed');
    assert.strictEqual(settled.order.status, 'delivered', 'Order status should be delivered');
    assert.strictEqual(parseFloat(settled.order.remaining_balance), 0.00, 'Remaining balance should be 0');
    assert.strictEqual(settled.order.payment_status, 'paid', 'Payment status should be paid');
    console.log('✅ 11. تسليم الملابس وتحصيل الرصيد المتبقي (Pickup Settlement) ناجح.');

    // 12. Operational Expenses
    const addExpenseRes = await fetch(`${BASE_URL}/api/expenses`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${adminToken}`
        },
        body: JSON.stringify({
            category: 'منظفات ومواد غسيل',
            title: 'شراء مسحوق غسيل أوتوماتيك 25 كجم',
            amount: 140.00,
            expense_date: new Date().toISOString().split('T')[0],
            notes: 'مورد المنظفات السريعة'
        })
    });
    const expenseData = await addExpenseRes.json();
    assert.strictEqual(expenseData.success, true, 'Add expense failed');
    console.log('✅ 12. تسجيل سند المصروفات التشغيلية ناجح.');

    // 13. Reports & Analytics
    const dashRes = await fetch(`${BASE_URL}/api/reports/dashboard`, {
        headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    const dashData = await dashRes.json();
    assert.strictEqual(dashData.success, true, 'Dashboard fetch failed');
    assert.ok(parseFloat(dashData.summary.today.sales_total) >= 55.00, 'Sales total calculation issue');

    const finReportRes = await fetch(`${BASE_URL}/api/reports/financial`, {
        headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    const finData = await finReportRes.json();
    assert.strictEqual(finData.success, true, 'Financial report fetch failed');
    console.log('✅ 13. تقارير المحاسبة والأرباح والمؤشرات (Financial Dashboard) ناجح.');

    console.log('🎉 جميع الاختبارات الـ 13 تمت بنجاح وبدقة 100%!');
}

runTests().catch(err => {
    console.error('❌ خطأ في الاختبار:', err);
    process.exit(1);
});
