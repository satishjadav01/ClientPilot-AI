-- AlterTable Company
ALTER TABLE "Company" ADD COLUMN "countryCode" TEXT;
ALTER TABLE "Company" ADD COLUMN "state" TEXT;
ALTER TABLE "Company" ADD COLUMN "providerCode" TEXT;
ALTER TABLE "Company" ADD COLUMN "externalPlaceId" TEXT;
CREATE INDEX "Company_country_state_city_industry_idx" ON "Company"("country", "state", "city", "industry");
CREATE INDEX "Company_providerCode_idx" ON "Company"("providerCode");

-- AlterTable ClientLead
ALTER TABLE "ClientLead" ADD COLUMN "countryCode" TEXT;
ALTER TABLE "ClientLead" ADD COLUMN "state" TEXT;

-- AlterTable DiscoveryJob
ALTER TABLE "DiscoveryJob" ADD COLUMN "providerCode" TEXT;
ALTER TABLE "DiscoveryJob" ADD COLUMN "country" TEXT;
ALTER TABLE "DiscoveryJob" ADD COLUMN "state" TEXT;
ALTER TABLE "DiscoveryJob" ADD COLUMN "city" TEXT;
ALTER TABLE "DiscoveryJob" ADD COLUMN "businessCategory" "BusinessCategory";

-- AlterTable SearchKeyword
ALTER TABLE "SearchKeyword" ADD COLUMN "state" TEXT;
