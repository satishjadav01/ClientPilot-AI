-- AlterEnum
ALTER TYPE "VerificationStatus" ADD VALUE IF NOT EXISTS 'PROVIDER_SUPPLIED';

-- AlterTable Contact
ALTER TABLE "Contact" ADD COLUMN "phoneCountryCode" TEXT;
ALTER TABLE "Contact" ADD COLUMN "phoneFormatted" TEXT;
CREATE INDEX "Contact_companyId_workPhone_idx" ON "Contact"("companyId", "workPhone");
