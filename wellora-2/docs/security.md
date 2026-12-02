# Wellora 2.0 — Security Architecture

- **Session Authentication:** `httpOnly`, `SameSite=Lax` (and `Secure` in production) JWT cookies verified on every protected `/api/v1` request; no JWTs stored in `localStorage`.
- **Password Hashing:** Argon2id (`argon2.argon2id`) via `argon2`.
- **Input & Output Validation:** Zod request validation (`@wellora/shared`) on Express inputs and strict Zod + Pydantic validation on FastAPI AI outputs before database writes.
- **Authorization & IDOR Prevention:** User identity is derived strictly from `req.auth.userId`; all plans, sessions, meals, water, recovery, chat, pose, and notification mutations verify ownership (`403 Forbidden` on mismatch). Admin routes require `requireRole("ADMIN")`.
- **HTTP Hardening:** Helmet security headers, explicit CORS origin allowlist (`credentials: true`), gzip compression, and rate limiting across `/api/v1` and `/api/v1/ai`.
- **Vision Privacy:** MediaPipe Pose Landmarker runs locally in browser memory; video frames are never uploaded or stored (`videoStored: false`).
