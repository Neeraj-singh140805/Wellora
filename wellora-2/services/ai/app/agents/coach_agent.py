from __future__ import annotations

import re
import time

from app.agents.intent_detector import detect_intent
from app.safety.validator import detect_medical_red_flag
from app.schemas.ai_contracts import CoachRequest, CoachResponse, ExerciseContextItem
from app.services.exercise_retriever import retrieve_relevant_exercises
from app.services.llm_client import generate_structured_json


def _build_general_coaching_fallback(
    req: CoachRequest,
    relevant_exercises: list[ExerciseContextItem],
    goals_text: str,
) -> tuple[str, list[str]]:
    ctx = req.context
    msg = req.message.strip()
    lowered = msg.lower()
    ex_names = ", ".join(e.name for e in relevant_exercises[:3]) if relevant_exercises else "bodyweight basics"

    # 1. Short acknowledgments / greetings ("ok", "hi", "thanks", etc.)
    if re.fullmatch(r"(ok|okay|k|cool|nice|great|thanks|thank you|got it|sure|yes|yep|hi|hello|hey)[!.\s]*", lowered):
        if lowered in {"hi", "hello", "hey"}:
            return (
                f"Hey {ctx.name}! I'm your Wellora Coach. You're currently set for {ctx.workoutFrequencyPerWeek}x/week "
                f"({ctx.workoutDurationMinutes} min) focused on {goals_text}. What would you like to work on today?",
                [
                    "Ask about an exercise (e.g., 'How do I do push-ups cleanly?')",
                    "Ask for meal macro guidance or today's calorie/protein gap.",
                ],
            )
        prev_assistant = next(
            (turn.content for turn in reversed(req.history) if turn.role == "ASSISTANT"),
            "",
        )
        if prev_assistant:
            return (
                "Got it — whenever you're ready, we can turn that into today's session or check your nutrition targets. "
                f"Right now you're at {ctx.recentSessionsCount7d}/{ctx.workoutFrequencyPerWeek} sessions this week and "
                f"{ctx.todayCalories}/{ctx.dailyCalorieTarget} kcal today.",
                [
                    "Log today's sets in Workout Studio or run the AI Workout Generator.",
                    "Ask a specific follow-up about form, nutrition, sleep, or recovery.",
                ],
            )
        return (
            f"Ready when you are, {ctx.name}. Ask any question about workouts, recovery, posture, or nutrition.",
            [
                "Try: 'Build me a 3-day home fat-loss plan'",
                "Try: 'How much protein do I have left today?'",
            ],
        )

    # 2. Height / growth / posture questions
    if re.search(r"\b(height|tall|taller|grow taller|growth plate|stature)\b", lowered):
        return (
            "At age 21, long-bone growth plates have typically fused, so workouts or supplements cannot increase skeletal bone length. "
            "However, targeted posture work—spinal decompression, thoracic extension, core bracing, and glute strengthening—can reduce slouching "
            "and help you stand 1–2 cm taller with stronger alignment. Prioritize 7–9 hours of sleep and adequate protein/calcium as well.",
            [
                f"Practice posture & core alignment movements ({ex_names}) 3x/week.",
                "Add daily thoracic extensions and doorway chest stretches to counter desk posture.",
            ],
        )

    # 3. Weight loss / fat loss / belly fat / slimming
    if re.search(r"\b(lose weight|fat loss|lose fat|belly|slim|lean|cut|weight loss)\b", lowered):
        cal_left = max(0, ctx.dailyCalorieTarget - ctx.todayCalories)
        return (
            f"Sustainable fat loss comes from a steady calorie deficit paired with resistance training and daily movement—not spot reduction. "
            f"Your target is {ctx.dailyCalorieTarget} kcal/day with {ctx.dailyProteinTargetG}g protein ({cal_left} kcal left today) "
            f"alongside {ctx.workoutFrequencyPerWeek}x/week sessions.",
            [
                f"Hit {ctx.dailyProteinTargetG}g protein today to preserve muscle while losing fat.",
                f"Combine compound movements ({ex_names}) with 7,000–9,000 daily steps.",
            ],
        )

    # 4. Muscle gain / strength / bulk / toning / arms / chest / back / legs
    if re.search(r"\b(muscle|hypertrophy|bulk|gain weight|strength|stronger|bicep|arms|chest|back|abs|glutes|legs|tone)\b", lowered):
        return (
            f"Building strength and lean muscle at your {ctx.experienceLevel.lower()} level depends on progressive overload "
            f"(gradually adding reps, sets, or load each week), eating near {ctx.dailyProteinTargetG}g protein/day, and recovering well. "
            f"Good movement options from your safe pool: {ex_names}.",
            [
                "Track reps and weight in Workout Studio so you beat last week by 1 rep or 2.5 kg.",
                f"Aim for {ctx.dailyProteinTargetG}g daily protein split across 3–4 meals.",
            ],
        )

    # 5. Sleep / recovery / rest / soreness / fatigue / stress / mobility
    if re.search(r"\b(sleep|recover|recovery|rest|tired|fatigue|sore|soreness|stretch|mobility|flexible|warm up|warmup)\b", lowered):
        sleep_note = (
            f"Your latest logged sleep is {ctx.latestSleepHours}h"
            if ctx.latestSleepHours is not None
            else "You haven't logged sleep today yet"
        )
        sore_note = (
            f" and soreness is {ctx.latestSorenessScore}/10."
            if ctx.latestSorenessScore is not None
            else "."
        )
        return (
            f"{sleep_note}{sore_note} Most training adaptation happens during sleep and low-stress recovery days. "
            "Aim for 7.5–9 hours of sleep, 5–10 minutes of gentle mobility/walking on off days, and steady hydration "
            f"({ctx.todayWaterMl}/{ctx.dailyWaterTargetMl} ml today).",
            [
                "Log sleep, soreness, and energy in the Recovery tab before heavy sessions.",
                "Swap high-intensity sets for a 20-minute mobility walk when soreness exceeds 7/10.",
            ],
        )

    # 6. Cardio / stamina / running / endurance
    if re.search(r"\b(cardio|stamina|endurance|run|running|jog|walk|steps|hiit|breath)\b", lowered):
        return (
            f"To build cardiovascular stamina at {ctx.experienceLevel.lower()} level, keep 70–80% of your cardio in conversational Zone 2 pace "
            "(brisk walking, cycling, or easy jogging for 25–35 min) and mix in 1 short higher-effort conditioning session per week.",
            [
                "Add 2x 25-minute brisk Zone 2 cardio sessions on non-strength days.",
                f"Use controlled bodyweight conditioning ({ex_names}) inside your {ctx.workoutDurationMinutes}-min window.",
            ],
        )

    # 7. Unmatched / open-ended question fallback (explicitly references user message, never generic boilerplate)
    return (
        f"You asked: \"{msg}\". Right now Wellora AI Coach is running in offline deterministic mode "
        "(live LLM key not configured in services/ai/.env), so I can only give rule-based fitness, workout, "
        f"nutrition, posture, and recovery coaching calibrated to your {goals_text} profile.",
        [
            "Ask a specific training, exercise form, fat-loss, nutrition, or recovery question for tailored coaching.",
            "Set LLM_API_KEY in wellora-2/services/ai/.env to enable full conversational AI answers.",
        ],
    )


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
    recent_history = [
        f"{turn.role}: {turn.content}" for turn in req.history[-8:]
    ]
    user_prompt = (
        f"Intent: {intent}\n"
        f"Athlete context: {req.context.model_dump_json()}\n"
        f"Retrieved exercises: {[e.name for e in relevant_exercises]}\n"
        f"Recent conversation history: {recent_history}\n"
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
        reply, actions = _build_general_coaching_fallback(
            req, relevant_exercises, goals_text
        )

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
