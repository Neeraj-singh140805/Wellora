import { logger } from "../../lib/logger.js";

export interface FallbackExerciseItem {
  id: string;
  slug: string;
  name: string;
  category: string;
  primaryMuscle: string;
  equipment: string;
  difficulty: string;
  instructions: string[];
  cues: string[];
}

export interface FallbackFoodItem {
  id: string;
  name: string;
  slug: string;
  servingLabel: string;
  servingGrams: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  isIndian: boolean;
}

export interface FallbackFitnessContext {
  userId: string;
  name: string;
  fitnessGoals: string[];
  experienceLevel: string;
  workoutFrequencyPerWeek: number;
  workoutDurationMinutes: number;
  availableEquipment: string[];
  workoutLocation: string;
  dietaryPreferences: string[];
  exerciseLimitations: string[];
  limitationNotes: string | null;
  dailyCalorieTarget: number;
  dailyProteinTargetG: number;
  dailyWaterTargetMl: number;
  recentSessionsCount7d: number;
  recentMinutes7d: number;
  todayCalories: number;
  todayProteinG: number;
  todayWaterMl: number;
  latestSleepHours: number | null;
  latestSorenessScore: number | null;
}

interface ChatHistoryTurn {
  role: string;
  content: string;
}

const MEDICAL_RED_FLAG_PATTERNS = [
  /\bchest\s*pain\b/i,
  /\bshortness\s*of\s*breath\b/i,
  /\bfaint(ing|ed)?\b/i,
  /\bdizz(y|iness)\b/i,
  /\bsharp\s*(joint|knee|back|spine)\s*pain\b/i,
  /\bstarv(e|ing)\b/i,
  /\b500\s*cal(ories)?\s*(a|per)\s*day\b/i,
  /\bsteroids?\b/i,
  /\bsarms?\b/i,
];

const LIMITATION_AVOID_SLUGS: Record<string, string[]> = {
  knee: ["barbell-back-squat", "walking-lunge", "bulgarian-split-squat", "burpees"],
  back: ["barbell-deadlift", "barbell-back-squat", "kettlebell-swing"],
  shoulder: ["overhead-dumbbell-press", "pull-up", "barbell-bench-press"],
  wrist: ["push-up", "burpees", "mountain-climbers"],
  ankle: ["burpees", "mountain-climbers", "treadmill-interval-run", "walking-lunge"],
};

function detectMedicalRedFlag(text: string): string | null {
  for (const pattern of MEDICAL_RED_FLAG_PATTERNS) {
    if (pattern.test(text)) {
      return (
        "Safety notice: Your message mentions symptoms or extreme practices that require " +
        "a qualified healthcare professional rather than automated fitness advice. " +
        "Stop intense training if experiencing pain, dizziness, or chest discomfort."
      );
    }
  }
  return null;
}

function detectCoachIntent(message: string) {
  if (detectMedicalRedFlag(message)) return "MEDICAL_RED_FLAG" as const;
  const lowered = message.toLowerCase();

  if (/\b(build|create|generate|make|give)\b.*\b(plan|workout|split|routine|program)\b/.test(lowered)) {
    return "WORKOUT_GENERATION" as const;
  }
  if (/\b(adjust|modify|swap|replace|sore|tired|skip|lighter|deload|rest day)\b.*\b(workout|session|plan|exercise|today)\b/.test(lowered)) {
    return "WORKOUT_ADJUSTMENT" as const;
  }
  if (/\b(how to|form|technique|cue|cues|explain|muscles worked|perform|posture)\b/.test(lowered)) {
    return "EXERCISE_EXPLANATION" as const;
  }
  if (/\b(protein|calorie|calories|meal|eat|diet|roti|dal|paneer|nutrition|carb|carbs|macro|macros|water|hydrat|food|breakfast|lunch|dinner)\b/.test(lowered)) {
    return "NUTRITION_GUIDANCE" as const;
  }
  if (/\b(progress|summary|stats|how am i doing|week|streak|consistency|review)\b/.test(lowered)) {
    return "PROGRESS_SUMMARY" as const;
  }
  return "GENERAL_COACHING" as const;
}

