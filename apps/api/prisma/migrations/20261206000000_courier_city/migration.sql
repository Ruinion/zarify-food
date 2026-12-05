-- AlterTable
ALTER TABLE "Courier" ADD COLUMN     "cityId" TEXT;

-- AddForeignKey
ALTER TABLE "Courier" ADD CONSTRAINT "Courier_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Venue couriers work in their venue's city; Zarify couriers in the city of their last order.
UPDATE "Courier" c SET "cityId" = s."cityId" FROM "Store" s WHERE c."storeId" = s."id";
UPDATE "Courier" c SET "cityId" = (
  SELECT o."cityId" FROM "Order" o WHERE o."courierId" = c."userId" ORDER BY o."createdAt" DESC LIMIT 1
) WHERE c."cityId" IS NULL;
