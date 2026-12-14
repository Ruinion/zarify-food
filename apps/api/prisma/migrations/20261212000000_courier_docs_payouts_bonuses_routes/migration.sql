-- CreateEnum
CREATE TYPE "CourierDocKind" AS ENUM ('id_card', 'selfie', 'driver_license', 'vehicle_registration');

-- CreateEnum
CREATE TYPE "DocStatus" AS ENUM ('pending', 'approved', 'rejected');

-- CreateEnum
CREATE TYPE "PayoutMethod" AS ENUM ('cash', 'transfer', 'from_cash');

-- CreateEnum
CREATE TYPE "BonusKind" AS ENUM ('peak', 'weather');

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "courierBonus" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "route" JSONB;

-- CreateTable
CREATE TABLE "CourierDocument" (
    "id" TEXT NOT NULL,
    "courierId" TEXT NOT NULL,
    "kind" "CourierDocKind" NOT NULL,
    "file" TEXT NOT NULL,
    "status" "DocStatus" NOT NULL DEFAULT 'pending',
    "rejectReason" TEXT,
    "expiresAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CourierDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourierPayout" (
    "id" TEXT NOT NULL,
    "courierId" TEXT NOT NULL,
    "currency" "Currency" NOT NULL,
    "amount" INTEGER NOT NULL,
    "method" "PayoutMethod" NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "handInId" TEXT,
    "paidById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CourierPayout_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourierBonus" (
    "id" TEXT NOT NULL,
    "cityId" TEXT NOT NULL,
    "kind" "BonusKind" NOT NULL,
    "amount" INTEGER NOT NULL,
    "weekdays" INTEGER[],
    "fromMin" INTEGER NOT NULL DEFAULT 0,
    "toMin" INTEGER NOT NULL DEFAULT 0,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CourierBonus_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CourierDocument_courierId_kind_key" ON "CourierDocument"("courierId", "kind");

-- CreateIndex
CREATE INDEX "CourierPayout_courierId_createdAt_idx" ON "CourierPayout"("courierId", "createdAt");

-- CreateIndex
CREATE INDEX "CourierBonus_cityId_idx" ON "CourierBonus"("cityId");

-- AddForeignKey
ALTER TABLE "CourierDocument" ADD CONSTRAINT "CourierDocument_courierId_fkey" FOREIGN KEY ("courierId") REFERENCES "Courier"("userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourierPayout" ADD CONSTRAINT "CourierPayout_courierId_fkey" FOREIGN KEY ("courierId") REFERENCES "Courier"("userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourierBonus" ADD CONSTRAINT "CourierBonus_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- What Zarify owes its couriers now goes into the ledger at delivery ("courier_pay"); write it for
-- orders delivered before, so balances and payouts start from the right figure.
INSERT INTO "LedgerEntry" ("id", "orderId", "currency", "fromParty", "fromId", "toParty", "toId", "amount", "reason", "createdAt")
SELECT 'cp_' || o."id", o."id", o."currency", 'platform', NULL, 'courier', o."courierId", o."courierPay", 'courier_pay', o."updatedAt"
FROM "Order" o
WHERE o."status" = 'delivered' AND o."courierId" IS NOT NULL AND o."courierPay" > 0;