function filterSafeExercises(
  exercises: FallbackExerciseItem[],
  context: FallbackFitnessContext
): { safe: FallbackExerciseItem[]; notes: string[] } {
  const allowedEquipment = new Set([...context.availableEquipment, "BODYWEIGHT", "YOGA_MAT"]);
  const limitationsText = [
    ...context.exerciseLimitations,
    context.limitationNotes ?? "",
  ]
    .join(" ")
    .toLowerCase();

  const avoidSlugs = new Set<string>();
  const notes: string[] = [];
  for (const [keyword, slugs] of Object.entries(LIMITATION_AVOID_SLUGS)) {
    if (limitationsText.includes(keyword)) {
      for (const s of slugs) avoidSlugs.add(s);
      notes.push(`Adjusted exercise selection to respect reported '${keyword}' limitation.`);
    }
  }

  let safe = exercises.filter(
    (ex) => allowedEquipment.has(ex.equipment) && !avoidSlugs.has(ex.slug)
  );
  if (safe.length === 0) {
    safe = exercises.filter((ex) => !avoidSlugs.has(ex.slug));
  }
  if (safe.length === 0) {
    safe = [...exercises];
  }
  return { safe, notes };
}

function retrieveRelevantExercises(
  query: string,
  exercises: FallbackExerciseItem[],
  context: FallbackFitnessContext,
  limit = 3
) {
  const { safe, notes } = filterSafeExercises(exercises, context);
  const tokens = new Set(
    query
      .split(/\s+/)
      .map((t) => t.replace(/[.,?!]/g, "").toLowerCase())
      .filter((t) => t.length > 2)
  );

  const scored = safe.map((ex) => {
    const haystack = `${ex.name} ${ex.category} ${ex.primaryMuscle} ${ex.equipment}`.toLowerCase();
    let score = 0;
    for (const tok of tokens) {
      if (haystack.includes(tok)) {
        score += ex.name.toLowerCase().includes(tok) ? 3 : 1;
      }
    }
    if (ex.difficulty === context.experienceLevel) {
      score += 1;
    }
    return { score, ex };
  });

  scored.sort((a, b) => b.score - a.score);
  const matched = scored.filter((item) => item.score > 0).slice(0, limit).map((i) => i.ex);
  return {
    relevant: matched.length > 0 ? matched : safe.slice(0, limit),
    notes,
  };
}

