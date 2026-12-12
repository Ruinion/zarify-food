-- AlterTable
ALTER TABLE "StoreDocument" ADD COLUMN     "remindedFor" TIMESTAMP(3),
ADD COLUMN     "renewalAt" TIMESTAMP(3),
ADD COLUMN     "renewalExpiresAt" TIMESTAMP(3),
ADD COLUMN     "renewalFile" TEXT,
ADD COLUMN     "renewalRejectReason" TEXT,
ADD COLUMN     "renewalStatus" "DocStatus";

