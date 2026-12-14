-- AlterTable
ALTER TABLE "OtpCode" ADD COLUMN     "cost" TEXT,
ADD COLUMN     "costCurrency" TEXT,
ADD COLUMN     "deliveredAt" TIMESTAMP(3),
ADD COLUMN     "delivery" TEXT,
ADD COLUMN     "outcome" TEXT,
ADD COLUMN     "sends" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "syncedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "OtpCode_externalId_idx" ON "OtpCode"("externalId");

-- CreateIndex
CREATE INDEX "OtpCode_createdAt_idx" ON "OtpCode"("createdAt");

