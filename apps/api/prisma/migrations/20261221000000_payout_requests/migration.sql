-- CreateEnum
CREATE TYPE "PayoutRequestStatus" AS ENUM ('requested', 'sending', 'paid', 'failed', 'cancelled');

-- AlterTable
ALTER TABLE "Courier" ADD COLUMN     "payoutAccount" JSONB;

-- CreateTable
CREATE TABLE "PayoutRequest" (
    "id" TEXT NOT NULL,
    "courierId" TEXT NOT NULL,
    "currency" "Currency" NOT NULL,
    "amount" INTEGER NOT NULL,
    "status" "PayoutRequestStatus" NOT NULL DEFAULT 'requested',
    "account" JSONB NOT NULL,
    "batchId" TEXT,
    "sentAt" TIMESTAMP(3),
    "payoutId" TEXT,
    "failReason" TEXT NOT NULL DEFAULT '',
    "doneById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PayoutRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PayoutRequest_payoutId_key" ON "PayoutRequest"("payoutId");

-- CreateIndex
CREATE INDEX "PayoutRequest_status_currency_idx" ON "PayoutRequest"("status", "currency");

-- CreateIndex
CREATE INDEX "PayoutRequest_courierId_createdAt_idx" ON "PayoutRequest"("courierId", "createdAt");

-- CreateIndex
CREATE INDEX "PayoutRequest_batchId_idx" ON "PayoutRequest"("batchId");

-- AddForeignKey
ALTER TABLE "PayoutRequest" ADD CONSTRAINT "PayoutRequest_courierId_fkey" FOREIGN KEY ("courierId") REFERENCES "Courier"("userId") ON DELETE CASCADE ON UPDATE CASCADE;

