from __future__ import annotations

import time

from app.safety.validator import filter_safe_exercises, validate_generated_plan
from app.schemas.ai_contracts import (
    GeneratedPlannedExercise,
    GeneratedWorkoutDay,
    GeneratedWorkoutPlan,
    WorkoutGenerationRequest,
)
from app.services.llm_client import generate_structured_json


async def run_workout_generator(req: WorkoutGenerationRequest) -> GeneratedWorkoutPlan:
    started = time.perf_counter()
    ctx = req.context
    days_count = req.daysPerWeek or ctx.workoutFrequencyPerWeek
    days_count = max(1, min(7, days_count))

    safe_pool, limit_notes = filter_safe_exercises(req.exercises, ctx)
    if not safe_pool:
        safe_pool = req.exercises

    system_prompt = (
        "You are Wellora 2.0 AI Strength & Conditioning Architect. "
        "Create a structured workout plan using ONLY the provided exercise IDs. "
        "Return JSON with keys: title, description, rationale, days (array of {dayNumber, title, "
        "focusArea, estimatedMinutes, isRestDay, plannedExercises: [{exerciseId, exerciseName, "
        "orderIndex, targetSets, targetReps, restSeconds, notes}]})."
    )
    catalog_summary = [
        {
            "id": e.id,
            "name": e.name,
            "category": e.category,
            "primaryMuscle": e.primaryMuscle,
            "equipment": e.equipment,
            "difficulty": e.difficulty,
        }
        for e in safe_pool
    ]
    user_prompt = (
        f"Days per week: {days_count}\n"
        f"Goal override: {req.goalOverride}\n"
        f"Focus notes: {req.focusNotes}\n"
        f"Athlete context: {ctx.model_dump_json()}\n"
        f"Allowed exercise catalog: {catalog_summary}"
    )

    llm_res = await generate_structured_json(system_prompt, user_prompt)
    if llm_res.data and isinstance(llm_res.data.get("days"), list):
        try:
            candidate = GeneratedWorkoutPlan(
                title=str(llm_res.data.get("title") or f"{days_count}-Day AI Performance Plan"),
                description=str(llm_res.data.get("description") or "AI-structured split"),
                daysPerWeek=days_count,
                days=[GeneratedWorkoutDay.model_validate(d) for d in llm_res.data["days"]],
                rationale=str(llm_res.data.get("rationale") or "Aligned to equipment and goals."),
                safetyNotes=limit_notes,
                providerUsed=llm_res.provider_used,
                usedFallback=False,
                tokensUsed=llm_res.tokens_used,
                latencyMs=int((time.perf_counter() - started) * 1000),
            )
            return validate_generated_plan(candidate, req.exercises, ctx)
        except Exception:
            pass

    # Deterministic structured workout builder
    def pick(muscles: list[str], categories: list[str], n: int = 4):
        matches = [
            e
            for e in safe_pool
            if e.primaryMuscle in muscles or e.category in categories
        ]
        pool = matches if len(matches) >= n else safe_pool
        return pool[:n]

    goal_label = (req.goalOverride or (ctx.fitnessGoals[0] if ctx.fitnessGoals else "GENERAL_FITNESS")).replace("_", " ").title()
    target_reps = "6-10" if "STRENGTH" in ctx.fitnessGoals else "10-14"
    target_sets = 3 if ctx.experienceLevel == "BEGINNER" else 4

    day_blueprints = [
        ("Upper Body Push & Pull", "Chest, Back, Shoulders", pick(["Chest", "Back", "Shoulders"], ["STRENGTH", "HYPERTROPHY"], 4)),
        ("Lower Body Strength & Core", "Quads, Hamstrings, Glutes, Core", pick(["Quads", "Hamstrings", "Glutes", "Core"], ["STRENGTH"], 4)),
        ("Athletic Conditioning & Mobility", "Full Body, Cardiovascular, Mobility", pick(["Full Body", "Core", "Cardiovascular"], ["CARDIO", "MOBILITY"], 4)),
        ("Posterior Chain & Pull Focus", "Back, Hamstrings, Glutes", pick(["Back", "Hamstrings", "Glutes"], ["HYPERTROPHY", "STRENGTH"], 4)),
        ("Upper Hypertrophy & Stability", "Shoulders, Chest, Core", pick(["Shoulders", "Chest", "Core"], ["HYPERTROPHY", "CORE"], 4)),
        ("Active Recovery & Mobility", "Mobility, Core", pick(["Full Body", "Core"], ["MOBILITY"], 3)),
        ("Rest & Sleep Recovery", "Recovery", []),
    ]

    days: list[GeneratedWorkoutDay] = []
    for idx in range(days_count):
        title, focus, ex_list = day_blueprints[idx]
        is_rest = len(ex_list) == 0
        days.append(
            GeneratedWorkoutDay(
                dayNumber=idx + 1,
                title=title,
                focusArea=focus,
                estimatedMinutes=20 if is_rest else ctx.workoutDurationMinutes,
                isRestDay=is_rest,
                plannedExercises=[
                    GeneratedPlannedExercise(
                        exerciseId=ex.id,
                        exerciseName=ex.name,
                        orderIndex=ex_idx,
                        targetSets=target_sets,
                        targetReps="30-45s" if ex.category in {"CARDIO", "CORE"} else target_reps,
                        restSeconds=45 if ex.category == "CARDIO" else 75,
                        notes=ex.cues[0] if ex.cues else None,
                    )
                    for ex_idx, ex in enumerate(ex_list)
                ],
            )
        )

    plan = GeneratedWorkoutPlan(
        title=f"{days_count}-Day AI {goal_label} Plan",
        description=f"Tailored for {ctx.experienceLevel.lower()} {ctx.workoutLocation.lower()} training ({ctx.workoutDurationMinutes} min/session).",
        daysPerWeek=days_count,
        days=days,
        rationale=(
            f"Balanced compound-first volume across {days_count} day(s) matching your "
            f"{', '.join(ctx.availableEquipment).lower()} equipment."
        ),
        safetyNotes=limit_notes,
        providerUsed=llm_res.provider_used,
        usedFallback=True,
        tokensUsed=llm_res.tokens_used,
        latencyMs=int((time.perf_counter() - started) * 1000),
    )
    return validate_generated_plan(plan, req.exercises, ctx)
