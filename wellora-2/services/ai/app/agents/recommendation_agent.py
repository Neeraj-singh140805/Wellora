from __future__ import annotations

import time

from app.schemas.ai_contracts import (
    AdaptiveRecommendationsRequest,
    AdaptiveRecommendationsResponse,
    RecommendationItem,
)
from app.services.llm_client import generate_structured_json


async def run_adaptive_recommendations(
    req: AdaptiveRecommendationsRequest,
) -> AdaptiveRecommendationsResponse:
    started = time.perf_counter()
    ctx = req.context

    system_prompt = (
        "You are Wellora 2.0 Adaptive Performance Engine. Analyze the athlete's real metrics "
        "and return JSON: {\"progressSummary\": string, \"recommendations\": "
        "[{\"category\": \"TRAINING\"|\"NUTRITION\"|\"RECOVERY\"|\"CONSISTENCY\", "
        "\"title\": string, \"summary\": string, \"priority\": \"HIGH\"|\"MEDIUM\"|\"LOW\"}]}"
    )
    llm_res = await generate_structured_json(
        system_prompt,
        f"Real athlete metrics: {ctx.model_dump_json()}",
    )

    if llm_res.data and isinstance(llm_res.data.get("recommendations"), list):
        try:
            recs = [
                RecommendationItem.model_validate(r)
                for r in llm_res.data["recommendations"][:4]
            ]
            summary = str(
                llm_res.data.get("progressSummary")
                or f"{ctx.recentSessionsCount7d} sessions completed this week."
            )
            return AdaptiveRecommendationsResponse(
                recommendations=recs,
                progressSummary=summary,
                safetyWarnings=[],
                providerUsed=llm_res.provider_used,
                usedFallback=False,
                tokensUsed=llm_res.tokens_used,
                latencyMs=int((time.perf_counter() - started) * 1000),
            )
        except Exception:
            pass

    recs: list[RecommendationItem] = []

    if ctx.recentSessionsCount7d < ctx.workoutFrequencyPerWeek:
        remaining = ctx.workoutFrequencyPerWeek - ctx.recentSessionsCount7d
        recs.append(
            RecommendationItem(
                category="TRAINING",
                title=f"{remaining} Planned Session(s) Remaining This Week",
                summary=f"You completed {ctx.recentSessionsCount7d}/{ctx.workoutFrequencyPerWeek} target workouts ({ctx.recentMinutes7d} min). Schedule a {ctx.workoutDurationMinutes}-minute session next.",
                priority="HIGH",
            )
        )
    else:
        recs.append(
            RecommendationItem(
                category="CONSISTENCY",
                title="Weekly Training Target Met",
                summary=f"Completed {ctx.recentSessionsCount7d}/{ctx.workoutFrequencyPerWeek} target workouts. Focus on sleep and progressive overload next week.",
                priority="MEDIUM",
            )
        )

    protein_gap = round(ctx.dailyProteinTargetG - ctx.todayProteinG)
    if protein_gap > 30:
        recs.append(
            RecommendationItem(
                category="NUTRITION",
                title=f"Close {protein_gap}g Daily Protein Gap",
                summary=f"Logged {round(ctx.todayProteinG, 1)}g of {ctx.dailyProteinTargetG}g target. Add paneer, dal + curd, eggs, or whey to support recovery.",
                priority="HIGH",
            )
        )

    if ctx.latestSorenessScore is not None and ctx.latestSorenessScore >= 7:
        recs.append(
            RecommendationItem(
                category="RECOVERY",
                title="Elevated Soreness Detected — Scale Load",
                summary=f"Latest soreness is {ctx.latestSorenessScore}/10. Prioritize hydration ({ctx.dailyWaterTargetMl} ml target) and mobility flow today.",
                priority="HIGH",
            )
        )
    elif ctx.latestSleepHours is not None and ctx.latestSleepHours < 6.5:
        recs.append(
            RecommendationItem(
                category="RECOVERY",
                title="Sleep Below 6.5 Hours",
                summary=f"Logged {ctx.latestSleepHours}h sleep. Keep RPE around 7–8 today and aim for 7.5+ hours tonight.",
                priority="MEDIUM",
            )
        )
    else:
        recs.append(
            RecommendationItem(
                category="RECOVERY",
                title="Hydration & Readiness Check",
                summary=f"Today's water intake is {ctx.todayWaterMl} / {ctx.dailyWaterTargetMl} ml. Log sleep and energy in Recovery for tailored readiness tracking.",
                priority="LOW",
            )
        )

    progress_summary = (
        f"7-day snapshot: {ctx.recentSessionsCount7d}/{ctx.workoutFrequencyPerWeek} workouts completed "
        f"({ctx.recentMinutes7d} min), today's intake {ctx.todayCalories}/{ctx.dailyCalorieTarget} kcal "
        f"and {round(ctx.todayProteinG, 1)}/{ctx.dailyProteinTargetG}g protein."
    )

    return AdaptiveRecommendationsResponse(
        recommendations=recs,
        progressSummary=progress_summary,
        safetyWarnings=[],
        providerUsed=llm_res.provider_used,
        usedFallback=True,
        tokensUsed=llm_res.tokens_used,
        latencyMs=int((time.perf_counter() - started) * 1000),
    )
