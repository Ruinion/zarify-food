-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "releaseAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Order_status_releaseAt_idx" ON "Order"("status", "releaseAt");

