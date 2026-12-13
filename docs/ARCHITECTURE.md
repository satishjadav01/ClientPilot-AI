# ClientPilot AI — Architecture Documentation

## Overview

**ClientPilot AI** is a worldwide AI-powered client discovery and lead generation platform structured as a polyglot monorepo:

- **Frontend (`apps/frontend`)**: Next.js (App Router), React, TypeScript, Tailwind CSS, shadcn/ui
- **Backend API (`apps/backend`)**: Node.js, Express.js, TypeScript, Prisma ORM, BullMQ
- **AI Service (`apps/ai-service`)**: Python, FastAPI, Uvicorn, Pydantic Settings
- **Shared Package (`packages/shared`)**: Shared TypeScript types, API contracts, and service constants

## Monorepo Layout

```text
ClientPilot AI/
├── apps/
│   ├── frontend/          # Next.js web application (Port 3000)
│   ├── backend/           # Express API & BullMQ orchestrator (Port 4000)
│   └── ai-service/        # FastAPI AI microservice (Port 8000)
├── packages/
│   └── shared/            # @clientpilot/shared types & constants
├── docs/
│   └── ARCHITECTURE.md    # System architecture reference
├── .env.example           # Root environment template
├── package.json           # Workspace scripts
├── pnpm-workspace.yaml    # pnpm workspace definition
└── tsconfig.base.json     # Shared strict TypeScript config
```

## Service Communication & Data Flow

```mermaid
flowchart LR
    User["User Browser"] --> FE["Frontend (Next.js :3000)"]
    FE -->|"/api/health & REST"| BE["Backend API (Express :4000)"]
    FE -->|"/api/health"| AI["AI Service (FastAPI :8000)"]
    BE -->|"Prisma ORM"| PG[("PostgreSQL :5432")]
    BE -->|"ioredis / BullMQ"| RD[("Redis :6379")]
    BE -->|"HTTP REST"| AI
    AI -->|"redis-py"| RD
```

## Health-Check Contracts

Every service exposes a standardized health endpoint using the shared `ServiceHealthResponse` contract:

| Service | Endpoint | Checks Performed |
| --- | --- | --- |
| Frontend | `GET /api/health` | Probes Backend `/health` and AI Service `/health`, aggregates DB & Redis status |
| Backend | `GET /health` | Aggregates PostgreSQL, Redis, and AI Service health |
| Backend DB | `GET /health/db` | Executes `SELECT 1` via Prisma Client |
| Backend Redis | `GET /health/redis` | Executes `PING` via `ioredis` |
| Backend AI | `GET /health/ai` | Probes `AI_SERVICE_URL/health` |
| AI Service | `GET /health` | Reports FastAPI status and pings Redis |

## Background Processing

- **Redis (`6379`)** serves as the backing store for **BullMQ** queues.
- `apps/backend/src/queues/discovery.queue.ts` initializes the `lead-discovery` queue with exponential backoff retries and job retention defaults.

## Database Layer

- **PostgreSQL (`5432`)** is managed via **Prisma ORM** (`apps/backend/prisma/schema.prisma`).
- The initial schema defines `SystemMetadata` to validate database connectivity and migrations before domain models are introduced.
