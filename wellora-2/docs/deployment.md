# Wellora 2.0 — Deployment Guide

## Containerized Stack (Docker Compose)
Run PostgreSQL, Redis, FastAPI AI, Express API, and Next.js Web together:
```bash
cd wellora-2/infrastructure
docker compose up --build
```

## Cloud Hosting
- **Frontend (`apps/web`):** Vercel using [vercel.json](../infrastructure/vercel.json) with `NEXT_PUBLIC_API_URL` pointing to the deployed API URL.
- **Backend API & AI Service (`apps/api`, `services/ai`, PostgreSQL):** Render Blueprint via [render.yaml](../infrastructure/render.yaml). Set `FRONTEND_ORIGIN`, `COOKIE_SECURE=true`, and optional `LLM_API_KEY` in Render environment settings.
- **CI Pipeline:** GitHub Actions workflow at [.github/workflows/ci.yml](../.github/workflows/ci.yml) executes Pytest AI evaluations, TypeScript/Next.js builds, Prisma migrations, and Vitest integration/security tests on every push and PR.
