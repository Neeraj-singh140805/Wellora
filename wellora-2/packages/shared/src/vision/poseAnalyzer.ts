import type { PoseExerciseType } from "../schemas/vision.js";

export interface PoseLandmarkPoint {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

export type MovementPhase = "READY" | "DESCENDING" | "BOTTOM" | "ASCENDING";

export interface PoseAnalysisState {
  exerciseType: PoseExerciseType;
  phase: MovementPhase;
  repsCount: number;
  goodFormReps: number;
  currentPrimaryAngle: number | null;
  currentSecondaryAngle: number | null;
  minCycleAngle: number | null;
  cycleFeedbackFlags: string[];
  liveFeedback: string;
  feedbackCounts: Record<string, number>;
  dominantSide: "LEFT" | "RIGHT";
  anglesSampled: number[];
}

// MediaPipe Pose Landmark indices
export const LANDMARK = {
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
} as const;

export function calculateAngle(
  a: PoseLandmarkPoint,
  b: PoseLandmarkPoint,
  c: PoseLandmarkPoint
): number {
  const radians =
    Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(a.y - b.y, a.x - b.x);
  let angle = Math.abs((radians * 180) / Math.PI);
  if (angle > 180) {
    angle = 360 - angle;
  }
  return Math.round(angle * 10) / 10;
}

function avgVisibility(
  landmarks: PoseLandmarkPoint[],
  indices: number[]
): number {
  const vals = indices.map((i) => landmarks[i]?.visibility ?? 1);
  return vals.reduce((s, v) => s + v, 0) / indices.length;
}

function pickSide(landmarks: PoseLandmarkPoint[]): "LEFT" | "RIGHT" {
  const leftScore = avgVisibility(landmarks, [
    LANDMARK.LEFT_SHOULDER,
    LANDMARK.LEFT_HIP,
    LANDMARK.LEFT_KNEE,
  ]);
  const rightScore = avgVisibility(landmarks, [
    LANDMARK.RIGHT_SHOULDER,
    LANDMARK.RIGHT_HIP,
    LANDMARK.RIGHT_KNEE,
  ]);
  return leftScore >= rightScore ? "LEFT" : "RIGHT";
}

export function createInitialPoseState(
  exerciseType: PoseExerciseType
): PoseAnalysisState {
  return {
    exerciseType,
    phase: "READY",
    repsCount: 0,
    goodFormReps: 0,
    currentPrimaryAngle: null,
    currentSecondaryAngle: null,
    minCycleAngle: null,
    cycleFeedbackFlags: [],
    liveFeedback: "Position your full body in frame and start your first rep.",
    feedbackCounts: {},
    dominantSide: "LEFT",
    anglesSampled: [],
  };
}

function recordFeedback(state: PoseAnalysisState, flag: string) {
  if (!state.cycleFeedbackFlags.includes(flag)) {
    state.cycleFeedbackFlags.push(flag);
  }
}

export function evaluatePoseFrame(
  prev: PoseAnalysisState,
  landmarks: PoseLandmarkPoint[]
): PoseAnalysisState {
  if (landmarks.length < 29) {
    return {
      ...prev,
      liveFeedback: "Full body landmarks not detected — step back slightly.",
    };
  }

  const side = pickSide(landmarks);
  const shoulder =
    landmarks[side === "LEFT" ? LANDMARK.LEFT_SHOULDER : LANDMARK.RIGHT_SHOULDER];
  const elbow =
    landmarks[side === "LEFT" ? LANDMARK.LEFT_ELBOW : LANDMARK.RIGHT_ELBOW];
  const wrist =
    landmarks[side === "LEFT" ? LANDMARK.LEFT_WRIST : LANDMARK.RIGHT_WRIST];
  const hip =
    landmarks[side === "LEFT" ? LANDMARK.LEFT_HIP : LANDMARK.RIGHT_HIP];
  const knee =
    landmarks[side === "LEFT" ? LANDMARK.LEFT_KNEE : LANDMARK.RIGHT_KNEE];
  const ankle =
    landmarks[side === "LEFT" ? LANDMARK.LEFT_ANKLE : LANDMARK.RIGHT_ANKLE];

  if (!shoulder || !elbow || !wrist || !hip || !knee || !ankle) {
    return prev;
  }

  const minVis = Math.min(
    shoulder.visibility ?? 1,
    hip.visibility ?? 1,
    knee.visibility ?? 1
  );
  if (minVis < 0.35) {
    return {
      ...prev,
      liveFeedback: "Low landmark visibility — improve lighting or camera angle.",
    };
  }

  const next: PoseAnalysisState = {
    ...prev,
    dominantSide: side,
    cycleFeedbackFlags: [...prev.cycleFeedbackFlags],
    feedbackCounts: { ...prev.feedbackCounts },
    anglesSampled: [...prev.anglesSampled],
  };

  if (prev.exerciseType === "SQUAT") {
    const kneeAngle = calculateAngle(hip, knee, ankle);
    const hipAngle = calculateAngle(shoulder, hip, knee);
    next.currentPrimaryAngle = kneeAngle;
    next.currentSecondaryAngle = hipAngle;
    next.anglesSampled.push(kneeAngle);

    if (kneeAngle < 155) {
      next.minCycleAngle =
        next.minCycleAngle === null
          ? kneeAngle
          : Math.min(next.minCycleAngle, kneeAngle);
    }

    if (hipAngle < 62) {
      recordFeedback(next, "Keep chest proud — avoid excessive forward lean");
    }

    if (prev.phase === "READY" && kneeAngle < 150) {
      next.phase = "DESCENDING";
      next.liveFeedback = "Lowering — control the descent.";
    } else if (prev.phase === "DESCENDING") {
      if (kneeAngle <= 105) {
        next.phase = "BOTTOM";
        next.liveFeedback = "Good depth reached — drive through mid-foot.";
      } else if (kneeAngle > 162) {
        // Returned early without reaching target depth
        next.repsCount += 1;
        recordFeedback(next, "Aim slightly deeper (thighs near parallel)");
        for (const f of next.cycleFeedbackFlags) {
          next.feedbackCounts[f] = (next.feedbackCounts[f] ?? 0) + 1;
        }
        next.phase = "READY";
        next.liveFeedback = next.cycleFeedbackFlags[0] ?? "Rep counted.";
        next.cycleFeedbackFlags = [];
        next.minCycleAngle = null;
      }
    } else if (prev.phase === "BOTTOM" && kneeAngle > 115) {
      next.phase = "ASCENDING";
      next.liveFeedback = "Driving up — extend hips tall.";
    } else if (prev.phase === "ASCENDING" && kneeAngle >= 162) {
      next.repsCount += 1;
      if (next.cycleFeedbackFlags.length === 0) {
        next.goodFormReps += 1;
        next.liveFeedback = "Clean squat rep!";
      } else {
        for (const f of next.cycleFeedbackFlags) {
          next.feedbackCounts[f] = (next.feedbackCounts[f] ?? 0) + 1;
        }
        next.liveFeedback = next.cycleFeedbackFlags[0];
      }
      next.phase = "READY";
      next.cycleFeedbackFlags = [];
      next.minCycleAngle = null;
    }

    return next;
  }

  if (prev.exerciseType === "PUSHUP") {
    const elbowAngle = calculateAngle(shoulder, elbow, wrist);
    const bodyAlignAngle = calculateAngle(shoulder, hip, ankle);
    next.currentPrimaryAngle = elbowAngle;
    next.currentSecondaryAngle = bodyAlignAngle;
    next.anglesSampled.push(elbowAngle);

    if (elbowAngle < 155) {
      next.minCycleAngle =
        next.minCycleAngle === null
          ? elbowAngle
          : Math.min(next.minCycleAngle, elbowAngle);
    }

    if (bodyAlignAngle < 150) {
      recordFeedback(next, "Brace core and glutes — avoid hip sag");
    }

    if (prev.phase === "READY" && elbowAngle < 150) {
      next.phase = "DESCENDING";
      next.liveFeedback = "Lowering chest with control.";
    } else if (prev.phase === "DESCENDING") {
      if (elbowAngle <= 100) {
        next.phase = "BOTTOM";
        next.liveFeedback = "Great depth — press evenly to lockout.";
      } else if (elbowAngle > 160) {
        next.repsCount += 1;
        recordFeedback(next, "Lower closer to 90° elbow bend");
        for (const f of next.cycleFeedbackFlags) {
          next.feedbackCounts[f] = (next.feedbackCounts[f] ?? 0) + 1;
        }
        next.phase = "READY";
        next.liveFeedback = next.cycleFeedbackFlags[0] ?? "Rep counted.";
        next.cycleFeedbackFlags = [];
        next.minCycleAngle = null;
      }
    } else if (prev.phase === "BOTTOM" && elbowAngle > 112) {
      next.phase = "ASCENDING";
      next.liveFeedback = "Pressing up.";
    } else if (prev.phase === "ASCENDING" && elbowAngle >= 160) {
      next.repsCount += 1;
      if (next.cycleFeedbackFlags.length === 0) {
        next.goodFormReps += 1;
        next.liveFeedback = "Strong push-up rep!";
      } else {
        for (const f of next.cycleFeedbackFlags) {
          next.feedbackCounts[f] = (next.feedbackCounts[f] ?? 0) + 1;
        }
        next.liveFeedback = next.cycleFeedbackFlags[0];
      }
      next.phase = "READY";
      next.cycleFeedbackFlags = [];
      next.minCycleAngle = null;
    }

    return next;
  }

  // LUNGE
  const leftKnee = calculateAngle(
    landmarks[LANDMARK.LEFT_HIP],
    landmarks[LANDMARK.LEFT_KNEE],
    landmarks[LANDMARK.LEFT_ANKLE]
  );
  const rightKnee = calculateAngle(
    landmarks[LANDMARK.RIGHT_HIP],
    landmarks[LANDMARK.RIGHT_KNEE],
    landmarks[LANDMARK.RIGHT_ANKLE]
  );
  const activeKnee = Math.min(leftKnee, rightKnee);
  const torsoAngle = calculateAngle(shoulder, hip, knee);
  next.currentPrimaryAngle = activeKnee;
  next.currentSecondaryAngle = torsoAngle;
  next.anglesSampled.push(activeKnee);

  if (activeKnee < 155) {
    next.minCycleAngle =
      next.minCycleAngle === null
        ? activeKnee
        : Math.min(next.minCycleAngle, activeKnee);
  }

  if (torsoAngle < 65) {
    recordFeedback(next, "Keep torso upright during lunge descent");
  }

  if (prev.phase === "READY" && activeKnee < 148) {
    next.phase = "DESCENDING";
    next.liveFeedback = "Stepping down — keep front knee aligned.";
  } else if (prev.phase === "DESCENDING") {
    if (activeKnee <= 105) {
      next.phase = "BOTTOM";
      next.liveFeedback = "Solid lunge depth — drive back up.";
    } else if (activeKnee > 160) {
      next.repsCount += 1;
      recordFeedback(next, "Drop slightly deeper toward 90° knee bend");
      for (const f of next.cycleFeedbackFlags) {
        next.feedbackCounts[f] = (next.feedbackCounts[f] ?? 0) + 1;
      }
      next.phase = "READY";
      next.liveFeedback = next.cycleFeedbackFlags[0] ?? "Rep counted.";
      next.cycleFeedbackFlags = [];
      next.minCycleAngle = null;
    }
  } else if (prev.phase === "BOTTOM" && activeKnee > 115) {
    next.phase = "ASCENDING";
    next.liveFeedback = "Pushing back to standing.";
  } else if (prev.phase === "ASCENDING" && activeKnee >= 160) {
    next.repsCount += 1;
    if (next.cycleFeedbackFlags.length === 0) {
      next.goodFormReps += 1;
      next.liveFeedback = "Balanced lunge rep!";
    } else {
      for (const f of next.cycleFeedbackFlags) {
        next.feedbackCounts[f] = (next.feedbackCounts[f] ?? 0) + 1;
      }
      next.liveFeedback = next.cycleFeedbackFlags[0];
    }
    next.phase = "READY";
    next.cycleFeedbackFlags = [];
    next.minCycleAngle = null;
  }

  return next;
}

export function buildFeedbackSummary(state: PoseAnalysisState): string[] {
  const lines: string[] = [];
  if (state.repsCount === 0) {
    lines.push("No completed repetitions recorded in this session.");
    return lines;
  }
  lines.push(
    `Completed ${state.repsCount} rep(s) with ${state.goodFormReps} meeting target range-of-motion and alignment checks.`
  );
  const sorted = Object.entries(state.feedbackCounts).sort((a, b) => b[1] - a[1]);
  for (const [msg, count] of sorted.slice(0, 3)) {
    lines.push(`${msg} (noted ${count}x)`);
  }
  return lines;
}