function buildGeneralCoachingReply(
  message: string,
  history: ChatHistoryTurn[],
  ctx: FallbackFitnessContext,
  relevant: FallbackExerciseItem[],
  goalsText: string
): { reply: string; actionItems: string[] } {
  const msg = message.trim();
  const lowered = msg.toLowerCase();
  const exNames =
    relevant.length > 0
      ? relevant.slice(0, 3).map((e) => e.name).join(", ")
      : "bodyweight basics";

  if (/^(ok|okay|k|cool|nice|great|thanks|thank you|got it|sure|yes|yep|hi|hello|hey)[!.\s]*$/.test(lowered)) {
    if (lowered === "hi" || lowered === "hello" || lowered === "hey") {
      return {
        reply: `Hey ${ctx.name}! I'm your Wellora Coach. You're currently set for ${ctx.workoutFrequencyPerWeek}x/week (${ctx.workoutDurationMinutes} min) focused on ${goalsText}. What would you like to work on today?`,
        actionItems: [
          "Ask about an exercise (e.g., 'How do I do push-ups cleanly?')",
          "Ask for meal macro guidance or today's calorie/protein gap.",
        ],
      };
    }

    const hadPriorAssistant = history.some((turn) => turn.role === "ASSISTANT");
    if (hadPriorAssistant) {
      return {
        reply: `Got it — whenever you're ready, we can turn that into today's session or check your nutrition targets. Right now you're at ${ctx.recentSessionsCount7d}/${ctx.workoutFrequencyPerWeek} sessions this week and ${ctx.todayCalories}/${ctx.dailyCalorieTarget} kcal today.`,
        actionItems: [
          "Log today's sets in Workout Studio or run the AI Workout Generator.",
          "Ask a specific follow-up about form, nutrition, sleep, or recovery.",
        ],
      };
    }

    return {
      reply: `Ready when you are, ${ctx.name}. Ask any question about workouts, recovery, posture, or nutrition.`,
      actionItems: [
        "Try: 'Build me a 3-day home fat-loss plan'",
        "Try: 'How much protein do I have left today?'",
      ],
    };
  }

  if (/\b(height|tall|taller|grow taller|growth plate|stature)\b/.test(lowered)) {
    return {
      reply:
        "In adulthood (around 21+), long-bone growth plates have typically fused, so workouts or supplements cannot increase skeletal bone length. " +
        "However, targeted posture work—spinal decompression, thoracic extension, core bracing, and glute strengthening—can reduce slouching " +
        "and help you stand 1–2 cm taller with stronger alignment. Prioritize 7–9 hours of sleep and adequate protein/calcium as well.",
      actionItems: [
        `Practice posture & core alignment movements (${exNames}) 3x/week.`,
        "Add daily thoracic extensions and doorway chest stretches to counter desk posture.",
      ],
    };
  }

  if (/\b(lose weight|fat loss|lose fat|belly|slim|lean|cut|weight loss)\b/.test(lowered)) {
    const calLeft = Math.max(0, ctx.dailyCalorieTarget - ctx.todayCalories);
    return {
      reply: `Sustainable fat loss comes from a steady calorie deficit paired with resistance training and daily movement—not spot reduction. Your target is ${ctx.dailyCalorieTarget} kcal/day with ${ctx.dailyProteinTargetG}g protein (${calLeft} kcal left today) alongside ${ctx.workoutFrequencyPerWeek}x/week sessions.`,
      actionItems: [
        `Hit ${ctx.dailyProteinTargetG}g protein today to preserve muscle while losing fat.`,
        `Combine compound movements (${exNames}) with 7,000–9,000 daily steps.`,
      ],
    };
  }

  if (/\b(muscle|hypertrophy|bulk|gain weight|strength|stronger|bicep|arms|chest|back|abs|glutes|legs|tone)\b/.test(lowered)) {
    return {
      reply: `Building strength and lean muscle at your ${ctx.experienceLevel.toLowerCase()} level depends on progressive overload (gradually adding reps, sets, or load each week), eating near ${ctx.dailyProteinTargetG}g protein/day, and recovering well. Good movement options from your safe pool: ${exNames}.`,
      actionItems: [
        "Track reps and weight in Workout Studio so you beat last week by 1 rep or 2.5 kg.",
        `Aim for ${ctx.dailyProteinTargetG}g daily protein split across 3–4 meals.`,
      ],
    };
  }

  if (/\b(sleep|recover|recovery|rest|tired|fatigue|sore|soreness|stretch|mobility|flexible|warm up|warmup)\b/.test(lowered)) {
    const sleepNote =
      ctx.latestSleepHours !== null
        ? `Your latest logged sleep is ${ctx.latestSleepHours}h`
        : "You haven't logged sleep today yet";
    const soreNote =
      ctx.latestSorenessScore !== null ? ` and soreness is ${ctx.latestSorenessScore}/10.` : ".";
    return {
      reply: `${sleepNote}${soreNote} Most training adaptation happens during sleep and low-stress recovery days. Aim for 7.5–9 hours of sleep, 5–10 minutes of gentle mobility/walking on off days, and steady hydration (${ctx.todayWaterMl}/${ctx.dailyWaterTargetMl} ml today).`,
      actionItems: [
        "Log sleep, soreness, and energy in the Recovery tab before heavy sessions.",
        "Swap high-intensity sets for a 20-minute mobility walk when soreness exceeds 7/10.",
      ],
    };
  }

  if (/\b(cardio|stamina|endurance|run|running|jog|walk|steps|hiit|breath)\b/.test(lowered)) {
    return {
      reply: `To build cardiovascular stamina at ${ctx.experienceLevel.toLowerCase()} level, keep 70–80% of your cardio in conversational Zone 2 pace (brisk walking, cycling, or easy jogging for 25–35 min) and mix in 1 short higher-effort conditioning session per week.`,
      actionItems: [
        "Add 2x 25-minute brisk Zone 2 cardio sessions on non-strength days.",
        `Use controlled bodyweight conditioning (${exNames}) inside your ${ctx.workoutDurationMinutes}-min window.`,
      ],
    };
  }

  return {
    reply: `You asked: "${msg}". Wellora Coach is currently running in built-in deterministic mode, calibrated to your ${goalsText} profile (${ctx.workoutFrequencyPerWeek}x/week, ${ctx.experienceLevel.toLowerCase()}, ${ctx.todayCalories}/${ctx.dailyCalorieTarget} kcal logged today). Ask about any exercise technique, workout split, nutrition target, posture, or recovery check-in for tailored guidance.`,
    actionItems: [
      "Ask a specific training, form, fat-loss, nutrition, or recovery question.",
      "Use 'Generate & Save AI Plan' on the right to build an adaptive workout split.",
    ],
  };
}

