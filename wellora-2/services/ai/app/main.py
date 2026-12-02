from fastapi import FastAPI

from app.config import settings
from app.routers.ai_router import router as ai_router

app = FastAPI(
    title="Wellora 2.0 AI Service",
    version="2.0.0",
    description="Structured Fitness Coaching, Workout Generation, Nutrition Interpretation & Safety Engine",
)

app.include_router(ai_router)


@app.get("/health")
def health():
    configured = bool(
        settings.llm_api_key.strip()
        and not settings.llm_api_key.strip().startswith("replace-with")
    )
    return {
        "status": "ok",
        "service": "wellora-2-ai",
        "provider": settings.llm_provider,
        "model": settings.llm_model,
        "llmConfigured": configured,
        "mode": "live-llm" if configured else "deterministic-fallback",
    }
