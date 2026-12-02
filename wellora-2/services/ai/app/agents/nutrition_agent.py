from __future__ import annotations

import time

from app.safety.validator import validate_nutrition_items
from app.schemas.ai_contracts import (
    NutritionInterpretRequest,
    NutritionInterpretResponse,
)
from app.services.food_retriever import interpret_meal_from_catalog
from app.services.llm_client import generate_structured_json


async def run_nutrition_interpreter(
    req: NutritionInterpretRequest,
) -> NutritionInterpretResponse:
    started = time.perf_counter()

    # Optional LLM normalization of complex descriptions into clean comma-separated segments;
    # nutritional numbers STILL come from verified FoodContextItem lookup (never invented by LLM!).
    normalized_text = req.description
    llm_res = await generate_structured_json(
        system_prompt=(
            "Extract individual food items and quantities from the meal description. "
            "Do NOT invent calories. Return JSON: {\"itemsText\": \"<comma-separated items with quantities>\"}."
        ),
        user_prompt=f"Meal description: {req.description}",
    )
    if llm_res.data and isinstance(llm_res.data.get("itemsText"), str):
        normalized_text = llm_res.data["itemsText"]

    items = interpret_meal_from_catalog(normalized_text, req.foods)
    items, warnings = validate_nutrition_items(items)

    total_cal = round(sum(i.calories for i in items), 1)
    total_pro = round(sum(i.proteinG for i in items), 1)
    total_carbs = round(sum(i.carbsG for i in items), 1)
    total_fat = round(sum(i.fatG for i in items), 1)

    uncertain_names = [i.name for i in items if i.needsConfirmation]
    clarifying_question = (
        f"Please confirm estimated portions before saving: {', '.join(uncertain_names)}."
        if uncertain_names
        else None
    )

    return NutritionInterpretResponse(
        items=items,
        totalCalories=total_cal,
        totalProteinG=total_pro,
        totalCarbsG=total_carbs,
        totalFatG=total_fat,
        clarifyingQuestion=clarifying_question,
        safetyWarnings=warnings,
        providerUsed=llm_res.provider_used,
        usedFallback=llm_res.used_fallback,
        tokensUsed=llm_res.tokens_used,
        latencyMs=int((time.perf_counter() - started) * 1000),
    )
