import { mirrorX } from '../camera/facing';

export interface Landmark {
  x: number;
  y: number;
  z: number;
  visibility: number;
}

export interface HandResult {
  landmarks: Landmark[]; // 21, x mirrored
}

export interface FaceResult {
  landmarks: Landmark[]; // 478, x mirrored
  blendshapes: Map<string, number>;
  /** Facial transformation matrix (4x4, column major) of the last face result. Valid only while `hasMatrix` is true. */
  matrix: Float32Array;
  hasMatrix: boolean;
}

/** Reused every frame: do not keep references across frames. */
export interface TrackingResult {
  /** True when the pose landmarker found a person this frame. */
  hasPose: boolean;
  pose: Landmark[]; // 33, x mirrored (selfie view)
  hands: HandResult[]; // length = handCount
  handCount: number;
  hasFace: boolean;
  face: FaceResult;
}

export const POSE_LANDMARK_COUNT = 33;
export const HAND_LANDMARK_COUNT = 21;
export const FACE_LANDMARK_COUNT = 478;
export const MAX_HANDS = 2;

function makeLandmarks(n: number): Landmark[] {
  return Array.from({ length: n }, () => ({ x: 0, y: 0, z: 0, visibility: 1 }));
}

export function createTrackingResult(): TrackingResult {
  return {
    hasPose: false,
    pose: makeLandmarks(POSE_LANDMARK_COUNT),
    hands: Array.from({ length: MAX_HANDS }, () => ({ landmarks: makeLandmarks(HAND_LANDMARK_COUNT) })),
    handCount: 0,
    hasFace: false,
    face: { landmarks: makeLandmarks(FACE_LANDMARK_COUNT), blendshapes: new Map(), matrix: new Float32Array(16), hasMatrix: false },
  };
}

export interface RawLandmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

/** Copies raw landmarks into a preallocated array, mirroring x (x = 1 - x) unless `mirror` is false (back camera). */
export function copyMirrored(src: readonly RawLandmark[], dst: Landmark[], mirror = true): void {
  const n = Math.min(src.length, dst.length);
  for (let i = 0; i < n; i++) {
    const s = src[i];
    const d = dst[i];
    d.x = mirrorX(s.x, mirror);
    d.y = s.y;
    d.z = s.z;
    d.visibility = s.visibility ?? 1;
  }
}
