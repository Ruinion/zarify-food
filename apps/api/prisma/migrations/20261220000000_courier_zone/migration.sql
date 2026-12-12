-- AlterTable
ALTER TABLE "Courier" ADD COLUMN     "zoneId" TEXT;

-- AddForeignKey
ALTER TABLE "Courier" ADD CONSTRAINT "Courier_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "DeliveryZone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