function fallbackCoach(payload: {
  message: string;
  history?: ChatHistoryTurn[];
  context: FallbackFitnessContext;
  exercises?: FallbackExerciseItem[];
}) {
  const started = Date.now();
  const message = payload.message;
  const ctx = payload.context;
  const history = payload.history ?? [];
  const exercises = payload.exercises ?? [];

  const intent = detectCoachIntent(message);
  const redFlag = detectMedicalRedFlag(message);
  if (redFlag || intent === "MEDICAL_RED_FLAG") {
    return {
      intent: "MEDICAL_RED_FLAG",
      reply:
        redFlag ??
        "Please pause training and consult a qualified medical professional for severe pain or systemic symptoms.",
      actionItems: [
        "Stop any movement causing sharp pain, dizziness, or chest discomfort.",
        "Seek evaluation from a licensed clinician before resuming intense training.",
      ],
      suggestedExercises: [],
      safetyWarnings: ["Medical red-flag safety filter triggered."],
      providerUsed: "built-in-safety-guard",
      usedFallback: true,
      tokensUsed: 0,
      latencyMs: Date.now() - started,
    };
  }

  const { relevant, notes } = retrieveRelevantExercises(message, exercises, ctx, 3);
  const goalsText =
    ctx.fitnessGoals.map((g) => g.replace(/_/g, " ").toLowerCase()).join(", ") ||
    "general fitness";

  let reply: string;
  let actionItems: string[];

  if (intent === "EXERCISE_EXPLANATION" && relevant.length > 0) {
    const ex = relevant[0];
    const cuesStr =
      ex.cues.length > 0
        ? ex.cues.slice(0, 3).join("; ")
        : "Control both eccentric and concentric phases";
    const stepsStr = ex.instructions.slice(0, 2).join(" ");
    reply = `${ex.name} targets ${ex.primaryMuscle} (${ex.equipment.toLowerCase()}). Execution: ${stepsStr} Key coaching cues: ${cuesStr}.`;
    actionItems = [
      `Start with 2–3 controlled sets matched to your ${ctx.experienceLevel.toLowerCase()} level.`,
      "Stop 1–2 reps short of technical breakdown.",
    ];
  } else if (intent === "NUTRITION_GUIDANCE") {
    const proteinGap = Math.max(0, Math.round(ctx.dailyProteinTargetG - ctx.todayProteinG));
    const calGap = Math.max(0, ctx.dailyCalorieTarget - ctx.todayCalories);
    reply = `Today you have logged ${ctx.todayCalories} / ${ctx.dailyCalorieTarget} kcal and ${Math.round(ctx.todayProteinG * 10) / 10}g / ${ctx.dailyProteinTargetG}g protein (${ctx.todayWaterMl} / ${ctx.dailyWaterTargetMl} ml water). You have ~${calGap} kcal and ~${proteinGap}g protein remaining toward your daily target.`;
    actionItems = [
      "Anchor your next meal around verified protein staples (paneer, dal, curd, eggs, or chicken).",
      `Aim for another ${Math.max(0, ctx.dailyWaterTargetMl - ctx.todayWaterMl)} ml water across the day.`,
    ];
  } else if (intent === "PROGRESS_SUMMARY") {
    reply = `Over the last 7 days you completed ${ctx.recentSessionsCount7d} / ${ctx.workoutFrequencyPerWeek} planned sessions (${ctx.recentMinutes7d} active minutes) aligned with your ${goalsText} focus.`;
    actionItems = [
      "Keep consistency above perfection—log sets cleanly in Workout Studio.",
      "Pair training days with sleep and soreness check-ins in Recovery.",
    ];
  } else if (intent === "WORKOUT_ADJUSTMENT") {
    const sorenessNote =
      ctx.latestSorenessScore !== null
        ? ` With soreness at ${ctx.latestSorenessScore}/10,`
        : "";
    reply = `Based on your ${ctx.experienceLevel.toLowerCase()} profile (${ctx.workoutLocation.toLowerCase()})${sorenessNote} you can reduce working sets by 1 per movement or swap high-impact exercises for controlled options below.`;
    actionItems = [
      "Trim accessory volume by 25–30% if fatigue or soreness is elevated.",
      "Use the Workout Studio swap button to substitute any movement.",
    ];
  } else if (intent === "WORKOUT_GENERATION") {
    const names = relevant.map((e) => e.name).join(", ");
    reply = `For your ${ctx.workoutFrequencyPerWeek}x/week ${ctx.workoutDurationMinutes}-min ${ctx.workoutLocation.toLowerCase()} setup focused on ${goalsText}, prioritize compound movements first (${names}). Use the AI Workout Generator panel to save a tailored multi-day split to your plans.`;
    actionItems = [
      "Click 'Generate & Save AI Plan' to persist a tailored split to PostgreSQL.",
      "Warm up 5 minutes before your first working set.",
    ];
  } else {
    const general = buildGeneralCoachingReply(message, history, ctx, relevant, goalsText);
    reply = general.reply;
    actionItems = general.actionItems;
  }

  return {
    intent,
    reply,
    actionItems,
    suggestedExercises: relevant,
    safetyWarnings: notes,
    providerUsed: "built-in-deterministic",
    usedFallback: true,
    tokensUsed: 0,
    latencyMs: Date.now() - started,
  };
}

