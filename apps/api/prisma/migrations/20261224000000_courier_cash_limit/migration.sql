-- A courier's cash limit follows their city's (or its currency's) unless an admin set one for them.
ALTER TABLE "City" ADD COLUMN "courierCashLimit" INTEGER;
ALTER TABLE "Courier" ALTER COLUMN "cashLimit" DROP DEFAULT;
ALTER TABLE "Courier" ALTER COLUMN "cashLimit" DROP NOT NULL;

-- 10000 was the default in every currency: $100, but only 100 afghani or som. For dollars it stays the same.
UPDATE "Courier" SET "cashLimit" = NULL WHERE "cashLimit" = 10000;
