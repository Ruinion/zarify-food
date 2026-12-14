-- Store addresses and portion labels become localized JSON ({ "ru": ..., "en": ... }).
-- Existing text is kept as the Russian value.
ALTER TABLE "Store" ALTER COLUMN "address" TYPE JSONB USING jsonb_build_object('ru', "address");

ALTER TABLE "MenuItem" ALTER COLUMN "weightLabel" DROP DEFAULT;
ALTER TABLE "MenuItem" ALTER COLUMN "weightLabel" DROP NOT NULL;
ALTER TABLE "MenuItem" ALTER COLUMN "weightLabel" TYPE JSONB
  USING CASE WHEN "weightLabel" = '' THEN NULL ELSE jsonb_build_object('ru', "weightLabel") END;
