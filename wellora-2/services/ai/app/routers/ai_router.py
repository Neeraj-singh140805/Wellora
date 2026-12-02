from fastapi import APIRouter

from app.agents.coach_agent import run_coach_agent
from app.agents.nutrition_agent import run_nutrition_interpreter
from app.agents.recommendation_agent import run_adaptive_recommendations
from app.agents.workout_generator import run_workout_generator
from app.schemas.ai_contracts import (
    AdaptiveRecommendationsRequest,
    AdaptiveRecommendationsResponse,
    CoachRequest,
    CoachResponse,
    GeneratedWorkoutPlan,
    NutritionInterpretRequest,
    NutritionInterpretResponse,
    WorkoutGenerationRequest,
)

router = APIRouter(prefix="/api/ai/v1", tags=["Wellora AI"])


@router.post("/coach", response_model=CoachResponse)
async def coach_chat(req: CoachRequest) -> CoachResponse:
    return await run_coach_agent(req)


@router.post("/workout-plan", response_model=GeneratedWorkoutPlan)
async def generate_workout_plan(req: WorkoutGenerationRequest) -> GeneratedWorkoutPlan:
    return await run_workout_generator(req)


@router.post("/nutrition/interpret", response_model=NutritionInterpretResponse)
async def interpret_nutrition(req: NutritionInterpretRequest) -> NutritionInterpretResponse:
    return await run_nutrition_interpreter(req)


@router.post("/recommendations", response_model=AdaptiveRecommendationsResponse)
async def adaptive_recommendations(
    req: AdaptiveRecommendationsRequest,
) -> AdaptiveRecommendationsResponse:
    return await run_adaptive_recommendations(req)
