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

-- The kitchen's name before the rebrand (Google's reviewers are told the new one), and photos and descriptions
-- where it has none. The deploy moves the photos to our own copies (real-venues.ts).
UPDATE "Partner" SET name = 'Shaeen Adolt Test Kitchen', "legalName" = 'Shaeen Adolt Test Kitchen LLC' WHERE id = 'test-partner' AND name = 'Zarify Test Kitchen';
UPDATE "Store" SET name = 'Shaeen Adolt Test Kitchen' WHERE id = 'test-store' AND name = 'Zarify Test Kitchen';
UPDATE "Store" SET "imageUrl" = 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=600&q=70&auto=format&fit=crop' WHERE id = 'test-store' AND "imageUrl" = '';
UPDATE "MenuItem" m SET
  "imageUrl" = CASE WHEN m."imageUrl" = '' THEN v.photo ELSE m."imageUrl" END,
  description = COALESCE(m.description, v.description::jsonb)
FROM (VALUES
  ('test-item-plov', 'https://images.unsplash.com/photo-1585032226651-759b368d7246?w=600&q=70&auto=format&fit=crop',
   '{"ru":"Девзира, баранина, жёлтая морковь, нут, перепелиное яйцо","en":"Devzira rice, lamb, yellow carrots, chickpeas, quail egg","uz":"Devzira guruch, qo‘y go‘shti, sariq sabzi, no‘xat, bedana tuxumi","fa":"برنج دوزیره، گوشت گوسفند، هویج زرد، نخود، تخم بلدرچین","tg":"Биринҷи девзира, гӯшти гӯсфанд, сабзии зард, нахӯд, тухми бедона","tr":"Devzira pirinci, kuzu eti, sarı havuç, nohut, bıldırcın yumurtası"}'),
  ('test-item-shashlik', 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=600&q=70&auto=format&fit=crop',
   '{"ru":"Мякоть ягнёнка на углях, лук, зелень","en":"Lamb grilled over charcoal, onion, herbs","uz":"Cho‘g‘da pishgan qo‘zi go‘shti, piyoz, ko‘katlar","fa":"گوشت بره روی زغال، پیاز، سبزی","tg":"Гӯшти гӯсфанд дар оташи ангишт, пиёз, кабудӣ","tr":"Közde kuzu eti, soğan, yeşillik"}'),
  ('test-item-samsa', 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=600&q=70&auto=format&fit=crop',
   '{"ru":"Слоёное тесто, рубленая баранина, лук","en":"Puff pastry, chopped lamb, onion","uz":"Qatlama xamir, qiyma qo‘y go‘shti, piyoz","fa":"خمیر لایه‌ای، گوشت گوسفند خردشده، پیاز","tg":"Хамири қабатдор, гӯшти гӯсфанди майдакардашуда, пиёз","tr":"Milföy hamuru, doğranmış kuzu eti, soğan"}')
) AS v(id, photo, description)
WHERE m.id = v.id;