function fallbackWorkoutPlan(payload: {
  goalOverride?: string | null;
  daysPerWeek?: number | null;
  focusNotes?: string | null;
  context: FallbackFitnessContext;
  exercises: FallbackExerciseItem[];
}) {
  const started = Date.now();
  const ctx = payload.context;
  const daysCount = Math.max(1, Math.min(7, payload.daysPerWeek ?? ctx.workoutFrequencyPerWeek));
  const { safe, notes } = filterSafeExercises(payload.exercises, ctx);
  const pool = safe.length > 0 ? safe : payload.exercises;

  const pick = (muscles: string[], categories: string[], n = 4) => {
    const matches = pool.filter(
      (e) => muscles.includes(e.primaryMuscle) || categories.includes(e.category)
    );
    return (matches.length >= n ? matches : pool).slice(0, n);
  };

  const goalLabel = (
    payload.goalOverride ||
    ctx.fitnessGoals[0] ||
    "GENERAL_FITNESS"
  )
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const targetReps = ctx.fitnessGoals.includes("STRENGTH") ? "6-10" : "10-14";
  const targetSets = ctx.experienceLevel === "BEGINNER" ? 3 : 4;

  const dayBlueprints: Array<[string, string, FallbackExerciseItem[]]> = [
    ["Upper Body Push & Pull", "Chest, Back, Shoulders", pick(["Chest", "Back", "Shoulders"], ["STRENGTH", "HYPERTROPHY"], 4)],
    ["Lower Body Strength & Core", "Quads, Hamstrings, Glutes, Core", pick(["Quads", "Hamstrings", "Glutes", "Core"], ["STRENGTH"], 4)],
    ["Athletic Conditioning & Mobility", "Full Body, Cardiovascular, Mobility", pick(["Full Body", "Core", "Cardiovascular"], ["CARDIO", "MOBILITY"], 4)],
    ["Posterior Chain & Pull Focus", "Back, Hamstrings, Glutes", pick(["Back", "Hamstrings", "Glutes"], ["HYPERTROPHY", "STRENGTH"], 4)],
    ["Upper Hypertrophy & Stability", "Shoulders, Chest, Core", pick(["Shoulders", "Chest", "Core"], ["HYPERTROPHY", "CORE"], 4)],
    ["Active Recovery & Mobility", "Mobility, Core", pick(["Full Body", "Core"], ["MOBILITY"], 3)],
    ["Rest & Sleep Recovery", "Recovery", []],
  ];

  const days = Array.from({ length: daysCount }, (_, idx) => {
    const [title, focusArea, exList] = dayBlueprints[idx];
    const isRestDay = exList.length === 0;
    return {
      dayNumber: idx + 1,
      title,
      focusArea,
      estimatedMinutes: isRestDay ? 20 : ctx.workoutDurationMinutes,
      isRestDay,
      plannedExercises: exList.map((ex, orderIndex) => ({
        exerciseId: ex.id,
        exerciseName: ex.name,
        orderIndex,
        targetSets,
        targetReps: ex.category === "CARDIO" || ex.category === "CORE" ? "30-45s" : targetReps,
        restSeconds: ex.category === "CARDIO" ? 45 : 75,
        notes: ex.cues[0] ?? null,
      })),
    };
  });

  const safetyNotes = [...notes];
  if (daysCount >= 6) {
    safetyNotes.push(
      "High weekly frequency selected; ensure at least 1 active recovery or rest day per week."
    );
  }

  return {
    title: `${daysCount}-Day ${goalLabel} Protocol`,
    description: `Structured ${ctx.experienceLevel.toLowerCase()} split built for ${ctx.workoutLocation.toLowerCase()} (${ctx.workoutDurationMinutes} min/session).`,
    daysPerWeek: daysCount,
    days,
    rationale: `Calibrated to ${ctx.workoutFrequencyPerWeek}x/week availability and filtered against reported equipment/limitations.`,
    safetyNotes,
    providerUsed: "built-in-deterministic",
    usedFallback: true,
    tokensUsed: 0,
    latencyMs: Date.now() - started,
  };
}

