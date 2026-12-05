-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "courierPay" INTEGER NOT NULL DEFAULT 0;

-- Deliveries made before pay was stored earned the former flat amount (150 minor units).
UPDATE "Order" o SET "courierPay" = 150
FROM "Courier" c
WHERE o."courierId" = c."userId" AND c."kind" = 'platform' AND o."status" = 'delivered' AND o."fulfillment" = 'delivery';
