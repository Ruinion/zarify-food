-- Test accounts for trying the apps on production before real sign-in codes (Prelude) are set up.
-- The deploy runs this only while TEST_USERS is on, and puts these numbers in OTP_LOG_PHONES, so they sign in
-- with ADMIN_CODE like the admin. Once PRELUDE_API_KEY is set the fixed code stops working for every number.
-- Run on every deploy: what already exists is left alone (except the roles and approvals below).
--   +998000000001  customer
--   +998000000002  courier (platform, active, Tashkent)
--   +998000000003  venue owner of "Shaeen Adolt Test Kitchen" (approved, Tashkent, small menu)
-- Needs the city 'tashkent' (cities.sql); without it the courier and the venue are skipped.

INSERT INTO "User" (id, phone, name, role) VALUES
  ('test-customer', '+998000000001', 'Test Customer', 'customer'),
  ('test-courier',  '+998000000002', 'Test Courier',  'courier'),
  ('test-partner',  '+998000000003', 'Test Partner',  'store_staff')
ON CONFLICT (phone) DO UPDATE SET role = EXCLUDED.role, blocked = false;

INSERT INTO "Courier" ("userId", kind, "cityId", status, vehicle)
SELECT u.id, 'platform', 'tashkent', 'active', 'scooter'
FROM "User" u WHERE u.phone = '+998000000002' AND EXISTS (SELECT 1 FROM "City" WHERE id = 'tashkent')
ON CONFLICT ("userId") DO UPDATE SET status = 'active';

INSERT INTO "Partner" (id, name, type, "legalForm", "legalName")
VALUES ('test-partner', 'Shaeen Adolt Test Kitchen', 'restaurant', 'llc', 'Shaeen Adolt Test Kitchen LLC')
ON CONFLICT (id) DO NOTHING;

INSERT INTO "Store" (id, slug, "partnerId", "cityId", name, cuisine, address, lat, lng, "minOrder", verification, "verifiedAt", phone)
SELECT 'test-store', 'zarify-test-kitchen', 'test-partner', 'tashkent', 'Shaeen Adolt Test Kitchen',
  '{"ru":"Узбекская","en":"Uzbek","uz":"O''zbek","tg":"Ӯзбекӣ","tr":"Özbek","fa":"ازبکی"}',
  '{"ru":"Ташкент, улица Амира Темура, 1","en":"1 Amir Temur St, Tashkent","uz":"Toshkent, Amir Temur ko''chasi, 1"}',
  41.3111, 69.2797, 0, 'approved', now(), '+998000000003'
WHERE EXISTS (SELECT 1 FROM "City" WHERE id = 'tashkent')
ON CONFLICT (id) DO NOTHING;

INSERT INTO "StoreStaff" ("userId", "storeId", role)
SELECT u.id, 'test-store', 'owner' FROM "User" u
WHERE u.phone = '+998000000003' AND EXISTS (SELECT 1 FROM "Store" WHERE id = 'test-store')
ON CONFLICT ("userId", "storeId") DO UPDATE SET role = 'owner';

INSERT INTO "MenuCategory" (id, "storeId", name, sort)
SELECT 'test-cat-main', 'test-store', '{"ru":"Основные блюда","en":"Main dishes","uz":"Asosiy taomlar"}', 0
WHERE EXISTS (SELECT 1 FROM "Store" WHERE id = 'test-store')
ON CONFLICT (id) DO NOTHING;

INSERT INTO "MenuItem" (id, "storeId", "categoryId", name, unit, price, emoji, tag, sort)
SELECT v.id, 'test-store', 'test-cat-main', v.name::jsonb, 'pcs', v.price, v.emoji, v.tag, v.sort
FROM (VALUES
  ('test-item-plov',     '{"ru":"Плов","en":"Plov","uz":"Palov"}',          45000, '🍚', 'plov',     0),
  ('test-item-shashlik', '{"ru":"Шашлык","en":"Shashlik","uz":"Shashlik"}', 30000, '🍢', 'shashlik', 1),
  ('test-item-samsa',    '{"ru":"Самса","en":"Samsa","uz":"Somsa"}',        8000,  '🥟', 'samsa',    2)
) AS v(id, name, price, emoji, tag, sort)
WHERE EXISTS (SELECT 1 FROM "MenuCategory" WHERE id = 'test-cat-main')
ON CONFLICT (id) DO NOTHING;
