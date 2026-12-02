# Wellora 2.0 — Phase 1 Architecture & Runbook

## Architecture Overview
- **Monorepo:** `wellora-2/` managed with npm workspaces (`packages/shared`, `apps/api`, `apps/web`).
- **Database:** PostgreSQL 16 + Prisma ORM (`apps/api/prisma/schema.prisma`) with full 23-model relational schema (`User`, `FitnessProfile`, workout plans/sessions, nutrition, water, recovery, AI, vision, challenges, achievements, notifications, admin audit logs).
- **Backend (`apps/api`):** Express + TypeScript under `/api/v1`, Zod validation via `@wellora/shared`, Argon2id password hashing, `httpOnly` cookie JWT authentication, RBAC (`USER` / `ADMIN`), Helmet, rate limiting, Pino structured logging, and OpenAPI JSON at `/api/v1/docs`.
- **Frontend (`apps/web`):** Next.js 16 App Router + TypeScript + Tailwind CSS v4 + Framer Motion + Lucide React using the Dark Athletic design system (`#080B08` / `#101510` / `#151B15` / `#A5FF43`).

## Legacy Audit
See [audit-report.md](../../docs/audit-report.md) for the complete Phase 0 audit of the original `backend/` and `frontend/` directories.

## Local Development Commands
```bash
# From wellora-2/
npm install
npm run db:generate
npm run db:migrate
npm run dev:api
npm run dev:web
```
