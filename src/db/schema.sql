-- PostgreSQL Schema for Laundry Management System (نظام إدارة المغاسل المتكامل)
-- Compatible with PostgreSQL 13+ and Supabase (isolated in dedicated laundry_pos schema)

CREATE SCHEMA IF NOT EXISTS laundry_pos;

-- 1. إعدادات المغسلة (Shop Settings - Single Row)
CREATE TABLE IF NOT EXISTS laundry_pos.shop_settings (
    id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    shop_name VARCHAR(150) NOT NULL DEFAULT 'مغسلة النقاء والأناقة الحديثة',
    phone VARCHAR(50) NOT NULL DEFAULT '0551234567',
    address TEXT NOT NULL DEFAULT 'المملكة العربية السعودية، الرياض، شارع التخصصي',
    currency_symbol VARCHAR(20) NOT NULL DEFAULT 'ر.س',
    tax_number VARCHAR(50) DEFAULT '300000000000003',
    tax_rate NUMERIC(5,2) DEFAULT 0.00,
    receipt_footer TEXT NOT NULL DEFAULT 'شكراً لزيارتكم! نسعد دائماً بخدمتكم.\nيرجى إحضار هذا الإيصال عند استلام الملابس.\nالمغسلة غير مسؤولة عن الملابس المتروكة لأكثر من 30 يوماً.',
    paper_size VARCHAR(10) NOT NULL DEFAULT '80mm' CHECK (paper_size IN ('80mm', '58mm')),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 2. جدول الموظفين والمستخدمين (Staff & Users)
CREATE TABLE IF NOT EXISTS laundry_pos.users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(100) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'cashier' CHECK (role IN ('admin', 'cashier')),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 3. دليل الخدمات والملابس (Services & Garments Catalog)
CREATE TABLE IF NOT EXISTS laundry_pos.services_catalog (
    id SERIAL PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    category VARCHAR(60) NOT NULL DEFAULT 'رجالي',
    service_type VARCHAR(60) NOT NULL DEFAULT 'غسيل وكي',
    price NUMERIC(10,2) NOT NULL CHECK (price >= 0),
    is_active BOOLEAN NOT NULL DEFAULT true,
    sort_order INT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 4. بيانات العملاء (Customers)
CREATE TABLE IF NOT EXISTS laundry_pos.customers (
    id SERIAL PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    phone VARCHAR(50) NOT NULL,
    address TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 5. جدول الطلبات (Orders)
CREATE TABLE IF NOT EXISTS laundry_pos.orders (
    id SERIAL PRIMARY KEY,
    order_number VARCHAR(50) UNIQUE NOT NULL,
    customer_id INT NOT NULL REFERENCES laundry_pos.customers(id) ON DELETE RESTRICT,
    status VARCHAR(30) NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'washing', 'ironing', 'ready', 'delivered', 'cancelled')),
    total_items INT NOT NULL DEFAULT 0,
    subtotal NUMERIC(10,2) NOT NULL DEFAULT 0.00,
    discount NUMERIC(10,2) NOT NULL DEFAULT 0.00,
    tax_amount NUMERIC(10,2) NOT NULL DEFAULT 0.00,
    total_amount NUMERIC(10,2) NOT NULL DEFAULT 0.00,
    paid_amount NUMERIC(10,2) NOT NULL DEFAULT 0.00,
    remaining_balance NUMERIC(10,2) NOT NULL DEFAULT 0.00,
    payment_status VARCHAR(20) NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('paid', 'partial', 'unpaid')),
    expected_delivery_date TIMESTAMPTZ NOT NULL,
    delivered_at TIMESTAMPTZ,
    notes TEXT DEFAULT '',
    created_by INT REFERENCES laundry_pos.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 6. بنود الطلب (Order Items)
CREATE TABLE IF NOT EXISTS laundry_pos.order_items (
    id SERIAL PRIMARY KEY,
    order_id INT NOT NULL REFERENCES laundry_pos.orders(id) ON DELETE CASCADE,
    service_id INT REFERENCES laundry_pos.services_catalog(id) ON DELETE SET NULL,
    item_name VARCHAR(150) NOT NULL,
    service_type VARCHAR(60) NOT NULL,
    quantity INT NOT NULL CHECK (quantity > 0),
    unit_price NUMERIC(10,2) NOT NULL CHECK (unit_price >= 0),
    line_total NUMERIC(10,2) NOT NULL CHECK (line_total >= 0),
    condition_notes TEXT DEFAULT '',
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 7. المدفوعات والتحصيلات (Payments & Collections)
CREATE TABLE IF NOT EXISTS laundry_pos.payments (
    id SERIAL PRIMARY KEY,
    order_id INT NOT NULL REFERENCES laundry_pos.orders(id) ON DELETE CASCADE,
    amount NUMERIC(10,2) NOT NULL CHECK (amount > 0),
    payment_method VARCHAR(30) NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash', 'card', 'transfer', 'credit')),
    payment_type VARCHAR(30) NOT NULL DEFAULT 'full_payment' CHECK (payment_type IN ('full_payment', 'deposit', 'pickup_settlement')),
    notes TEXT DEFAULT '',
    created_by INT REFERENCES laundry_pos.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 8. المصروفات التشغيلية (Operational Expenses)
CREATE TABLE IF NOT EXISTS laundry_pos.expenses (
    id SERIAL PRIMARY KEY,
    category VARCHAR(80) NOT NULL,
    title VARCHAR(150) NOT NULL,
    amount NUMERIC(10,2) NOT NULL CHECK (amount > 0),
    expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
    notes TEXT DEFAULT '',
    created_by INT REFERENCES laundry_pos.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 9. سجل مراحل الطلب وتتبع العمليات (Order Status Audit Trail)
CREATE TABLE IF NOT EXISTS laundry_pos.order_status_history (
    id SERIAL PRIMARY KEY,
    order_id INT NOT NULL REFERENCES laundry_pos.orders(id) ON DELETE CASCADE,
    old_status VARCHAR(30),
    new_status VARCHAR(30) NOT NULL,
    changed_by INT REFERENCES laundry_pos.users(id) ON DELETE SET NULL,
    notes TEXT DEFAULT '',
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_customers_phone ON laundry_pos.customers(phone);
CREATE INDEX IF NOT EXISTS idx_customers_name ON laundry_pos.customers(name);
CREATE INDEX IF NOT EXISTS idx_orders_order_number ON laundry_pos.orders(order_number);
CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON laundry_pos.orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON laundry_pos.orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_payment_status ON laundry_pos.orders(payment_status);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON laundry_pos.orders(created_at);
CREATE INDEX IF NOT EXISTS idx_orders_delivery_date ON laundry_pos.orders(expected_delivery_date);
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON laundry_pos.order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_order_id ON laundry_pos.payments(order_id);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON laundry_pos.expenses(expense_date);
CREATE INDEX IF NOT EXISTS idx_expenses_category ON laundry_pos.expenses(category);
CREATE INDEX IF NOT EXISTS idx_order_history_order_id ON laundry_pos.order_status_history(order_id);
