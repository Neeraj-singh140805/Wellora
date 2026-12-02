# Wellora AI Service (`services/ai`)

Reserved for **Phase 3 (AI Features)** and **Phase 4 (Computer Vision)**.

Planned Python / FastAPI structure:
- `agents/` — Workout generator, conversational coach, nutrition interpreter, adaptive planner
- `routers/` — FastAPI versioned endpoints
- `schemas/` — Pydantic v2 structured output contracts
- `services/` — Configurable LLM provider + deterministic fallback
- `vision/` — Pose landmarker & movement evaluation helpers
- `safety/` — Rules-based safety validation layer
- `tests/` — Pytest unit, integration, and AI evaluation suite
