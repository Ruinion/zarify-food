-- AlterTable
ALTER TABLE "City" ADD COLUMN     "newCustomerCashMax" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "noShowsToBlockCash" INTEGER NOT NULL DEFAULT 2;

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "noShowAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "cashResetAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Order_customerId_noShowAt_idx" ON "Order"("customerId", "noShowAt");

