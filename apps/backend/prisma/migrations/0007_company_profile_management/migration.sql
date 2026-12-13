-- AlterTable Company
ALTER TABLE "Company" ADD COLUMN "publicEmail" TEXT;
ALTER TABLE "Company" ADD COLUMN "publicPhone" TEXT;
ALTER TABLE "Company" ADD COLUMN "linkedinUrl" TEXT;
ALTER TABLE "Company" ADD COLUMN "socialLinks" JSONB;
ALTER TABLE "Company" ADD COLUMN "developmentOpportunities" TEXT[] DEFAULT ARRAY[]::TEXT[];
