-- CreateEnum
CREATE TYPE "BusinessCategory" AS ENUM (
  'SMALL_BUSINESS',
  'MEDIUM_BUSINESS',
  'STARTUP',
  'DIGITAL_AGENCY',
  'ECOMMERCE',
  'HEALTHCARE',
  'EDUCATION',
  'REAL_ESTATE',
  'RESTAURANT_HOSPITALITY',
  'TECHNOLOGY'
);

CREATE TYPE "ClientLabel" AS ENUM (
  'POTENTIAL_CLIENT',
  'CONFIRMED_NEED'
);

-- AlterTable Company
ALTER TABLE "Company" ADD COLUMN "businessCategory" "BusinessCategory" NOT NULL DEFAULT 'SMALL_BUSINESS';
ALTER TABLE "Company" ADD COLUMN "sourceUrl" TEXT;
ALTER TABLE "Company" ADD COLUMN "discoveredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
CREATE INDEX "Company_businessCategory_idx" ON "Company"("businessCategory");

-- AlterTable ClientLead
ALTER TABLE "ClientLead" ADD COLUMN "clientLabel" "ClientLabel" NOT NULL DEFAULT 'POTENTIAL_CLIENT';
ALTER TABLE "ClientLead" ADD COLUMN "evidenceSummary" TEXT;

-- CreateTable SearchKeyword
CREATE TABLE "SearchKeyword" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "keyword" TEXT NOT NULL,
    "businessCategory" "BusinessCategory",
    "country" TEXT,
    "city" TEXT,
    "industry" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "SearchKeyword_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SearchKeyword_userId_isActive_idx" ON "SearchKeyword"("userId", "isActive");
CREATE INDEX "SearchKeyword_deletedAt_idx" ON "SearchKeyword"("deletedAt");

ALTER TABLE "SearchKeyword" ADD CONSTRAINT "SearchKeyword_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