const WORD_NUMBERS: Record<string, number> = {
  half: 0.5,
  quarter: 0.25,
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
};

const SYNONYM_MAP: Record<string, string[]> = {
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
};

function extractQuantity(segment: string): { qty: number; isGramUnit: boolean } {
  const gramMatch = segment.match(/(\d+(?:\.\d+)?)\s*(g|gm|grams|ml)\b/i);
  if (gramMatch) {
    return { qty: Number(gramMatch[1]), isGramUnit: true };
  }
  const numMatch = segment.match(/\b(\d+(?:\.\d+)?)\b/);
  if (numMatch) {
    return { qty: Number(numMatch[1]), isGramUnit: false };
  }
  for (const [word, val] of Object.entries(WORD_NUMBERS)) {
    if (new RegExp(`\\b${word}\\b`, "i").test(segment)) {
      return { qty: val, isGramUnit: false };
    }
  }
  return { qty: 1, isGramUnit: false };
}

function matchFoodFromCatalog(segment: string, foods: FallbackFoodItem[]): FallbackFoodItem | null {
  const lowered = segment.toLowerCase();
  const bySlug = new Map(foods.map((f) => [f.slug, f]));
  let best: { len: number; food: FallbackFoodItem } | null = null;

  for (const [slug, aliases] of Object.entries(SYNONYM_MAP)) {
    const food = bySlug.get(slug);
    if (!food) continue;
    for (const alias of aliases) {
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`\\b${escaped}\\b`, "i").test(lowered)) {
        if (!best || alias.length > best.len) {
          best = { len: alias.length, food };
        }
      }
    }
  }
  if (best) return best.food;

  for (const food of foods) {
    if (lowered.includes(food.name.toLowerCase())) {
      return food;
    }
  }
  return null;
}

