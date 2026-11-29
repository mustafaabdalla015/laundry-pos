-- Initial Arabic Seed Data for Laundry Management System

-- 1. إعدادات المغسلة الافتراضية
INSERT INTO laundry_pos.shop_settings (id, shop_name, phone, address, currency_symbol, tax_number, tax_rate, receipt_footer, paper_size)
VALUES (
    1,
    'مغسلة النقاء والأناقة الحديثة',
    '0551234567',
    'المملكة العربية السعودية، الرياض، حي الملز، طريق صلاح الدين الأيوبي',
    'ر.س',
    '301234567800003',
    0.00,
    'شكراً لزيارتكم واختياركم لمغسلتنا! نسعد بخدمتكم دائماً.\nيرجى إبراز هذا الإيصال أو مسح رمز الاستجابة السريعة (QR) عند الاستلام.\nتخلي المغسلة مسؤوليتها عن أي ملابس لم يستلمها أصحابها بعد انقضاء 30 يوماً.',
    '80mm'
)
ON CONFLICT (id) DO NOTHING;

-- 2. حسابات المستخدمين الأولية
INSERT INTO laundry_pos.users (username, password_hash, full_name, role, is_active)
VALUES
    ('admin', '$2b$10$6EJ98x.HsfRrZfDQcr5Qi.7.aaBf71VwB.LaxbyjZ9YnLy3eZr6bO', 'مدير النظام (أبو فهد)', 'admin', true),
    ('cashier', '$2b$10$x9k9Rz0oguS2DLhH5jOM4eZLZQsKg0HBSkkslgubmrw/SiQi77A82', 'سالم المريخي (كاشير)', 'cashier', true)
ON CONFLICT (username) DO NOTHING;

-- (لا بيانات تجريبية - يدخلها المستخدم من الواجهة)
