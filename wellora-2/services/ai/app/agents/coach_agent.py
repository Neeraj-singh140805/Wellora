from __future__ import annotations

import time

from app.agents.intent_detector import detect_intent
from app.safety.validator import detect_medical_red_flag
from app.schemas.ai_contracts import CoachRequest, CoachResponse
from app.services.exercise_retriever import retrieve_relevant_exercises
from app.services.llm_client import generate_structured_json


async def run_coach_agent(req: CoachRequest) -> CoachResponse:
    started = time.perf_counter()
    intent = detect_intent(req.message)
    red_flag = detect_medical_red_flag(req.message)
    safety_warnings: list[str] = []

    if red_flag or intent == "MEDICAL_RED_FLAG":
        return CoachResponse(
            intent="MEDICAL_RED_FLAG",
            reply=red_flag
            or "Please pause training and consult a qualified medical professional for severe pain or systemic symptoms.",
            actionItems=[
                "Stop any movement causing sharp pain, dizziness, or chest discomfort.",
                "Seek evaluation from a licensed clinician before resuming intense training.",
            ],
            suggestedExercises=[],
            safetyWarnings=["Medical red-flag safety filter triggered."],
            providerUsed="safety-guard",
            usedFallback=True,
            tokensUsed=0,
            latencyMs=int((time.perf_counter() - started) * 1000),
        )

    relevant_exercises, limit_notes = retrieve_relevant_exercises(
        req.message, req.exercises, req.context, limit=3
    )
    safety_warnings.extend(limit_notes)

    system_prompt = (
        "You are Wellora 2.0 AI Fitness Coach. Be concise, practical, and evidence-aligned. "
        "Never invent medical diagnoses or promise medical outcomes. Respect the athlete's equipment "
        "and limitations. Return JSON with keys: reply (string), actionItems (array of 2-4 strings)."
    )
    user_prompt = (
        f"Intent: {intent}\n"
        f"Athlete context: {req.context.model_dump_json()}\n"
        f"Retrieved exercises: {[e.name for e in relevant_exercises]}\n"
        f"User message: {req.message}"
    )

    llm_res = await generate_structured_json(system_prompt, user_prompt)
    if llm_res.data and isinstance(llm_res.data.get("reply"), str):
        action_items = [
            str(x) for x in llm_res.data.get("actionItems", []) if isinstance(x, str)
        ][:4]
        return CoachResponse(
            intent=intent,
            reply=llm_res.data["reply"],
            actionItems=action_items,
            suggestedExercises=relevant_exercises,
            safetyWarnings=safety_warnings,
            providerUsed=llm_res.provider_used,
            usedFallback=False,
            tokensUsed=llm_res.tokens_used,
            latencyMs=int((time.perf_counter() - started) * 1000),
        )

    # Deterministic context-aware fallback
    ctx = req.context
    goals_text = ", ".join(g.replace("_", " ").lower() for g in ctx.fitnessGoals) or "general fitness"

    if intent == "EXERCISE_EXPLANATION" and relevant_exercises:
        ex = relevant_exercises[0]
        cues_str = "; ".join(ex.cues[:3]) if ex.cues else "Control both eccentric and concentric phases"
        steps_str = " ".join(ex.instructions[:2])
        reply = (
            f"{ex.name} targets {ex.primaryMuscle} ({ex.equipment.lower()}). "
            f"Execution: {steps_str} Key coaching cues: {cues_str}."
        )
        actions = [
            f"Start with 2–3 controlled sets matched to your {ctx.experienceLevel.lower()} level.",
            "Stop 1–2 reps short of technical breakdown.",
        ]
    elif intent == "NUTRITION_GUIDANCE":
        protein_gap = max(0, round(ctx.dailyProteinTargetG - ctx.todayProteinG))
        cal_gap = max(0, ctx.dailyCalorieTarget - ctx.todayCalories)
        reply = (
            f"Today you have logged {ctx.todayCalories} / {ctx.dailyCalorieTarget} kcal and "
            f"{round(ctx.todayProteinG, 1)}g / {ctx.dailyProteinTargetG}g protein "
            f"({ctx.todayWaterMl} / {ctx.dailyWaterTargetMl} ml water). "
            f"You have ~{cal_gap} kcal and ~{protein_gap}g protein remaining toward your daily target."
        )
        actions = [
            "Anchor your next meal around verified protein staples (paneer, dal, curd, eggs, or chicken).",
            f"Aim for another {max(0, ctx.dailyWaterTargetMl - ctx.todayWaterMl)} ml water across the day.",
        ]
    elif intent == "PROGRESS_SUMMARY":
        reply = (
            f"Over the last 7 days you completed {ctx.recentSessionsCount7d} / {ctx.workoutFrequencyPerWeek} "
            f"planned sessions ({ctx.recentMinutes7d} active minutes) aligned with your {goals_text} focus."
        )
        actions = [
            "Keep consistency above perfection—log sets cleanly in Workout Studio.",
            "Pair training days with sleep and soreness check-ins in Recovery.",
        ]
    elif intent == "WORKOUT_ADJUSTMENT":
        soreness_note = (
            f" With soreness at {ctx.latestSorenessScore}/10,"
            if ctx.latestSorenessScore is not None
            else ""
        )
        reply = (
            f"Based on your {ctx.experienceLevel.lower()} profile ({ctx.workoutLocation.lower()}){soreness_note} "
            f"you can reduce working sets by 1 per movement or swap high-impact exercises for controlled options below."
        )
        actions = [
            "Trim accessory volume by 25–30% if fatigue or soreness is elevated.",
            "Use the Workout Studio swap button to substitute any movement.",
        ]
    elif intent == "WORKOUT_GENERATION":
        names = ", ".join(e.name for e in relevant_exercises)
        reply = (
            f"For your {ctx.workoutFrequencyPerWeek}x/week {ctx.workoutDurationMinutes}-min {ctx.workoutLocation.lower()} setup "
            f"focused on {goals_text}, prioritize compound movements first ({names}). "
            "Use the AI Workout Generator tab to build and save the full multi-day split directly to your plans."
        )
        actions = [
            "Open 'Generate AI Plan' to persist a tailored split to PostgreSQL.",
            "Warm up 5 minutes before your first working set.",
        ]
    else:
        reply = (
            f"You are calibrated for {ctx.workoutFrequencyPerWeek} weekly sessions ({ctx.workoutDurationMinutes} min) "
            f"targeting {goals_text} at {ctx.experienceLevel.lower()} level. "
            f"This week: {ctx.recentSessionsCount7d} session(s) completed and {ctx.todayCalories} kcal logged today."
        )
        actions = [
            "Ask me to explain exercise technique, adjust today's load, or interpret a meal.",
            "Use the Workout Generator to create an adaptive training split.",
        ]

    return CoachResponse(
        intent=intent,
        reply=reply,
        actionItems=actions,
        suggestedExercises=relevant_exercises,
        safetyWarnings=safety_warnings,
        providerUsed=llm_res.provider_used,
        usedFallback=True,
        tokensUsed=llm_res.tokens_used,
        latencyMs=int((time.perf_counter() - started) * 1000),
    )
