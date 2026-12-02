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
- Deploy via Render Blueprint using [render.yaml](../infrastructure/render.yaml).
- Set `FRONTEND_ORIGIN` to your Vercel URL, `COOKIE_SECURE=true`, and optional `LLM_API_KEY` in Render environment settings.
- **CI Pipeline:** GitHub Actions workflow at [.github/workflows/ci.yml](../.github/workflows/ci.yml) executes Pytest AI evaluations, TypeScript/Next.js builds, Prisma migrations, and Vitest integration/security tests on every push and PR.