function fallbackNutritionInterpret(payload: {
  description: string;
  foods: FallbackFoodItem[];
}) {
  const segments = payload.description
    .split(/,|\band\b|\+|with\b|\n/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const items = segments.map((seg) => {
    const { qty, isGramUnit } = extractQuantity(seg);
    const matched = matchFoodFromCatalog(seg, payload.foods);
    if (matched) {
      let multiplier = qty;
      let portionLabel = `${qty} x ${matched.servingLabel}`;
      let isEstimated = false;

      if (isGramUnit && matched.servingGrams > 0) {
        multiplier = Math.round((qty / matched.servingGrams) * 100) / 100;
        portionLabel = `${qty}g`;
        isEstimated = true;
      } else if (matched.slug === "steamed-idli" && !/serving|plate/i.test(seg)) {
        multiplier = Math.round((qty / 2) * 100) / 100;
        portionLabel = `${qty} idli(s)`;
      } else if (matched.slug === "boiled-whole-eggs" && !/serving/i.test(seg)) {
        multiplier = Math.round((qty / 2) * 100) / 100;
        portionLabel = `${qty} egg(s)`;
      }

      const clamped = Math.max(0.1, Math.min(20, multiplier));
      return {
        foodId: matched.id,
        name: matched.name,
        quantity: clamped,
        portionLabel,
        calories: Math.round(matched.calories * clamped * 10) / 10,
        proteinG: Math.round(matched.proteinG * clamped * 10) / 10,
        carbsG: Math.round(matched.carbsG * clamped * 10) / 10,
        fatG: Math.round(matched.fatG * clamped * 10) / 10,
        isEstimated,
        needsConfirmation: isEstimated,
        confidence: (isEstimated ? "MEDIUM" : "HIGH") as "HIGH" | "MEDIUM" | "LOW",
        source: matched.isIndian ? "IFCT Verified Catalog" : "USDA Verified Catalog",
      };
    }

    const clamped = Math.max(0.1, Math.min(20, qty));
    return {
      foodId: null,
      name: seg,
      quantity: clamped,
      portionLabel: `${clamped} estimated serving`,
      calories: Math.round(180 * clamped * 10) / 10,
      proteinG: Math.round(6 * clamped * 10) / 10,
      carbsG: Math.round(24 * clamped * 10) / 10,
      fatG: Math.round(6 * clamped * 10) / 10,
      isEstimated: true,
      needsConfirmation: true,
      confidence: "LOW" as const,
      source: "Estimated (Confirm Portion Before Saving)",
    };
  });

  const round1 = (n: number) => Math.round(n * 10) / 10;
  const totalCalories = round1(items.reduce((s, i) => s + i.calories, 0));
  const totalProteinG = round1(items.reduce((s, i) => s + i.proteinG, 0));
  const totalCarbsG = round1(items.reduce((s, i) => s + i.carbsG, 0));
  const totalFatG = round1(items.reduce((s, i) => s + i.fatG, 0));
  const uncertain = items.filter((i) => i.needsConfirmation).map((i) => i.name);

  return {
    items,
    totalCalories,
    totalProteinG,
    totalCarbsG,
    totalFatG,
    clarifyingQuestion:
      uncertain.length > 0
        ? `Please confirm estimated portions before saving: ${uncertain.join(", ")}.`
        : null,
    safetyWarnings:
      uncertain.length > 0
        ? ["Unmatched or gram-estimated items require confirmation before saving to nutrition logs."]
        : [],
    providerUsed: "built-in-deterministic",
    usedFallback: true,
  };
}

function fallbackRecommendations(payload: { context: FallbackFitnessContext }) {
  const ctx = payload.context;
  const recommendations: Array<{
    category: "TRAINING" | "NUTRITION" | "RECOVERY" | "CONSISTENCY";
    title: string;
    summary: string;
    priority: "HIGH" | "MEDIUM" | "LOW";
  }> = [];

  if (ctx.recentSessionsCount7d < ctx.workoutFrequencyPerWeek) {
    const remaining = ctx.workoutFrequencyPerWeek - ctx.recentSessionsCount7d;
    recommendations.push({
      category: "TRAINING",
      title: `${remaining} Planned Session(s) Remaining This Week`,
      summary: `You completed ${ctx.recentSessionsCount7d}/${ctx.workoutFrequencyPerWeek} target workouts (${ctx.recentMinutes7d} min). Schedule a ${ctx.workoutDurationMinutes}-minute session next.`,
      priority: "HIGH",
    });
  } else {
    recommendations.push({
      category: "CONSISTENCY",
      title: "Weekly Training Target Met",
      summary: `Completed ${ctx.recentSessionsCount7d}/${ctx.workoutFrequencyPerWeek} target workouts. Focus on sleep and progressive overload next week.`,
      priority: "MEDIUM",
    });
  }

  const proteinGap = Math.round(ctx.dailyProteinTargetG - ctx.todayProteinG);
  if (proteinGap > 30) {
    recommendations.push({
      category: "NUTRITION",
      title: `Close ${proteinGap}g Daily Protein Gap`,
      summary: `Logged ${Math.round(ctx.todayProteinG * 10) / 10}g of ${ctx.dailyProteinTargetG}g target. Add paneer, dal + curd, eggs, or whey to support recovery.`,
      priority: "HIGH",
    });
  }

  if (ctx.latestSorenessScore !== null && ctx.latestSorenessScore >= 7) {
    recommendations.push({
      category: "RECOVERY",
      title: "Elevated Soreness Detected — Scale Load",
      summary: `Latest soreness is ${ctx.latestSorenessScore}/10. Prioritize hydration (${ctx.dailyWaterTargetMl} ml target) and mobility flow today.`,
      priority: "HIGH",
    });
  } else if (ctx.latestSleepHours !== null && ctx.latestSleepHours < 6.5) {
    recommendations.push({
      category: "RECOVERY",
      title: "Sleep Below 6.5 Hours",
      summary: `Logged ${ctx.latestSleepHours}h sleep. Keep RPE around 7–8 today and aim for 7.5+ hours tonight.`,
      priority: "MEDIUM",
    });
  } else {
    recommendations.push({
      category: "RECOVERY",
      title: "Hydration & Readiness Check",
      summary: `Today's water intake is ${ctx.todayWaterMl} / ${ctx.dailyWaterTargetMl} ml. Log sleep and energy in Recovery for tailored readiness tracking.`,
      priority: "LOW",
    });
  }

  return {
    recommendations,
    progressSummary: `7-day snapshot: ${ctx.recentSessionsCount7d}/${ctx.workoutFrequencyPerWeek} workouts completed (${ctx.recentMinutes7d} min), today's intake ${ctx.todayCalories}/${ctx.dailyCalorieTarget} kcal and ${Math.round(ctx.todayProteinG * 10) / 10}/${ctx.dailyProteinTargetG}g protein.`,
    safetyWarnings: [],
    providerUsed: "built-in-deterministic",
    usedFallback: true,
  };
}

export function runBuiltinAiFallback(path: string, payload: unknown): unknown {
  logger.warn({ path }, "FastAPI AI service unreachable; using built-in API fallback");
  switch (path) {
    case "/api/ai/v1/coach":
      return fallbackCoach(
        payload as Parameters<typeof fallbackCoach>[0]
      );
    case "/api/ai/v1/workout-plan":
      return fallbackWorkoutPlan(
        payload as Parameters<typeof fallbackWorkoutPlan>[0]
      );
    case "/api/ai/v1/nutrition/interpret":
      return fallbackNutritionInterpret(
        payload as Parameters<typeof fallbackNutritionInterpret>[0]
      );
    case "/api/ai/v1/recommendations":
      return fallbackRecommendations(
        payload as Parameters<typeof fallbackRecommendations>[0]
      );
    default:
      return null;
  }
}
