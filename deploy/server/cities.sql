-- Production's starting cities. Run on every deploy: a city that already exists is left alone,
-- so edits made in the admin panel (names, tariffs, switching it on) are never overwritten.
-- New cities start switched off: customers see them once an admin turns them on in Cities.
-- Tariff is left empty (the default tariff); set it per city in the admin panel.
INSERT INTO "City" (id, name, currency, timezone, "phoneCode", lat, lng, active) VALUES
  ('tashkent',       '{"ru":"Ташкент","fa":"تاشکند","uz":"Toshkent","tg":"Тошканд","tr":"Taşkent","en":"Tashkent"}',                      'UZS', 'Asia/Tashkent',  '+998', 41.2995, 69.2401, false),
  ('samarkand',      '{"ru":"Самарканд","fa":"سمرقند","uz":"Samarqand","tg":"Самарқанд","tr":"Semerkant","en":"Samarkand"}',              'UZS', 'Asia/Samarkand', '+998', 39.6542, 66.9597, false),
  ('bukhara',        '{"ru":"Бухара","fa":"بخارا","uz":"Buxoro","tg":"Бухоро","tr":"Buhara","en":"Bukhara"}',                              'UZS', 'Asia/Samarkand', '+998', 39.7681, 64.4556, false),
  ('kabul',          '{"ru":"Кабул","fa":"کابل","uz":"Kobul","tg":"Кобул","tr":"Kabil","en":"Kabul"}',                                     'AFN', 'Asia/Kabul',     '+93',  34.5553, 69.2075, false),
  ('herat',          '{"ru":"Герат","fa":"هرات","uz":"Hirot","tg":"Ҳирот","tr":"Herat","en":"Herat"}',                                     'AFN', 'Asia/Kabul',     '+93',  34.3529, 62.2040, false),
  ('mazar-i-sharif', '{"ru":"Мазари-Шариф","fa":"مزار شریف","uz":"Mozori Sharif","tg":"Мазори Шариф","tr":"Mezar-ı Şerif","en":"Mazar-i-Sharif"}', 'AFN', 'Asia/Kabul', '+93', 36.7090, 67.1109, false)
ON CONFLICT (id) DO NOTHING;
