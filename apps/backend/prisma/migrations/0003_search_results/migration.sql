-- CreateEnum
CREATE TYPE "SearchCategory" AS ENUM (
  'NO_WEBSITE',
  'OUTDATED_WEBSITE',
  'STARTUP_HIRING_DEVS',
  'HIRING_REACT',
  'HIRING_NEXTJS',
  'HIRING_NODEJS',
  'WEBSITE_REDESIGN',
  'CRM_ERP_SOFTWARE',
  'OUTSOURCING_DEV',
  'FREELANCE_WEB_DEV'
);

-- AlterTable
ALTER TABLE "SearchQuery" ADD COLUMN "category" "SearchCategory";
ALTER TABLE "SearchQuery" ADD COLUMN "providerCode" TEXT;

-- CreateTable
CREATE TABLE "SearchResult" (
    "id" TEXT NOT NULL,
    "searchQueryId" TEXT NOT NULL,
    "providerCode" TEXT NOT NULL,
    "category" "SearchCategory" NOT NULL,
    "title" TEXT NOT NULL,
    "snippet" TEXT,
    "sourceUrl" TEXT NOT NULL,
    "domain" TEXT,
    "country" TEXT,
    "city" TEXT,
    "dedupeKey" TEXT NOT NULL,
    "rawMetadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SearchResult_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SearchResult_dedupeKey_key" ON "SearchResult"("dedupeKey");
CREATE INDEX "SearchResult_searchQueryId_idx" ON "SearchResult"("searchQueryId");
CREATE INDEX "SearchResult_category_createdAt_idx" ON "SearchResult"("category", "createdAt");
CREATE INDEX "SearchResult_createdAt_id_idx" ON "SearchResult"("createdAt", "id");

-- AddForeignKey
ALTER TABLE "SearchResult" ADD CONSTRAINT "SearchResult_searchQueryId_fkey" FOREIGN KEY ("searchQueryId") REFERENCES "SearchQuery"("id") ON DELETE CASCADE ON UPDATE CASCADE;
