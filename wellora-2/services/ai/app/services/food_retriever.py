from __future__ import annotations

import re

from app.schemas.ai_contracts import FoodContextItem, InterpretedFoodItem

WORD_NUMBERS: dict[str, float] = {
    "half": 0.5,
    "quarter": 0.25,
    "a": 1.0,
    "an": 1.0,
    "one": 1.0,
    "two": 2.0,
    "three": 3.0,
    "four": 4.0,
    "five": 5.0,
    "six": 6.0,
}

SYNONYM_MAP: dict[str, list[str]] = {
    "whole-wheat-roti-chapati": ["roti", "rotis", "chapati", "chapatis", "phulka", "phulkas"],
    "steamed-white-rice": ["white rice", "steamed rice", "chawal", "rice"],
    "cooked-brown-rice": ["brown rice"],
    "toor-moong-dal-cooked": ["dal", "daal", "toor dal", "moong dal", "lentils"],
    "rajma-masala": ["rajma", "kidney beans"],
    "chole-chickpea-curry": ["chole", "chana masala", "chickpea"],
    "paneer-fresh": ["paneer", "cottage cheese"],
    "paneer-bhurji": ["paneer bhurji"],
    "kanda-poha": ["poha", "kanda poha"],
    "steamed-idli": ["idli", "idlis"],
    "plain-dosa": ["plain dosa", "dosa"],
    "masala-dosa": ["masala dosa"],
    "plain-curd-dahi": ["curd", "dahi", "yogurt"],
    "moong-dal-chilla": ["chilla", "moong dal chilla", "cheela"],
    "mixed-vegetable-sabzi": ["sabzi", "veg sabzi", "mixed vegetables", "vegetables"],
    "spinach-palak-cooked": ["palak", "spinach"],
    "steamed-broccoli": ["broccoli"],
    "cucumber-tomato-salad": ["salad", "cucumber salad"],
    "banana-medium": ["banana", "bananas"],
    "apple-medium": ["apple", "apples"],
    "fresh-papaya": ["papaya"],
    "boiled-whole-eggs": ["egg", "eggs", "boiled egg", "boiled eggs"],
    "grilled-chicken-breast": ["chicken", "chicken breast"],
    "rolled-oats-dry": ["oats", "oatmeal"],
    "whey-protein-isolate": ["whey", "protein shake", "whey protein"],
    "roasted-chana": ["roasted chana", "chana"],
    "raw-almonds": ["almonds", "badam"],
    "toned-milk": ["milk", "doodh"],
}


def _extract_quantity(segment: str) -> tuple[float, bool]:
    # Check numeric grams like "150g" or "200 ml"
    gram_match = re.search(r"(\d+(?:\.\d+)?)\s*(g|gm|grams|ml)\b", segment, re.I)
    if gram_match:
        return float(gram_match.group(1)), True

    num_match = re.search(r"\b(\d+(?:\.\d+)?)\b", segment)
    if num_match:
        return float(num_match.group(1)), False

    for word, val in WORD_NUMBERS.items():
        if re.search(rf"\b{word}\b", segment, re.I):
            return val, False

    return 1.0, False


def _match_food(segment: str, foods: list[FoodContextItem]) -> FoodContextItem | None:
    lowered = segment.lower()
    foods_by_slug = {f.slug: f for f in foods}

    # Check longest synonym phrases first (e.g. "masala dosa" before "dosa")
    best_match: tuple[int, FoodContextItem] | None = None
    for slug, aliases in SYNONYM_MAP.items():
        food = foods_by_slug.get(slug)
        if not food:
            continue
        for alias in aliases:
            if re.search(rf"\b{re.escape(alias)}\b", lowered):
                if not best_match or len(alias) > best_match[0]:
                    best_match = (len(alias), food)

    if best_match:
        return best_match[1]

    # Fallback direct name containment
    for food in foods:
        if food.name.lower() in lowered:
            return food

    return None


def interpret_meal_from_catalog(
    description: str,
    foods: list[FoodContextItem],
) -> list[InterpretedFoodItem]:
    segments = [
        s.strip()
        for s in re.split(r",|\band\b|\+|with\b|\n", description, flags=re.I)
        if s.strip()
    ]

    items: list[InterpretedFoodItem] = []
    for seg in segments:
        raw_qty, is_gram_unit = _extract_quantity(seg)
        matched = _match_food(seg, foods)
        if matched:
            if is_gram_unit and matched.servingGrams > 0:
                multiplier = round(raw_qty / matched.servingGrams, 2)
                portion_label = f"{int(raw_qty) if raw_qty.is_integer() else raw_qty}g"
                is_estimated = True
            else:
                # Special handling: idli seed serving is 2 idlis
                if matched.slug == "steamed-idli" and not re.search(r"serving|plate", seg, re.I):
                    multiplier = round(raw_qty / 2.0, 2)
                    portion_label = f"{int(raw_qty) if raw_qty.is_integer() else raw_qty} idli(s)"
                elif matched.slug == "boiled-whole-eggs" and not re.search(r"serving", seg, re.I):
                    multiplier = round(raw_qty / 2.0, 2)
                    portion_label = f"{int(raw_qty) if raw_qty.is_integer() else raw_qty} egg(s)"
                else:
                    multiplier = raw_qty
                    portion_label = matched.servingLabel
                is_estimated = bool(re.search(r"bowl|katori|plate|some|few", seg, re.I))

            multiplier = max(0.25, min(20.0, multiplier))
            items.append(
                InterpretedFoodItem(
                    foodId=matched.id,
                    name=matched.name,
                    quantity=multiplier,
                    portionLabel=portion_label,
                    calories=round(matched.calories * multiplier, 1),
                    proteinG=round(matched.proteinG * multiplier, 1),
                    carbsG=round(matched.carbsG * multiplier, 1),
                    fatG=round(matched.fatG * multiplier, 1),
                    isEstimated=is_estimated,
                    needsConfirmation=is_estimated,
                    confidence="HIGH" if not is_estimated else "MEDIUM",
                    source=f"Verified Catalog ({matched.name})",
                )
            )
        else:
            # Unknown food item: do not invent precise verified numbers; mark clearly as unconfirmed estimate
            clean_name = re.sub(r"^\d+(?:\.\d+)?\s*(g|ml|bowl|plate|cup)?\s*", "", seg, flags=re.I).strip()
            if len(clean_name) < 2:
                clean_name = seg
            items.append(
                InterpretedFoodItem(
                    foodId=None,
                    name=clean_name.title(),
                    quantity=1.0,
                    portionLabel="1 estimated serving (unverified)",
                    calories=180.0,
                    proteinG=5.0,
                    carbsG=25.0,
                    fatG=6.0,
                    isEstimated=True,
                    needsConfirmation=True,
                    confidence="LOW",
                    source="Approximate Estimate — Confirm Before Saving",
                )
            )

    return items
