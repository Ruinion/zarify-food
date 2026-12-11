-- CreateEnum
CREATE TYPE "StoreVerification" AS ENUM ('draft', 'pending', 'changes', 'approved', 'rejected');

-- CreateEnum
CREATE TYPE "StoreDocKind" AS ENUM ('registration', 'tax_certificate', 'owner_id', 'sanitary', 'halal', 'lease', 'photo_facade', 'photo_hall', 'photo_kitchen');

-- AlterTable
ALTER TABLE "Partner" ADD COLUMN     "bankAccount" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "bankCode" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "bankName" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "legalForm" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "legalName" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "taxId" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "Store" ADD COLUMN     "phone" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "review" JSONB,
ADD COLUMN     "submittedAt" TIMESTAMP(3),
ADD COLUMN     "verification" "StoreVerification" NOT NULL DEFAULT 'approved',
ADD COLUMN     "verificationNote" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "verifiedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "StoreDocument" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "kind" "StoreDocKind" NOT NULL,
    "file" TEXT NOT NULL,
    "status" "DocStatus" NOT NULL DEFAULT 'pending',
    "rejectReason" TEXT,
    "expiresAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StoreDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreLog" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "detail" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoreLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StoreDocument_storeId_kind_key" ON "StoreDocument"("storeId", "kind");

-- CreateIndex
CREATE INDEX "StoreLog_storeId_createdAt_idx" ON "StoreLog"("storeId", "createdAt");

-- AddForeignKey
ALTER TABLE "StoreDocument" ADD CONSTRAINT "StoreDocument_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreLog" ADD CONSTRAINT "StoreLog_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

