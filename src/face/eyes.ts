import { CONFIG } from '../config';
import type { EyeState } from '../assets/manifest';
import { ema } from '../util/math';

interface Point {
  x: number;
  y: number;
}

export interface FaceInput {
  /** FaceLandmarker landmarks (478). May be shorter or empty when missing. */
  landmarks: ArrayLike<Point>;
  blendshapes: ReadonlyMap<string, number>;
}

// FaceLandmarker eye contour indices: p1 (outer corner), p2, p3 (upper lid), p4 (inner corner), p5, p6 (lower lid).
export const LEFT_EYE = [33, 160, 158, 133, 153, 144] as const;
export const RIGHT_EYE = [362, 385, 387, 263, 373, 380] as const;

function eyeAspectRatio(lm: ArrayLike<Point>, idx: readonly number[], aspect: number): number {
  const d = (a: number, b: number): number =>
    Math.hypot((lm[idx[a]].x - lm[idx[b]].x) * aspect, lm[idx[a]].y - lm[idx[b]].y);
  const width = d(0, 3);
  if (width < 1e-6) return 0;
  return (d(1, 5) + d(2, 4)) / (2 * width);
}

/** Mean EAR of both eyes, or null when the landmarks are missing. */
export function earFromLandmarks(lm: ArrayLike<Point>, aspect = 1): number | null {
  if (lm.length <= 387) return null;
  return (eyeAspectRatio(lm, LEFT_EYE, aspect) + eyeAspectRatio(lm, RIGHT_EYE, aspect)) / 2;
}

export function eyeStateFromEar(ear: number): EyeState {
  if (ear > CONFIG.EAR_OPEN) return 'open';
  if (ear < CONFIG.EAR_CLOSED) return 'closed';
  return 'half';
}

export function eyeStateFromBlink(blink: number): EyeState {
  if (blink > CONFIG.BLINK_CLOSED) return 'closed';
  if (blink > CONFIG.BLINK_HALF) return 'half';
  return 'open';
}

/** Smoothed eyes from landmarks, with blendshape and auto-blink fallbacks. */
export class EyeTracker {
  /** Smoothed EAR, or NaN before the first face frame (for the debug overlay). */
  ear = NaN;
  private nextBlinkAt = -1;
  private blinkUntil = -1;

  constructor(private readonly rand: () => number = Math.random) {}

  update(face: FaceInput | null, nowMs: number, aspect = 1): EyeState {
    if (face) {
      const ear = earFromLandmarks(face.landmarks, aspect);
      if (ear !== null) {
        this.ear = Number.isNaN(this.ear) ? ear : ema(this.ear, ear, CONFIG.EAR_EMA_ALPHA);
        return eyeStateFromEar(this.ear);
      }
      const l = face.blendshapes.get('eyeBlinkLeft');
      const r = face.blendshapes.get('eyeBlinkRight');
      if (l !== undefined && r !== undefined) {
        this.ear = NaN;
        return eyeStateFromBlink((l + r) / 2);
      }
    }
    this.ear = NaN;
    return this.autoBlink(nowMs);
  }

  /** Closed for AUTO_BLINK_MS every 3 to 6 s. */
  private autoBlink(nowMs: number): EyeState {
    if (this.nextBlinkAt < 0) this.scheduleBlink(nowMs);
    if (nowMs >= this.nextBlinkAt) {
      this.blinkUntil = this.nextBlinkAt + CONFIG.AUTO_BLINK_MS;
      this.scheduleBlink(this.nextBlinkAt);
    }
    return nowMs < this.blinkUntil ? 'closed' : 'open';
  }

  private scheduleBlink(fromMs: number): void {
    const span = CONFIG.AUTO_BLINK_MAX_S - CONFIG.AUTO_BLINK_MIN_S;
    this.nextBlinkAt = fromMs + (CONFIG.AUTO_BLINK_MIN_S + this.rand() * span) * 1000;
  }
}
