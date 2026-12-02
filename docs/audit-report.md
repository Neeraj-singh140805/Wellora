# Wellora Repository Audit & Wellora 2.0 Migration Plan

**Date:** 2026-12-02  
**Scope:** Phase 0 — Complete audit of the legacy `Wellora` repository and architectural blueprint for **Wellora 2.0** (`wellora-2/`).

---

## 1. Executive Summary

The existing Wellora repository (`backend/` and `frontend/`) is an early-stage JavaScript MERN-like prototype (Next.js Pages Router + Express + Mongoose). While basic JWT login/signup and a workout todo list (`Todo` model) exist, major portions of the product are either **hardcoded placeholders**, **broken due to missing/dead infrastructure**, or **insecure for production**.

Key critical findings:
- **Database failure:** `backend/.env` points to `cluster0.ai54wnb.mongodb.net`, whose DNS SRV record (`_mongodb._tcp.cluster0.ai54wnb.mongodb.net`) resolves to `NXDOMAIN`, causing `connectDB()` in `backend/config/db.js` to terminate the backend immediately with `process.exit(1)`.
- **Security vulnerabilities:**
  - `backend/routes/authRoutes.js` returns the full Mongoose `User` document—including the hashed `password`—on both `/signup` and `/login`, performs no input validation, and issues non-expiring JWTs stored in `localStorage`.
  - `backend/routes/logRoutes.js` lacks ownership checks on `PUT /api/logs/:id` and `DELETE /api/logs/:id` (IDOR vulnerability: any authenticated user can modify or delete any other user's log) and passes raw `req.body` directly to Mongoose (`Log.create({ ...req.body, userId: req.user })`).
  - `backend/middleware/auth.js` returns HTTP `400` instead of `401` on invalid tokens and reads raw `Authorization` header without `Bearer` normalization.
- **Hardcoded / Fake features:**
  - `frontend/components/StatsRow.js` hardcodes all 4 metrics (`12 sessions`, `3,450 kcal`, `5 days`, `72.5 kg`, `+2.5%`).
  - `frontend/pages/dashboard.js` hardcodes `recentActivity`, has a non-functional `"View All"` button, and displays fake community testimonials (`Testimonials.js`) and fake platform counters (`10k+ Active Users`, `4.9 App Rating` in `AboutSection.js`).
  - `frontend/pages/login.js` includes a non-functional `"Remember me"` checkbox and a broken `/forgot-password` link (page does not exist -> 404).
- **Incomplete / Unused code:**
  - `backend/routes/workoutRoutes.js` (`GET /api/workouts`) is never called by the frontend; `Workout` collection has no seed or write routes; `frontend/pages/practice.js` bypasses the backend and fetches a static GitHub JSON file directly from `yuhonas/free-exercise-db` in the browser.
  - `frontend/pages/profile.js` shows `new Date().toLocaleDateString(...)` as `"Member Since"` instead of a real database timestamp (`UserSchema` lacks `timestamps: true`).
  - `README.md` documents endpoints that do not exist (`/api/workouts/:id`, `/api/user/profile`) and inaccurately describes the frontend stack (`React.js, React Router` in table vs actual Next.js 16 Pages Router).

---

## 2. Current Stack & Dependencies Inventory

### 2.1 Backend (`backend/`)
- **Runtime / Framework:** Node.js (CommonJS), Express `^4.18.2`
- **Database / ODM:** MongoDB + Mongoose `^7.0.3`
- **Auth & Security:** `bcryptjs ^2.4.3`, `jsonwebtoken ^9.0.1`, `cors ^2.8.5` (wide-open `app.use(cors())` with no origin allowlist)
- **Config / Dev:** `dotenv ^16.3.1`, `nodemon ^3.1.11`
- **Missing:** TypeScript, Zod/validation, Helmet, rate limiting, structured logging, tests, migrations, OpenAPI docs.

### 2.2 Frontend (`frontend/`)
- **Framework:** Next.js `16.0.6` (Pages Router, JavaScript via `jsconfig.json`)
- **UI Libraries:** React `19.2.0`, React DOM `19.2.0`, Tailwind CSS v4 (`@tailwindcss/postcss ^4`), Framer Motion `^12.23.25`, Lucide React `^1.14.0` (installed but unused—components use inline SVGs), Recharts `^3.5.1` (installed but unused), `react-hot-toast ^2.6.0`
- **HTTP Client:** Axios `^1.13.2` (`frontend/utils/api.js`)
- **Missing:** TypeScript, App Router, design system tokens (`#080B08` / `#A5FF43`), form validation, unit/integration/E2E tests.

### 2.3 Local Host Environment Observed
- **Node.js:** `v22.22.2` available via NVM (`~/.nvm/versions/node/v22.22.2/bin`).
- **PostgreSQL:** `psql (PostgreSQL) 16.15 (Homebrew)` installed and running locally on `127.0.0.1:5432` / `[::1]:5432`.
- **Python:** `Python 3.9.6` (`/usr/bin/python3`) and Homebrew `python@3.10` / `python@3.14` available.
- **Port Conflict:** Port `5001` is currently occupied on this host by an unrelated service (`SWAR` on PID `77048`).
- **Git state:** Uncommitted edits exist in `frontend/` and `backend/node_modules/` from prior local work; `wellora-2/` will be created cleanly without deleting legacy files blindly.

---

## 3. Existing Functionality, Broken Features & Security Issues

### 3.1 Authentication & Backend Architecture (`backend/`)
| File | Current Behaviour | Issues / Risks |
| :--- | :--- | :--- |
| `backend/server.js` | Mounts `/api/auth`, `/api/workouts`, `/api/logs`, `/api/todos`, `/api/health`, `/`. | Wide-open CORS; no Helmet; no rate limiting; `connectDB()` not awaited before `app.listen()`. |
| `backend/config/db.js` | Connects to `process.env.MONGO_URI` and exits (`process.exit(1)`) on error. | `cluster0.ai54wnb.mongodb.net` returns `NXDOMAIN`; fatal exit prevents server startup. |
| `backend/middleware/auth.js` | Verifies `req.header("Authorization")` with `JWT_SECRET`; assigns `req.user = decoded.id`. | Returns `400` on invalid JWT; no `Bearer` prefix handling; no role/user existence check; no `httpOnly` cookie support. |
| `backend/routes/authRoutes.js` | `POST /signup`, `POST /login`. | Returns `user` object including `password` hash; no email/password validation; duplicate email throws unhandled `E11000` 500 error; JWT has no `expiresIn`; `signup` does not issue session or hash-strength checks. |
| `backend/routes/workoutRoutes.js` | `GET /api/workouts` with search/category/sort/pagination. | Dead route (unused by frontend); `Workout` collection has no seeding or detail endpoint; `limit`/`page` not coerced/bounded (`skip` with string/negative values). |
| `backend/routes/logRoutes.js` | `GET/POST/PUT/DELETE /api/logs`. | **Critical IDOR:** `PUT /:id` and `DELETE /:id` do not verify `log.userId === req.user`. Mass assignment on `POST` (`...req.body`) and `PUT` (`req.body`). `PUT` returns old document (`{ new: true }` omitted). |
| `backend/routes/todoRoutes.js` | `GET/POST/PUT/DELETE /api/todos`. | Checks `todo.user.toString() !== req.user` (good), uses `401` instead of `403` for ownership mismatch, lacks input validation, mixes exercise discovery with todo state. |

### 3.2 Database Problems
- **No relational integrity:** `Log.workoutId` and `Log.userId` lack refs/constraints; `Todo.workoutId` is an untyped string pointing either to `custom-<timestamp>` or external JSON IDs.
- **No timestamps / auditability:** `User`, `Workout`, and `Log` schemas lack `createdAt` / `updatedAt`.
- **Single flat model:** No separation between exercise catalog, workout plans, planned targets, workout sessions, set logs, nutrition, recovery, AI records, challenges, or achievements.
- **Unreachable cluster:** Current Atlas host in `backend/.env` is dead (`NXDOMAIN`).

### 3.3 Frontend Functionality (`frontend/`)
| File | Status | Findings |
| :--- | :--- | :--- |
| `pages/_app.js` | Replace | Loads `fitness_bg_custom.png` globally with dark gradient overlay and purple-themed `Toaster`. |
| `pages/index.js` | Replace | Simple purple hero landing page redirecting to `/login` or `/dashboard`. |
| `pages/login.js` | Replace | Uses native `alert()` on errors; dead `"Remember me"` checkbox; broken `/forgot-password` link; purple glassmorphism. |
| `pages/register.js` | Replace | Uses native `alert()` on errors; no password rules or validation feedback; redirects to `/login` without onboarding. |
| `pages/dashboard.js` | Replace | Hardcodes `recentActivity`, non-functional `"View All"` button, embeds hardcoded `StatsRow`, `Testimonials`, `AboutSection`. |
| `pages/workouts.js` | Replace | Actually only a workout checklist (`Todo` CRUD), not a workout planner/session logger. Subtitle inaccurately says `"Browse and discover workout videos"`. |
| `pages/practice.js` | Replace | Fetches `yuhonas/free-exercise-db` JSON directly in client (`utils/exerciseDbApi.js`) and adds items to `Todo` list; no YouTube or CV form analysis. |
| `pages/profile.js` | Replace | Displays `new Date()` as `"Member Since"`; shows flat calorie logs (`logs.map`) and readonly `todoList`; no editable fitness profile or onboarding preferences. |
| `context/AuthContext.js` | Replace | Stores JWT and serialized `user` object in `localStorage`; `logout()` calls `localStorage.clear()`. |
| `utils/api.js` | Replace | Reads `token` from `localStorage` instead of `httpOnly` cookie credentials (`withCredentials: true`). |

### 3.4 Environment Variables & Deployment Configuration
- `backend/.env`: Contains `MONGO_URI` (dead Atlas cluster) and `JWT_SECRET=wellora_secret`. **Note:** Credentials in `backend/.env` are tracked in the workspace and must not be reused in production or committed to `wellora-2/`.
- `frontend/.env.local`: Empty (2 bytes). `frontend/utils/api.js` falls back to `http://localhost:5001`.
- **Deployment config:** `README.md` mentions Vercel (frontend), Render (backend), and MongoDB Atlas, but **zero deployment files** (`vercel.json`, `render.yaml`, `Dockerfile`, `docker-compose.yml`, `.env.example`) exist in the repository.

---

## 4. Reusable vs Replaceable Components

| Asset / Module | Decision | Rationale |
| :--- | :--- | :--- |
| `frontend/public/assets/*.png` (`fitness_hero_bg.png`, `fitness_auth_bg.png`, `fitness_bg.png`, `fitness_bg_custom.png`) | **Reusable (Optional)** | Can be evaluated/used selectively if compatible with `#080B08` athletic dark aesthetic, or replaced with clean athletic visuals. |
| `yuhonas/free-exercise-db` concept (`exerciseDbApi.js`) | **Concept Reusable (Data Source)** | Useful reference for seeding Wellora 2.0's `Exercise` table in PostgreSQL (Phase 2), rather than fetching raw GitHub JSON in the browser. |
| `backend/routes/todoRoutes.js` ownership pattern | **Pattern Only** | Concept of per-user exercise checklist evolves into `WorkoutPlan` / `WorkoutDay` / `PlannedExercise` + `WorkoutSession` + `SetLog`. |
| `backend/*` (Express JS + Mongoose models/routes) | **Replace** | Replaced by `wellora-2/apps/api` (TypeScript + Express + Zod + Prisma + PostgreSQL + `/api/v1` modular architecture + cookie JWT + Argon2id/bcrypt). |
| `frontend/*` (Pages Router JS + purple glassmorphism + `localStorage` auth + fake stats) | **Replace** | Replaced by `wellora-2/apps/web` (Next.js App Router + TypeScript + Dark Athletic `#080B08`/`#A5FF43` design system + real API-backed views). |

---

## 5. Proposed Wellora 2.0 Architecture

### 5.1 Monorepo Structure (`wellora-2/`)
```text
wellora-2/
  apps/
    web/                  # Next.js App Router + TypeScript + Tailwind v4 + Framer Motion + Recharts + Lucide
    api/                  # Node.js + Express + TypeScript + Zod + Prisma + Cookie JWT + OpenAPI
  services/
    ai/                   # Python + FastAPI + Pydantic + LLM provider + Safety/Eval suite (Phase 3+)
  packages/
    shared/               # Shared TypeScript types, Zod contracts, constants, API response envelopes
  infrastructure/         # Docker Compose (Postgres, Redis), deployment configs (Vercel/Render)
  docs/                   # Audit report, architecture decision records, runbooks
  .env.example
  package.json            # npm workspaces root
```

### 5.2 Core Technical Decisions
1. **Authentication & Security:**
   - `httpOnly`, `SameSite=Lax` cookie-based JWT sessions (access token cookie; configurable `secure` in production).
   - Password hashing with `bcryptjs` (cost 12) or Argon2id (`argon2` native if compatible, or `bcryptjs` fallback—verify native build on macOS arm64; we will test `argon2` during Phase 1 setup and use `argon2id` if supported cleanly).
   - Strict role-based middleware (`USER`, `ADMIN`) and session-derived `req.auth.userId` (never trusting body `userId`).
   - Zod request validation, Helmet, CORS with explicit `FRONTEND_ORIGIN` + `credentials: true`, express-rate-limit, structured request logging.
2. **Database (PostgreSQL + Prisma):**
   - Full relational Prisma schema modeling all 22 entities specified (`User`, `FitnessProfile`, `Exercise`, `WorkoutPlan`, `WorkoutDay`, `PlannedExercise`, `WorkoutSession`, `SetLog`, `Food`, `NutritionLog`, `NutritionLogItem`, `WaterLog`, `RecoveryLog`, `ChatSession`, `ChatMessage`, `AIRecommendation`, `PoseSession`, `Challenge`, `UserChallenge`, `Achievement`, `UserAchievement`, `Notification`) so migrations are cleanly established from Phase 1 onward.
3. **Design System (Dark Athletic + Sports Tech):**
   - Surfaces: `#080B08` (main), `#101510` (secondary), `#151B15` (card), `#273027` (borders).
   - Accents & Typography: `#A5FF43` (primary neon green), `#C1FF76` (secondary), `#F5F7F2` (primary text), `#9CA69A` (secondary text), crisp athletic sans + monospace/tabular numeric metrics.
4. **No Fake Data Policy:**
   - Every dashboard card/metric in Phase 1 is backed by real `/api/v1/dashboard/summary` queries against PostgreSQL, showing truthful `0` / empty states when a user has not yet logged workouts, nutrition, or water.

---

## 6. Phased Implementation Plan

- **Phase 0 — Repository Audit (Current):** Complete inspection, `docs/audit-report.md`, architecture & risk definition.
- **Phase 1 — Foundation (Next, Wait for Verification After):**
  - Initialize `wellora-2/` npm workspaces monorepo (`packages/shared`, `apps/api`, `apps/web`, `infrastructure/`, `docs/`).
  - Provision PostgreSQL database (`wellora_v2`) on local PostgreSQL 16 and create full Prisma schema + initial migration + seed baseline.
  - Build `apps/api` core: config, error handler, auth middleware, RBAC, Zod validation, `auth`, `users`, `onboarding`, `dashboard` summary endpoint, OpenAPI/health endpoint.
  - Build `apps/web` foundation: Next.js App Router + TypeScript + Dark Athletic design tokens + App Shell (sidebar/top nav/mobile nav) + Landing page + Register/Login + Multi-step Onboarding (with skip & edit later) + Profile preferences page + Real API-backed Dashboard shell.
  - Write and run Phase 1 automated tests (Vitest API/shared tests) and live runtime verification.
- **Phase 2 — Core Fitness Features:** Exercise library & seed, Workout plans/calendar, Live workout execution (sets/reps/weight/rest timer), Food & Indian food nutrition DB + meal & water logging, Recovery logging (sleep, hydration, energy, soreness).
- **Phase 3 — AI Services (`services/ai`):** FastAPI service, intent detection, context & exercise retrieval, structured JSON schemas, safety/rules validation, AI Coach chat, workout generator, nutrition interpreter, adaptive recommendations, fallback & eval dataset.
- **Phase 4 — Computer Vision:** MediaPipe Pose Landmarker browser integration, joint-angle math, rep counting & phase detection for squats, push-ups, lunges, local-first processing, `PoseSession` persistence.
- **Phase 5 — Advanced Features:** Recharts performance analytics connected to real DB data, streaks/achievements/challenges/leaderboard, AI progress reports, RBAC-protected Admin dashboard + audit logs.
- **Phase 6 — Production Hardening:** Full unit/integration/E2E tests, Redis/BullMQ jobs, security audit, Dockerization, deployment manifests (Vercel/Render), final docs.

---

## 7. Technical Risks & Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| **Port `5001` conflict on local host** (`SWAR` occupying `5001`) | API fails to bind on `5001` | Default `wellora-2` API port to `5002` (or configurable `PORT` in `.env`) and configure `NEXT_PUBLIC_API_URL` / Next proxy cleanly. |
| **Turbopack crash in sandboxed environments** | `next dev` throws `TurbopackInternalError` when PostCSS spawns child process inside sandbox | Run `next dev --webpack` or run outside sandbox; document both in `package.json` / run commands. |
| **External LLM / API key absence** | AI features fail if no provider key is configured | Design Phase 3 FastAPI with configurable provider + deterministic rule-based fallback mode and clear `.env.example` instructions. |
| **Native `argon2` compilation on macOS/Docker** | `npm install` fails on missing build toolchain | Test `argon2` installation in Phase 1; fall back to `bcryptjs` (cost 12) only if native build fails, or document Docker build deps (`python3`, `make`, `g++`). |
| **Nutrition & Posture Misrepresentation** | Hallucinated macros or medical posture claims | Enforce verified DB lookup for macros, explicit `"Estimated"` flags + confirmation flow, and clear non-medical disclaimers on CV & recovery logs. |

---

## 8. Phase 1 Task List

1. Create `wellora-2/` monorepo root (`package.json` workspaces, `.env.example`, `infrastructure/docker-compose.yml`, `docs/`).
2. Build `packages/shared` with shared Zod schemas (auth, onboarding, profile, API response envelopes) and TypeScript types.
3. Configure `apps/api` (TypeScript, Express, Helmet, CORS, rate-limit, Pino/structured logger, Zod middleware, Swagger/OpenAPI spec) and `prisma/schema.prisma` (full 22-model Wellora 2.0 relational schema).
4. Create PostgreSQL `wellora_v2` database, run Prisma migration, and verify schema.
5. Implement Phase 1 backend routes under `/api/v1`:
   - `GET /api/v1/health`
   - `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`
   - `GET/PATCH /api/v1/users/me`
   - `GET/PUT /api/v1/onboarding` (creates/updates `FitnessProfile`, marks `onboardingCompleted`, supports skipping optional fields)
   - `GET /api/v1/dashboard/summary` (real database aggregates—workouts, calories/nutrition, water, active plan, recent sessions, AI recommendations—returning honest empty/zero states)
   - `GET /api/v1/docs` (OpenAPI JSON)
6. Build `apps/web` (Next.js App Router, TypeScript, Tailwind v4, Dark Athletic `#080B08`/`#A5FF43` theme, Framer Motion, Lucide React):
   - Public landing page (`/`)
   - Auth pages (`/login`, `/register`) with Zod client validation and cookie-based sessions
   - Protected app shell layout (`Sidebar` + `Topbar` + mobile drawer + route guard)
   - Multi-step Onboarding wizard (`/onboarding`) with skippable optional measurements/limitations
   - Dashboard shell (`/dashboard`) wired exclusively to real `/api/v1/dashboard/summary` data
   - Profile & Preferences page (`/profile`) wired to `/api/v1/users/me` and `/api/v1/onboarding`
7. Write & run Vitest unit/integration tests for shared schemas and Phase 1 API endpoints (`auth`, `onboarding`, `users`, `dashboard`).
8. Run both `apps/api` and `apps/web`, verify health, auth cookie flow, onboarding persistence, and dashboard rendering, then stop for Phase 1 review.
