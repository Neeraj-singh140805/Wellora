from __future__ import annotations

import re

from app.safety.validator import detect_medical_red_flag
from app.schemas.ai_contracts import CoachIntent


def detect_intent(message: str) -> CoachIntent:
    if detect_medical_red_flag(message):
        return "MEDICAL_RED_FLAG"

    lowered = message.lower()

    if re.search(r"\b(build|create|generate|make|give)\b.*\b(plan|workout|split|routine|program)\b", lowered):
        return "WORKOUT_GENERATION"
    if re.search(r"\b(adjust|modify|swap|replace|sore|tired|skip|lighter|deload|rest day)\b.*\b(workout|session|plan|exercise|today)\b", lowered):
        return "WORKOUT_ADJUSTMENT"
    if re.search(r"\b(how to|form|technique|cue|cues|explain|muscles worked|perform|posture)\b", lowered):
        return "EXERCISE_EXPLANATION"
    if re.search(r"\b(protein|calorie|calories|meal|eat|diet|roti|dal|paneer|nutrition|carb|carbs|macro|macros|water|hydrat|food|breakfast|lunch|dinner)\b", lowered):
        return "NUTRITION_GUIDANCE"
    if re.search(r"\b(progress|summary|stats|how am i doing|week|streak|consistency|review)\b", lowered):
        return "PROGRESS_SUMMARY"

    return "GENERAL_COACHING"
