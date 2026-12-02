# WELLORA 2.0 — AI-First Fitness & Performance Ecosystem

**Your Body. Your Potential.**  
*Train Smarter. Eat Better. Recover Stronger.*

## Architecture

```text
wellora-2/
  apps/
    web/            # Next.js 16 App Router, TypeScript, Tailwind CSS v4, Framer Motion, Recharts, MediaPipe
    api/            # Node.js, Express, TypeScript, Zod, Prisma ORM, Cookie JWT, Argon2id, BullMQ, OpenAPI
  services/
    ai/             # Python 3.10+, FastAPI, Pydantic v2, Configurable LLM Provider + Deterministic Fallback + Eval Suite
  packages/
    shared/         # Shared Zod contracts, TypeScript DTOs, constants, and Pose Landmarker angle/rep engine
  infrastructure/   # Dockerfiles, docker-compose.yml, render.yaml, vercel.json
  e2e/              # Playwright browser end-to-end tests
  docs/             # Architecture, security, and deployment documentation
```

## Quick Start (Local)

1. Configure environment files from `.env.example`:
   - `apps/api/.env`
   - `apps/web/.env.local`
   - `services/ai/.env` (optional `LLM_API_KEY` for live OpenAI/Gemini generation; works in `deterministic-fallback` mode without a key)
2. Install dependencies & initialize PostgreSQL:
   ```bash
   cd wellora-2
   npm install
   npm run db:generate
   npm run db:migrate
   npm run db:seed
   ```
3. Set up the Python AI service (`services/ai`):
   ```bash
   cd services/ai
   python3.10 -m venv .venv
   .venv/bin/pip install -r requirements.txt
   ```
4. Start all three services:
   ```bash
   npm run dev:ai    # http://127.0.0.1:8000
   npm run dev:api   # http://localhost:5002
   npm run dev:web   # http://localhost:3000
   ```

## Testing

- `npm run test` — Vitest unit, schema, pose-geometry, integration, and security/IDOR tests
- `npm run test:ai` — Pytest unit & AI evaluation suite
- `npm run test:e2e` — Playwright Chrome end-to-end user journey test
