-- Sign-in codes can come from an outside provider (Prelude), which keeps the code itself.
ALTER TABLE "OtpCode" ADD COLUMN "provider" TEXT NOT NULL DEFAULT 'local';
ALTER TABLE "OtpCode" ADD COLUMN "externalId" TEXT;
ALTER TABLE "OtpCode" ADD COLUMN "channel" TEXT;
ALTER TABLE "OtpCode" ALTER COLUMN "codeHash" DROP NOT NULL;
