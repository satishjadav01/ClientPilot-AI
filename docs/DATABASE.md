# ClientPilot AI — PostgreSQL Database Architecture

## Overview

The **ClientPilot AI** database is built on **PostgreSQL** and managed via **Prisma ORM** ([schema.prisma](../apps/backend/prisma/schema.prisma)). It supports worldwide client discovery, website auditing, AI lead scoring, contact verification, outreach tracking, background job orchestration, and system observability.

## Entity-Relationship Diagram

```mermaid
erDiagram
    User ||--o{ ClientLead : owns
    User ||--o{ ClientRequirement : defines
    User ||--o{ DiscoveryJob : triggers
    User ||--o{ SearchQuery : runs
    User ||--o{ OutreachHistory : sends
    User ||--o{ FollowUp : manages
    User ||--o{ Integration : configures
    User ||--o{ Notification : receives
    User ||--o{ ActivityLog : records

    Company ||--o{ ClientLead : "has leads"
    Company ||--o{ Contact : employs
    Company ||--o{ WebsiteAudit : undergoes
    Company ||--o{ LeadScore : receives

    LeadSource ||--o{ ClientLead : supplies
    LeadSource ||--o{ DiscoveryJob : feeds

    DiscoveryJob ||--o{ ClientLead : produces
    DiscoveryJob ||--o{ SearchQuery : executes
    DiscoveryJob ||--o{ WebsiteAudit : triggers
    DiscoveryJob ||--o{ AgentExecution : orchestrates

    ClientRequirement ||--o{ DiscoveryJob : configures
    ClientRequirement ||--o{ SearchQuery : scopes
    ClientRequirement ||--o{ LeadScore : evaluates

    ClientLead ||--o{ Contact : associates
    ClientLead ||--o{ LeadScore : holds
    ClientLead ||--o{ OutreachHistory : targets
    ClientLead ||--o{ FollowUp : schedules

    Contact ||--o{ ContactVerification : "verified by"
    Contact ||--o{ OutreachHistory : receives
    Contact ||--o{ FollowUp : "followed up"

    OutreachHistory ||--o{ FollowUp : spawns
```

## Key Design Decisions

### 1. Duplicate Prevention & Uniqueness
- **`Company`**: `domain` and `websiteUrl` are both `@unique` to guarantee one canonical record per company website.
- **`ClientLead`**: `dedupeKey` is `@unique` and `@@unique([companyId, sourceId])` prevents duplicate leads from the same source.
- **`Contact`**: `@@unique([companyId, businessEmail])` prevents duplicate contact emails within the same company.
- **`LeadScore`**: `@@unique([leadId, requirementId])` ensures one score per lead-requirement pair.
- **`Integration`**: `@@unique([userId, provider])` ensures one integration config per provider per user.
- **`DailyReport`**: `reportDate` (`@db.Date`) is `@unique` for idempotent daily rollups.

### 2. Pagination-Friendly Indexing
Cursor and keyset pagination are supported via composite indexes across high-volume tables:
- `Company`: `@@index([createdAt, id])`, `@@index([country, city, industry])`
- `ClientLead`: `@@index([status, createdAt, id])`, `@@index([country, city, industry])`, `@@index([createdAt, id])`
- `Contact`: `@@index([companyId, verificationStatus])`, `@@index([createdAt, id])`
- `DiscoveryJob`: `@@index([status, createdAt, id])`
- `ActivityLog`: `@@index([entityType, entityId, createdAt])`, `@@index([createdAt, id])`

### 3. Soft Deletion
Models containing user-managed or business-critical records include `deletedAt DateTime?` with an index (`@@index([deletedAt])`):
- `User`, `Company`, `ClientLead`, `Contact`, `ClientRequirement`, `OutreachHistory`, `FollowUp`, `Integration`.

### 4. Privacy & Minimal Personal Information
- `User` stores only workspace identity (`email`, `displayName`, `role`).
- `Contact` stores only business-context fields (`displayName`, `jobTitle`, `department`, `businessEmail`, `workPhone`, `linkedinUrl`, `verificationStatus`). No personal home addresses or sensitive PII are stored.

## Models Summary (18 Domain Models)

| # | Model | Purpose |
| --- | --- | --- |
| 1 | `User` | Workspace users and role-based ownership |
| 2 | `Company` | Canonical target companies with unique domain/website |
| 3 | `ClientLead` | Discovered leads with status, geography, and dedupe key |
| 4 | `Contact` | Business decision-makers and verification status |
| 5 | `ContactVerification` | MX/SMTP/DNS verification audit trail |
| 6 | `LeadSource` | Discovery channels and source definitions |
| 7 | `WebsiteAudit` | Technical, SSL, SEO, and tech-stack website scans |
| 8 | `ClientRequirement` | User ICP targeting criteria (countries, cities, industries) |
| 9 | `LeadScore` | AI-generated ICP fit, intent, and contactability scores |
| 10 | `DiscoveryJob` | BullMQ-backed discovery job tracking and counters |
| 11 | `SearchQuery` | Executed search queries and result counts |
| 12 | `AgentExecution` | FastAPI AI agent task execution logs and timings |
| 13 | `OutreachHistory` | Email/LinkedIn/phone outreach history and delivery status |
| 14 | `FollowUp` | Scheduled follow-up tasks linked to leads and outreach |
| 15 | `DailyReport` | Aggregated daily KPIs and country/industry breakdowns |
| 16 | `Integration` | Connected external providers per user |
| 17 | `Notification` | User alerts for job completion, qualified leads, and follow-ups |
| 18 | `ActivityLog` | Immutable audit log of entity actions |

## Migrations & Seeding

```powershell
# Apply SQL migrations to PostgreSQL
pnpm --filter @clientpilot/backend db:migrate:deploy

# Or push schema directly in local development
pnpm db:push

# Seed development reference data (LeadSource & dev User)
pnpm db:seed
```
