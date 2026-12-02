import { describe, expect, it } from "vitest";
import {
  LANDMARK,
  buildFeedbackSummary,
  calculateAngle,
  createInitialPoseState,
  evaluatePoseFrame,
  type PoseLandmarkPoint,
} from "./vision/poseAnalyzer.js";

function makeBlankLandmarks(): PoseLandmarkPoint[] {
  return Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 1 }));
}

function makeSquatFrame(kneeAngleMode: "STAND" | "DESCEND" | "DEEP" | "SHALLOW"): PoseLandmarkPoint[] {
  const lm = makeBlankLandmarks();
  // Set left side clearly more visible
  lm[LANDMARK.LEFT_SHOULDER] = { x: 0.5, y: 0.2, visibility: 1 };
  lm[LANDMARK.LEFT_HIP] = { x: 0.5, y: 0.45, visibility: 1 };
  lm[LANDMARK.LEFT_KNEE] = { x: 0.5, y: 0.7, visibility: 1 };
  lm[LANDMARK.LEFT_ANKLE] = { x: 0.5, y: 0.95, visibility: 1 };
  lm[LANDMARK.RIGHT_SHOULDER] = { x: 0.5, y: 0.2, visibility: 0.2 };

  if (kneeAngleMode === "DESCEND") {
    lm[LANDMARK.LEFT_HIP] = { x: 0.42, y: 0.55, visibility: 1 };
    lm[LANDMARK.LEFT_KNEE] = { x: 0.55, y: 0.72, visibility: 1 };
  } else if (kneeAngleMode === "DEEP") {
    lm[LANDMARK.LEFT_SHOULDER] = { x: 0.48, y: 0.35, visibility: 1 };
    lm[LANDMARK.LEFT_HIP] = { x: 0.35, y: 0.72, visibility: 1 };
    lm[LANDMARK.LEFT_KNEE] = { x: 0.58, y: 0.72, visibility: 1 };
    lm[LANDMARK.LEFT_ANKLE] = { x: 0.52, y: 0.95, visibility: 1 };
  } else if (kneeAngleMode === "SHALLOW") {
    lm[LANDMARK.LEFT_HIP] = { x: 0.46, y: 0.5, visibility: 1 };
    lm[LANDMARK.LEFT_KNEE] = { x: 0.54, y: 0.72, visibility: 1 };
  }
  return lm;
}

describe("poseAnalyzer joint angles and rep counting", () => {
  it("calculates exact 90 and 180 degree joint angles", () => {
    const a = { x: 0, y: 1 };
    const b = { x: 0, y: 0 };
    const c = { x: 1, y: 0 };
    expect(calculateAngle(a, b, c)).toBe(90);
    expect(calculateAngle({ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 })).toBe(180);
  });

  it("counts a full-depth squat rep and awards goodFormReps", () => {
    let state = createInitialPoseState("SQUAT");
    state = evaluatePoseFrame(state, makeSquatFrame("STAND"));
    expect(state.phase).toBe("READY");

    state = evaluatePoseFrame(state, makeSquatFrame("DESCEND"));
    expect(state.phase).toBe("DESCENDING");

    state = evaluatePoseFrame(state, makeSquatFrame("DEEP"));
    expect(state.phase).toBe("BOTTOM");

    state = evaluatePoseFrame(state, makeSquatFrame("DESCEND"));
    expect(state.phase).toBe("ASCENDING");

    state = evaluatePoseFrame(state, makeSquatFrame("STAND"));
    expect(state.phase).toBe("READY");
    expect(state.repsCount).toBe(1);
    expect(state.goodFormReps).toBe(1);

    const summary = buildFeedbackSummary(state);
    expect(summary[0]).toContain("Completed 1 rep(s)");
  });

  it("counts a shallow squat rep with depth coaching feedback", () => {
    let state = createInitialPoseState("SQUAT");
    state = evaluatePoseFrame(state, makeSquatFrame("DESCEND"));
    state = evaluatePoseFrame(state, makeSquatFrame("STAND"));
    expect(state.repsCount).toBe(1);
    expect(state.goodFormReps).toBe(0);
    expect(Object.keys(state.feedbackCounts).length).toBeGreaterThan(0);
  });
});
