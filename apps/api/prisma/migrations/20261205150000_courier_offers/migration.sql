-- CreateEnum
CREATE TYPE "OfferStatus" AS ENUM ('offered', 'accepted', 'declined', 'expired', 'cancelled');

-- CreateTable
CREATE TABLE "CourierOffer" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "courierId" TEXT NOT NULL,
    "status" "OfferStatus" NOT NULL DEFAULT 'offered',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CourierOffer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CourierOffer_courierId_status_idx" ON "CourierOffer"("courierId", "status");

-- CreateIndex
CREATE INDEX "CourierOffer_orderId_status_idx" ON "CourierOffer"("orderId", "status");

-- AddForeignKey
ALTER TABLE "CourierOffer" ADD CONSTRAINT "CourierOffer_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourierOffer" ADD CONSTRAINT "CourierOffer_courierId_fkey" FOREIGN KEY ("courierId") REFERENCES "Courier"("userId") ON DELETE CASCADE ON UPDATE CASCADE;
