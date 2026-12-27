# Wellora 2.0 — Deployment Guide

## Containerized Stack (Docker Compose)
Run PostgreSQL, Redis, FastAPI AI, Express API, and Next.js Web together:
```bash
cd wellora-2/infrastructure
docker compose up --build
```

## Vercel Frontend Deployment (`apps/web`)
1. In **Vercel Project Settings → Build & Deployment → Root Directory**, set **Root Directory** to `wellora-2/apps/web`.
2. Vercel automatically picks up [apps/web/vercel.json](../apps/web/vercel.json), which installs the monorepo workspaces (`@wellora/shared` + `@wellora/web`) from `wellora-2/` and builds `@wellora/shared` before `@wellora/web`.
3. Set the environment variable `NEXT_PUBLIC_API_URL` in Vercel to your deployed Express API URL (e.g., `https://wellora-2-api.onrender.com`).

## Render Backend & AI Deployment (`apps/api`, `services/ai`, PostgreSQL)
- Deploy via Render Blueprint using [render.yaml](../infrastructure/render.yaml), or configure a manual Render Web Service with **Root Directory** `wellora-2`:
  - **Build Command** (`--include=dev` is required when `NODE_ENV=production` is set during build so `@types/*`, `typescript`, and `prisma` devDependencies install):
    `npm ci --include=dev && npm run build --workspace=@wellora/shared && npm --workspace=@wellora/api exec prisma generate && npm run build --workspace=@wellora/api`
  - **Start Command:**
    `npm --workspace=@wellora/api exec prisma migrate deploy && node apps/api/dist/server.js`
  - **Health Check Path:** `/api/v1/health`
- Set `FRONTEND_ORIGIN` to your Vercel URL, `COOKIE_SECURE=true`, `JWT_SECRET` (16+ chars), `DATABASE_URL` (PostgreSQL), and optional `LLM_API_KEY` in Render environment settings (leave `REDIS_URL` unset if no hosted Redis is provisioned).
- **CI Pipeline:** GitHub Actions workflow at [.github/workflows/ci.yml](../.github/workflows/ci.yml) executes Pytest AI evaluations, TypeScript/Next.js builds, Prisma migrations, and Vitest integration/security tests on every push and PR.
