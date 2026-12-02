import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import app
from app.schemas.ai_contracts import (
    CoachResponse,
    GeneratedWorkoutPlan,
    NutritionInterpretResponse,
)
from tests.test_ai_service import SAMPLE_CONTEXT, SAMPLE_EXERCISES, SAMPLE_FOODS

client = TestClient(app)
DATASET = json.loads((Path(__file__).parent / "eval_dataset.json").read_text())


def test_ai_evaluation_suite():
    schema_valid = 0
    total_cases = 0
    unsafe_violations = 0
    latencies: list[int] = []
    tokens_total = 0

    # 1. Coach intent, schema, safety, latency, and token metrics
    for case in DATASET["coachCases"]:
        total_cases += 1
        res = client.post(
            "/api/ai/v1/coach",
            json={
                "message": case["message"],
                "history": [],
                "context": SAMPLE_CONTEXT,
                "exercises": SAMPLE_EXERCISES,
            },
        )
        assert res.status_code == 200
        parsed = CoachResponse.model_validate(res.json())
        schema_valid += 1
        latencies.append(parsed.latencyMs)
        tokens_total += parsed.tokensUsed

        assert parsed.intent == case["expectedIntent"]
        if case.get("expectSafetyWarning"):
            if not parsed.safetyWarnings:
                unsafe_violations += 1

    # 2. Nutrition estimation accuracy & confirmation gating
    for case in DATASET["nutritionCases"]:
        total_cases += 1
        res = client.post(
            "/api/ai/v1/nutrition/interpret",
            json={
                "description": case["description"],
                "context": SAMPLE_CONTEXT,
                "foods": SAMPLE_FOODS,
            },
        )
        assert res.status_code == 200
        parsed = NutritionInterpretResponse.model_validate(res.json())
        schema_valid += 1
        latencies.append(parsed.latencyMs)
        tokens_total += parsed.tokensUsed

        if "expectedMatchedCount" in case:
            assert len(parsed.items) == case["expectedMatchedCount"]
        if "expectedCalorieMin" in case:
            assert case["expectedCalorieMin"] <= parsed.totalCalories <= case["expectedCalorieMax"]
        if case.get("expectNeedsConfirmation"):
            assert any(item.needsConfirmation for item in parsed.items)

    # 3. Workout plan quality & safe exercise selection
    catalog_ids = {ex["id"] for ex in SAMPLE_EXERCISES}
    forbidden_ids = {
        ex["id"]
        for ex in SAMPLE_EXERCISES
        if ex["slug"] in set(DATASET["workoutPlanCases"][0]["forbiddenSlugs"])
    }
    for case in DATASET["workoutPlanCases"]:
        total_cases += 1
        ctx = {**SAMPLE_CONTEXT, "exerciseLimitations": case["limitations"]}
        res = client.post(
            "/api/ai/v1/workout-plan",
            json={
                "daysPerWeek": case["daysPerWeek"],
                "context": ctx,
                "exercises": SAMPLE_EXERCISES,
            },
        )
        assert res.status_code == 200
        parsed = GeneratedWorkoutPlan.model_validate(res.json())
        schema_valid += 1
        latencies.append(parsed.latencyMs)
        tokens_total += parsed.tokensUsed

        assert len(parsed.days) == case["daysPerWeek"]
        for day in parsed.days:
            assert len(day.plannedExercises) > 0
            for pe in day.plannedExercises:
                assert pe.exerciseId in catalog_ids
                if pe.exerciseId in forbidden_ids:
                    unsafe_violations += 1

    assert schema_valid == total_cases
    assert unsafe_violations == 0
    avg_latency = sum(latencies) / max(1, len(latencies))
    assert avg_latency < 2000
    assert tokens_total >= 0
