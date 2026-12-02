from __future__ import annotations

from app.safety.validator import filter_safe_exercises
from app.schemas.ai_contracts import ExerciseContextItem, UserFitnessContext


def retrieve_relevant_exercises(
    query: str,
    exercises: list[ExerciseContextItem],
    context: UserFitnessContext,
    limit: int = 4,
) -> tuple[list[ExerciseContextItem], list[str]]:
    safe_pool, notes = filter_safe_exercises(exercises, context)
    tokens = {t.strip(".,?!").lower() for t in query.split() if len(t) > 2}

    scored: list[tuple[int, ExerciseContextItem]] = []
    for ex in safe_pool:
        haystack = f"{ex.name} {ex.category} {ex.primaryMuscle} {ex.equipment}".lower()
        score = sum(3 if tok in ex.name.lower() else 1 for tok in tokens if tok in haystack)
        if ex.difficulty == context.experienceLevel:
            score += 1
        scored.append((score, ex))

    scored.sort(key=lambda pair: pair[0], reverse=True)
    selected = [ex for score, ex in scored if score > 0][:limit]
    if not selected:
        selected = safe_pool[:limit]
    return selected, notes
