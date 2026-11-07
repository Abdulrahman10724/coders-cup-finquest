export const CINEMATIC_MOTION = {
  sceneEnterMs: 720,
  sceneExitMs: 420,
  trainDepartMs: 1_800,
  trainTravelMs: 9_000,
  trainBrakeMs: 1_600,
  cameraRevealMs: 2_400,
  navigationLockMs: 420,
  easeOut: "cubic-bezier(0.23, 1, 0.32, 1)",
  easeInOut: "cubic-bezier(0.77, 0, 0.175, 1)",
} as const;
