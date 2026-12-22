-- Orders: who has waited for the venue and for how long, one order per checkout, what a promo code waived, reason codes.
ALTER TABLE "Order" ADD COLUMN "venueAt" TIMESTAMP(3);
ALTER TABLE "Order" ADD COLUMN "unanswered" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Order" ADD COLUMN "clientKey" TEXT;
ALTER TABLE "Order" ADD COLUMN "waivedDeliveryFee" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Order" ADD COLUMN "cancelCode" TEXT;
CREATE UNIQUE INDEX "Order_customerId_clientKey_key" ON "Order"("customerId", "clientKey");
-- Orders waiting right now get the full time to be answered, counted from the update.
UPDATE "Order" SET "venueAt" = now() WHERE "status" = 'placed' AND "releaseAt" IS NULL;

-- Without delivery zones, how far a city's venues deliver.
ALTER TABLE "City" ADD COLUMN "maxDeliveryKm" INTEGER NOT NULL DEFAULT 15;

-- Promo codes: for the first order only, a number of uses per customer, and whether the app shows them.
ALTER TABLE "Promo" ADD COLUMN "firstOrder" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Promo" ADD COLUMN "perCustomer" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Promo" ADD COLUMN "listed" BOOLEAN NOT NULL DEFAULT false;
-- The codes the app has advertised so far, under the old brand and the new; the 10% one was offered "on your first order".
UPDATE "Promo" SET "listed" = true WHERE "code" IN ('ZARIFY10', 'SHAEEN10', 'DOSTAVKA', 'JUMA15');
UPDATE "Promo" SET "firstOrder" = true WHERE "code" IN ('ZARIFY10', 'SHAEEN10');

-- Invitations to join a venue's staff.
CREATE TABLE "StaffInvite" (
    "userId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'cashier',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StaffInvite_pkey" PRIMARY KEY ("userId", "storeId")
);
CREATE INDEX "StaffInvite_storeId_idx" ON "StaffInvite"("storeId");
ALTER TABLE "StaffInvite" ADD CONSTRAINT "StaffInvite_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StaffInvite" ADD CONSTRAINT "StaffInvite_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Averages were rounded after every rating, which stopped them from moving. Work them out again from the ratings,
-- where all of them are here (a venue's count may include ones brought from elsewhere: those keep their average).
UPDATE "Store" s SET "rating" = r."avg"
FROM (SELECT o."storeId" AS id, AVG(x."food")::float8 AS "avg", COUNT(*) AS n FROM "Rating" x JOIN "Order" o ON o."id" = x."orderId" GROUP BY o."storeId") r
WHERE r.id = s."id" AND r.n = s."ratingCount";
UPDATE "Courier" c SET "rating" = r."avg"
FROM (SELECT o."courierId" AS id, AVG(x."courier")::float8 AS "avg", COUNT(*) AS n FROM "Rating" x JOIN "Order" o ON o."id" = x."orderId" WHERE x."courier" IS NOT NULL AND o."courierId" IS NOT NULL GROUP BY o."courierId") r
WHERE r.id = c."userId" AND r.n = c."ratingCount";
