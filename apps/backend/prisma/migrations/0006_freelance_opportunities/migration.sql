-- CreateEnum
CREATE TYPE "FreelanceCategory" AS ENUM (
  'REACT_JS',
  'NEXT_JS',
  'NODE_JS',
  'MERN_STACK',
  'FULL_STACK',
  'WEBSITE_DEV',
  'WEBSITE_REDESIGN',
  'DATABASE_DEV',
  'ADMIN_DASHBOARD',
  'SAAS_APP'
);

-- CreateTable FreelanceProfile
CREATE TABLE "FreelanceProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "skills" TEXT[],
    "preferredCategories" "FreelanceCategory"[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FreelanceProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable FreelanceOpportunity
CREATE TABLE "FreelanceOpportunity" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "category" "FreelanceCategory" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "clientName" TEXT,
    "projectUrl" TEXT NOT NULL,
    "requiredSkills" TEXT[],
    "matchedSkills" TEXT[],
    "matchScore" INTEGER NOT NULL DEFAULT 0,
    "budget" TEXT,
    "location" TEXT,
    "publishedAt" TIMESTAMP(3),
    "deadlineAt" TIMESTAMP(3),
    "sourcePlatform" TEXT NOT NULL,
    "dedupeKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FreelanceOpportunity_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "FreelanceProfile_userId_key" ON "FreelanceProfile"("userId");
CREATE UNIQUE INDEX "FreelanceOpportunity_dedupeKey_key" ON "FreelanceOpportunity"("dedupeKey");
CREATE INDEX "FreelanceOpportunity_category_matchScore_idx" ON "FreelanceOpportunity"("category", "matchScore");
CREATE INDEX "FreelanceOpportunity_sourcePlatform_createdAt_idx" ON "FreelanceOpportunity"("sourcePlatform", "createdAt");
CREATE INDEX "FreelanceOpportunity_createdAt_id_idx" ON "FreelanceOpportunity"("createdAt", "id");

ALTER TABLE "FreelanceProfile" ADD CONSTRAINT "FreelanceProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FreelanceOpportunity" ADD CONSTRAINT "FreelanceOpportunity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
