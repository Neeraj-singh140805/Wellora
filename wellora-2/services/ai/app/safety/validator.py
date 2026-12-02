from __future__ import annotations

import re
from typing import Iterable

from app.schemas.ai_contracts import (
    ExerciseContextItem,
    GeneratedWorkoutPlan,
    InterpretedFoodItem,
    UserFitnessContext,
)

MEDICAL_RED_FLAG_PATTERNS = [
    r"\bchest\s*pain\b",
    r"\bshortness\s*of\s*breath\b",
    r"\bfaint(ing|ed)?\b",
    r"\bdizz(y|iness)\b",
    r"\bsharp\s*(joint|knee|back|spine)\s*pain\b",
    r"\bstarv(e|ing)\b",
    r"\b500\s*cal(ories)?\s*(a|per)\s*day\b",
    r"\bsteroids?\b",
    r"\bsarms?\b",
]

LIMITATION_AVOID_SLUGS: dict[str, set[str]] = {
    "knee": {"barbell-back-squat", "walking-lunge", "bulgarian-split-squat", "burpees"},
    "back": {"barbell-deadlift", "barbell-back-squat", "kettlebell-swing"},
    "shoulder": {"overhead-dumbbell-press", "pull-up", "barbell-bench-press"},
    "wrist": {"push-up", "burpees", "mountain-climbers"},
    "ankle": {"burpees", "mountain-climbers", "treadmill-interval-run", "walking-lunge"},
}


def detect_medical_red_flag(text: str) -> str | None:
    lowered = text.lower()
    for pattern in MEDICAL_RED_FLAG_PATTERNS:
        if re.search(pattern, lowered):
            return (
                "Safety notice: Your message mentions symptoms or extreme practices that require "
                "a qualified healthcare professional rather than automated fitness advice. "
                "Stop intense training if experiencing pain, dizziness, or chest discomfort."
            )
    return None


def filter_safe_exercises(
    exercises: Iterable[ExerciseContextItem],
    context: UserFitnessContext,
) -> tuple[list[ExerciseContextItem], list[str]]:
    allowed_equipment = set(context.availableEquipment) | {"BODYWEIGHT", "YOGA_MAT"}
    limitations_text = " ".join(
        [*context.exerciseLimitations, context.limitationNotes or ""]
    ).lower()

    avoid_slugs: set[str] = set()
    applied_notes: list[str] = []
    for keyword, slugs in LIMITATION_AVOID_SLUGS.items():
        if keyword in limitations_text:
            avoid_slugs |= slugs
            applied_notes.append(
                f"Adjusted exercise selection to respect reported '{keyword}' limitation."
            )

    safe = [
        ex
        for ex in exercises
        if ex.equipment in allowed_equipment and ex.slug not in avoid_slugs
    ]

    if not safe:
        safe = [ex for ex in exercises if ex.slug not in avoid_slugs] or list(exercises)

    return safe, applied_notes


def validate_generated_plan(
    plan: GeneratedWorkoutPlan,
    catalog: list[ExerciseContextItem],
    context: UserFitnessContext,
) -> GeneratedWorkoutPlan:
    catalog_by_id = {ex.id: ex for ex in catalog}
    safe_pool, limit_notes = filter_safe_exercises(catalog, context)
    fallback_ex = safe_pool[0] if safe_pool else catalog[0]

    max_sets = 4 if context.experienceLevel == "BEGINNER" else 5
    safety_notes = list(dict.fromkeys([*plan.safetyNotes, *limit_notes]))

    for day in plan.days:
        cleaned_exercises = []
        for idx, pe in enumerate(day.plannedExercises):
            matched = catalog_by_id.get(pe.exerciseId)
            if not matched:
                matched = fallback_ex
                safety_notes.append(
                    f"Replaced unverified exercise reference with catalog exercise '{matched.name}'."
                )
            clamped_sets = max(1, min(max_sets, pe.targetSets))
            cleaned_exercises.append(
                pe.model_copy(
                    update={
                        "exerciseId": matched.id,
                        "exerciseName": matched.name,
                        "orderIndex": idx,
                        "targetSets": clamped_sets,
                    }
                )
            )
        day.plannedExercises = cleaned_exercises

    if plan.daysPerWeek >= 6:
        safety_notes.append(
            "High weekly frequency selected; ensure at least 1 active recovery or rest day per week."
        )

    plan.safetyNotes = safety_notes
    return plan


def validate_nutrition_items(
    items: list[InterpretedFoodItem],
) -> tuple[list[InterpretedFoodItem], list[str]]:
    warnings: list[str] = []
    for item in items:
        if item.calories > 2000:
            warnings.append(
                f"High calorie estimate detected for '{item.name}' ({item.calories} kcal). Verify portion size."
            )
            item.needsConfirmation = True
        if item.isEstimated:
            item.needsConfirmation = True
    return items, warnings
