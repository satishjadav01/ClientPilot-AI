# ClientPilot AI

Worldwide AI-powered client discovery and lead generation platform.

## Tech Stack

- **Frontend:** Next.js (App Router), React, TypeScript, Tailwind CSS, shadcn/ui
- **Backend:** Node.js, Express.js, TypeScript, Prisma ORM, BullMQ
- **Database:** PostgreSQL
- **Queue / Cache:** Redis
- **AI Service:** Python, FastAPI, Uvicorn
- **Monorepo:** pnpm workspaces (`apps/*`, `packages/*`)

## Project Structure

- `apps/frontend` — Next.js web application (`http://localhost:3000`)
- `apps/backend` — Express API server & BullMQ producer (`http://localhost:4000`)
- `apps/ai-service` — FastAPI AI microservice (`http://localhost:8000`)
- `packages/shared` — Shared TypeScript types and constants (`@clientpilot/shared`)
- `docs/ARCHITECTURE.md` — Architecture and health-check contract documentation

## Prerequisites

- **Node.js** `>= 20.0.0`
- **pnpm** `>= 9.0.0`
- **Python** `>= 3.11`
- **PostgreSQL** running on `localhost:5432` (database: `clientAI`)
- **Redis** running on `localhost:6379`

## Environment Setup

Example environment files are provided at:

- `.env.example` (root)
- `apps/backend/.env.example`
- `apps/frontend/.env.example`
- `apps/ai-service/.env.example`

Copy each `.env.example` to `.env` (or `.env.local` for Next.js) and adjust credentials if needed. Default database URL:

```env
DATABASE_URL="postgresql://postgres:root@localhost:5432/clientAI"
```

## Installation

1. **Install Node.js workspace dependencies:**

   ```bash
   pnpm install
   ```

2. **Build the shared package & generate Prisma Client:**

   ```bash
   pnpm --filter @clientpilot/shared build
   pnpm db:generate
   ```

3. **Push Prisma schema to PostgreSQL (once PostgreSQL is running):**

   ```bash
   pnpm db:push
   ```

4. **Set up Python virtual environment for the AI service:**

   ```bash
   cd apps/ai-service
   python -m venv .venv
   # Windows PowerShell:
   .venv\Scripts\Activate.ps1
   # macOS/Linux:
   # source .venv/bin/activate
   pip install -r requirements.txt
   ```

## Development Commands

Run all services concurrently from the repository root:

```bash
pnpm dev:all
```

Or run individual services:

```bash
# Frontend (http://localhost:3000)
pnpm dev:frontend

# Backend (http://localhost:4000)
pnpm dev:backend

# AI Service (http://localhost:8000)
pnpm dev:ai
```

## Quality & Build Commands

```bash
pnpm build      # Build shared, backend, and frontend
pnpm lint       # Run ESLint across workspace packages
pnpm typecheck  # Run TypeScript type-checking across workspace packages
```

## Health-Check Endpoints

- **Frontend Dependency Health:** `GET http://localhost:3000/api/health`
- **Backend Overall Health:** `GET http://localhost:4000/health`
- **Backend PostgreSQL Check:** `GET http://localhost:4000/health/db`
- **Backend Redis Check:** `GET http://localhost:4000/health/redis`
- **Backend AI Service Check:** `GET http://localhost:4000/health/ai`
- **FastAPI AI Service Health:** `GET http://localhost:8000/health`
