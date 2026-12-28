-- Turns the freshly seeded demo catalog into the one on the App Store screenshots: made-up venue names instead of
-- real ones, prices in so'm, open around the clock. Only for a database made for the screenshots.
UPDATE "Store" SET name = v.name, hours = NULL, "isOpen" = true,
  "minOrder" = round("minOrder" * 0.128) * 100000
FROM (VALUES
  ('platan', 'Plane Tree Terrace'), ('karimbek', 'Golden Plov House'), ('samarkand', 'Blue Tile Restaurant'),
  ('oldcity', 'Old Town Grill'), ('bibikhanum', 'Turquoise Teahouse'), ('magistr', 'Walnut Cafe'),
  ('sogdiana', 'Silk Caravan'), ('boulevard', 'Garden Bakery'), ('dastarkhan', 'Apricot Cafe'),
  ('kyzyl', 'Red Lantern Teahouse'), ('labigor', 'Canal Cafe'), ('kupola', 'Seven Domes'),
  ('evos', 'Quick Lavash'), ('norgis', 'Pomegranate Cafe'), ('shakhnoza', 'Grandma''s Kitchen'),
  ('korzinka', 'Fresh Basket'), ('makro', 'Big Market'), ('havas', 'Corner Grocery')
) AS v(slug, name) WHERE "Store".slug = v.slug;
-- The plov house on the menu and cart screens: its menu starts with plov, at any time of the year.
UPDATE "Store" SET "promoText" = NULL WHERE slug = 'karimbek';
DELETE FROM "MenuItem" i USING "MenuCategory" c, "Store" s WHERE i."categoryId" = c.id AND c."storeId" = s.id AND s.slug = 'karimbek' AND c.name->>'ru' = 'Ифтар';
DELETE FROM "MenuCategory" c USING "Store" s WHERE c."storeId" = s.id AND s.slug = 'karimbek' AND c.name->>'ru' = 'Ифтар';
-- US cents to tiyin at 12,800 so'm for a dollar, in whole thousands of so'm.
UPDATE "MenuItem" SET price = round(price * 0.128) * 100000;
UPDATE "MenuOption" SET price = round(price * 0.128) * 100000;
UPDATE "Promo" SET "maxDiscount" = round("maxDiscount" * 0.128) * 100000;
UPDATE "City" SET currency = 'UZS', "courierCashLimit" = 150000000, tariff = '{"baseDeliveryFee": 600000, "includedKm": 1.5, "perKmFee": 300000, "freeDeliveryFrom": 25000000, "serviceFee": 300000, "courierBasePay": 1500000, "courierPerKm": 200000}';
