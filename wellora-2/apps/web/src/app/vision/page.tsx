"use client";

import {
  POSE_EXERCISE_LABELS,
  POSE_EXERCISE_TYPES,
  buildFeedbackSummary,
  createInitialPoseState,
  evaluatePoseFrame,
  type PoseAnalysisState,
  type PoseExerciseType,
  type PoseLandmarkPoint,
  type PoseSessionDTO,
} from "@wellora/shared";
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Info,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { Badge, Card } from "@/components/ui/Card";
import { welloraApi } from "@/lib/api";

const POSE_CONNECTIONS: Array<[number, number]> = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [24, 26],
  [26, 28],
];

export default function VisionPage() {
  const [exerciseType, setExerciseType] = useState<PoseExerciseType>("SQUAT");
  const [poseState, setPoseState] = useState<PoseAnalysisState>(() =>
    createInitialPoseState("SQUAT")
  );
  const poseStateRef = useRef<PoseAnalysisState>(poseState);

  const [cameraActive, setCameraActive] = useState(false);
  const [loadingModel, setLoadingModel] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState("");
  const [history, setHistory] = useState<PoseSessionDTO[]>([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const landmarkerRef = useRef<{
    detectForVideo: (
      video: HTMLVideoElement,
      timestampMs: number
    ) => { landmarks?: PoseLandmarkPoint[][] };
    close?: () => void;
  } | null>(null);
  const startTimeRef = useRef<number>(0);

  const loadHistory = useCallback(async () => {
    try {
      const res = await welloraApi.vision.listSessions();
      setHistory(res.sessions);
    } catch {
      // ignore initial load error
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
      landmarkerRef.current?.close?.();
    };
  }, [stopCamera]);

  useEffect(() => {
    if (!cameraActive) return;
    startTimeRef.current = Date.now();
    const id = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startTimeRef.current) / 1000));
    }, 1000);
    return () => clearInterval(id);
  }, [cameraActive]);

  function handleSelectExercise(nextType: PoseExerciseType) {
    setExerciseType(nextType);
    const fresh = createInitialPoseState(nextType);
    poseStateRef.current = fresh;
    setPoseState(fresh);
    setSavedNotice("");
  }

  function handleResetCounter() {
    const fresh = createInitialPoseState(exerciseType);
    poseStateRef.current = fresh;
    setPoseState(fresh);
    setElapsedSec(0);
    startTimeRef.current = Date.now();
    setSavedNotice("");
  }

  function drawOverlay(landmarks: PoseLandmarkPoint[]) {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;

    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#A5FF43";

    for (const [startIdx, endIdx] of POSE_CONNECTIONS) {
      const a = landmarks[startIdx];
      const b = landmarks[endIdx];
      if (!a || !b) continue;
      if ((a.visibility ?? 1) < 0.35 || (b.visibility ?? 1) < 0.35) continue;
      ctx.beginPath();
      ctx.moveTo(a.x * canvas.width, a.y * canvas.height);
      ctx.lineTo(b.x * canvas.width, b.y * canvas.height);
      ctx.stroke();
    }

    ctx.fillStyle = "#F5F7F2";
    for (let i = 11; i <= 28; i++) {
      const pt = landmarks[i];
      if (!pt || (pt.visibility ?? 1) < 0.35) continue;
      ctx.beginPath();
      ctx.arc(pt.x * canvas.width, pt.y * canvas.height, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  async function startCameraAndPose() {
    setError("");
    setSavedNotice("");

    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera access is not supported in this browser context.");
      return;
    }

    setLoadingModel(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 960 }, height: { ideal: 540 } },
        audio: false,
      });
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      if (!landmarkerRef.current) {
        const vision = await import("@mediapipe/tasks-vision");
        const fileset = await vision.FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
        );
        landmarkerRef.current = await vision.PoseLandmarker.createFromOptions(
          fileset,
          {
            baseOptions: {
              modelAssetPath:
                "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
              delegate: "GPU",
            },
            runningMode: "VIDEO",
            numPoses: 1,
          }
        );
      }

      setCameraActive(true);
      let lastVideoTime = -1;

      const renderLoop = () => {
        const video = videoRef.current;
        const detector = landmarkerRef.current;
        if (!video || !detector || !streamRef.current) return;

        if (video.readyState >= 2 && video.currentTime !== lastVideoTime) {
          lastVideoTime = video.currentTime;
          const result = detector.detectForVideo(video, performance.now());
          const firstPose = result.landmarks?.[0];
          if (firstPose) {
            drawOverlay(firstPose);
            const nextState = evaluatePoseFrame(poseStateRef.current, firstPose);
            poseStateRef.current = nextState;
            setPoseState(nextState);
          }
        }
        rafRef.current = requestAnimationFrame(renderLoop);
      };

      rafRef.current = requestAnimationFrame(renderLoop);
    } catch (err) {
      stopCamera();
      setError(
        err instanceof Error
          ? `Camera or MediaPipe initialization failed: ${err.message}`
          : "Unable to start camera or load MediaPipe Pose Landmarker."
      );
    } finally {
      setLoadingModel(false);
    }
  }

  async function handleSaveSession() {
    setError("");
    setSavedNotice("");
    setSaving(true);
    stopCamera();
    try {
      const current = poseStateRef.current;
      const angles = current.anglesSampled;
      const minAngle = angles.length ? Math.min(...angles) : null;
      const avgAngle = angles.length
        ? Math.round((angles.reduce((s, a) => s + a, 0) / angles.length) * 10) / 10
        : null;

      await welloraApi.vision.createSession({
        exerciseType: current.exerciseType,
        repsCount: current.repsCount,
        goodFormReps: current.goodFormReps,
        durationSeconds: Math.max(1, elapsedSec),
        feedbackSummary: buildFeedbackSummary(current),
        landmarkSummary: {
          minPrimaryAngleDeg: minAngle,
          avgPrimaryAngleDeg: avgAngle,
          dominantSide: current.dominantSide,
          videoStored: false,
        },
      });
      setSavedNotice("Session summary saved to PostgreSQL (no video stored).");
      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save session summary");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell requireOnboarding>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#273027] pb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#A5FF43] mb-1.5">
              MediaPipe Pose Landmarker
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-[#F5F7F2]">
              Computer Vision Form Analysis
            </h1>
          </div>

          <div className="flex flex-wrap gap-2">
            {POSE_EXERCISE_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                disabled={cameraActive}
                onClick={() => handleSelectExercise(type)}
                className={`px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                  exerciseType === type
                    ? "bg-[#A5FF43] border-[#A5FF43] text-[#080B08]"
                    : "bg-[#151B15] border-[#273027] text-[#9CA69A] hover:text-[#F5F7F2]"
                }`}
              >
                {POSE_EXERCISE_LABELS[type]}
              </button>
            ))}
          </div>
        </div>

        {/* Privacy & Non-Medical Notice */}
        <Card className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#101510]">
          <div className="flex items-start gap-2.5 text-xs text-[#9CA69A]">
            <ShieldCheck className="w-4 h-4 text-[#A5FF43] flex-shrink-0 mt-0.5" />
            <span>
              <strong className="text-[#F5F7F2]">Local-first privacy:</strong>{" "}
              Camera frames stay in your browser memory—no video is uploaded or stored.
            </span>
          </div>
          <div className="flex items-start gap-2 text-xs text-[#9CA69A]">
            <Info className="w-4 h-4 text-[#A5FF43] flex-shrink-0 mt-0.5" />
            <span>Rule-based movement feedback only; not a medical posture assessment.</span>
          </div>
        </Card>

        {error ? (
          <div className="p-3.5 rounded-xl bg-[#FF5C5C]/10 border border-[#FF5C5C]/30 text-sm text-[#FF5C5C]">
            {error}
          </div>
        ) : null}

        {savedNotice ? (
          <div className="p-3.5 rounded-xl bg-[#A5FF43]/10 border border-[#A5FF43]/30 text-sm text-[#A5FF43] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            {savedNotice}
          </div>
        ) : null}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Camera Canvas Stage */}
          <Card className="lg:col-span-8 p-5 space-y-4">
            <div className="relative aspect-video rounded-xl bg-[#080B08] border border-[#273027] overflow-hidden flex items-center justify-center">
              <video
                ref={videoRef}
                playsInline
                muted
                className={`w-full h-full object-cover -scale-x-100 ${
                  cameraActive ? "block" : "hidden"
                }`}
              />
              <canvas
                ref={canvasRef}
                className={`absolute inset-0 w-full h-full object-cover pointer-events-none -scale-x-100 ${
                  cameraActive ? "block" : "hidden"
                }`}
              />

              {!cameraActive ? (
                <div className="text-center p-6 space-y-3">
                  <Camera className="w-10 h-10 text-[#A5FF43] mx-auto" />
                  <p className="text-sm font-semibold text-[#F5F7F2]">
                    Ready for {POSE_EXERCISE_LABELS[exerciseType]} Analysis
                  </p>
                  <p className="text-xs text-[#9CA69A] max-w-md mx-auto">
                    Position your camera sideways or at a 45° angle so shoulders, hips, knees, and ankles/elbows are clearly visible.
                  </p>
                </div>
              ) : (
                <div className="absolute top-3 left-3 flex items-center gap-2">
                  <Badge tone="accent">{poseState.phase}</Badge>
                  <Badge tone="default">{poseState.dominantSide} SIDE</Badge>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {!cameraActive ? (
                  <Button loading={loadingModel} onClick={() => void startCameraAndPose()}>
                    <Camera className="w-4 h-4" />
                    Start Camera & Pose Tracker
                  </Button>
                ) : (
                  <Button variant="danger" onClick={stopCamera}>
                    <CameraOff className="w-4 h-4" />
                    Stop Camera
                  </Button>
                )}

                <Button variant="secondary" onClick={handleResetCounter}>
                  <RotateCcw className="w-4 h-4" />
                  Reset
                </Button>
              </div>

              <Button
                variant="secondary"
                loading={saving}
                disabled={poseState.repsCount === 0 && elapsedSec === 0}
                onClick={() => void handleSaveSession()}
              >
                <Save className="w-4 h-4" />
                Finish & Save Summary
              </Button>
            </div>
          </Card>

          {/* Live Metrics & Feedback */}
          <div className="lg:col-span-4 space-y-6">
            <Card className="p-6 space-y-4">
              <h2 className="text-lg font-semibold text-[#F5F7F2]">
                Live Telemetry
              </h2>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-[#101510] border border-[#273027] p-3.5">
                  <span className="text-[11px] uppercase text-[#9CA69A] block">
                    Total Reps
                  </span>
                  <span className="text-3xl font-bold tabular-metrics text-[#A5FF43]">
                    {poseState.repsCount}
                  </span>
                </div>
                <div className="rounded-xl bg-[#101510] border border-[#273027] p-3.5">
                  <span className="text-[11px] uppercase text-[#9CA69A] block">
                    Target Form Reps
                  </span>
                  <span className="text-3xl font-bold tabular-metrics text-[#F5F7F2]">
                    {poseState.goodFormReps}
                  </span>
                </div>
                <div className="rounded-xl bg-[#101510] border border-[#273027] p-3.5">
                  <span className="text-[11px] uppercase text-[#9CA69A] block">
                    Primary Joint
                  </span>
                  <span className="text-xl font-bold tabular-metrics text-[#F5F7F2]">
                    {poseState.currentPrimaryAngle !== null
                      ? `${poseState.currentPrimaryAngle}°`
                      : "—"}
                  </span>
                </div>
                <div className="rounded-xl bg-[#101510] border border-[#273027] p-3.5">
                  <span className="text-[11px] uppercase text-[#9CA69A] block">
                    Duration
                  </span>
                  <span className="text-xl font-bold tabular-metrics text-[#F5F7F2]">
                    {Math.floor(elapsedSec / 60)}:
                    {String(elapsedSec % 60).padStart(2, "0")}
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-[#101510] border border-[#A5FF43]/30 p-4">
                <p className="text-[11px] uppercase tracking-wider text-[#A5FF43] font-semibold mb-1">
                  Movement Cue
                </p>
                <p className="text-sm text-[#F5F7F2]">{poseState.liveFeedback}</p>
              </div>
            </Card>

            {/* Saved Pose Sessions */}
            <Card className="p-6 space-y-3">
              <h2 className="text-lg font-semibold text-[#F5F7F2]">
                Saved Form Sessions
              </h2>
              {history.length === 0 ? (
                <p className="text-xs text-[#9CA69A]">
                  No form analysis sessions saved yet.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                  {history.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl bg-[#101510] border border-[#273027] p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <Badge tone="accent">
                          {POSE_EXERCISE_LABELS[item.exerciseType]}
                        </Badge>
                        <button
                          type="button"
                          onClick={() =>
                            void welloraApi.vision.deleteSession(item.id).then(loadHistory)
                          }
                          className="text-[#9CA69A] hover:text-[#FF5C5C]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-xs font-semibold text-[#F5F7F2] tabular-metrics">
                        {item.repsCount} reps ({item.goodFormReps} target form) •{" "}
                        {item.durationSeconds}s
                      </p>
                      {item.feedbackSummary[0] ? (
                        <p className="text-[11px] text-[#9CA69A]">
                          {item.feedbackSummary[0]}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
