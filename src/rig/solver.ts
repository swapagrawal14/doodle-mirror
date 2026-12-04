import { CONFIG } from '../config';
import { clamp, ema, lerpAngle } from '../util/math';
import { OneEuroAngleFilter, OneEuroFilter } from '../util/oneEuro';

export interface PoseLandmark {
  x: number;
  y: number;
  visibility: number;
}

/** MediaPipe pose indices. */
export const LM = { LEFT_SHOULDER: 11, RIGHT_SHOULDER: 12, LEFT_ELBOW: 13, RIGHT_ELBOW: 14, LEFT_WRIST: 15, RIGHT_WRIST: 16 } as const;

/**
 * Tracker landmarks are already x-mirrored (selfie view), so the user's right shoulder/elbow/wrist
 * (12/14/16) sit on the right of the image and drive the character's arm on the right of the screen ('R').
 * The user's left side (11/13/15) drives the screen-left arm ('L'). No further mirroring is needed here.
 */
export const ARM_LANDMARKS = {
  L: { shoulder: LM.LEFT_SHOULDER, elbow: LM.LEFT_ELBOW, wrist: LM.LEFT_WRIST },
  R: { shoulder: LM.RIGHT_SHOULDER, elbow: LM.RIGHT_ELBOW, wrist: LM.RIGHT_WRIST },
} as const;

export type ArmSide = keyof typeof ARM_LANDMARKS;

/**
 * Angle in radians of the vector a->b measured from straight down (rest = 0), positive toward screen
 * right. Down = 0, right = +PI/2, up = PI, left = -PI/2. `aspect` (width / height of the video)
 * converts normalized x to the same units as y.
 */
export function boneAngle(ax: number, ay: number, bx: number, by: number, aspect = 1): number {
  return Math.atan2((bx - ax) * aspect, by - ay);
}

/** Wraps an angle to (-PI, PI]. */
export function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** A weight 0..1 that moves linearly toward its target, taking `ms` for the full range. */
export function easeWeight(w: number, target: number, dtMs: number, ms: number): number {
  const step = ms > 0 ? dtMs / ms : 1;
  return w < target ? Math.min(target, w + step) : Math.max(target, w - step);
}

/** Roll of the shoulder line in radians (clockwise on screen positive), from screen-left to screen-right shoulder. */
export function shoulderTilt(left: PoseLandmark, right: PoseLandmark, aspect = 1): number {
  return Math.atan2(right.y - left.y, (right.x - left.x) * aspect);
}

export interface ArmAngles {
  /** Shoulder to elbow, radians from straight down. */
  upper: number;
  /** Elbow to wrist, radians from straight down. */
  fore: number;
}

export interface RigPose {
  L: ArmAngles;
  R: ArmAngles;
  /** Whole-body lean in radians about the feet, clockwise on screen positive. */
  lean: number;
  /** Vertical offset in stage px, negative is up. */
  bob: number;
  /** True while both shoulders are tracked. */
  shouldersVisible: boolean;
}

/**
 * One smoothed bone angle. While its landmarks are lost it holds the last tracked angle for
 * CONFIG.RIG_HOLD_MS, then eases to rest (0) over CONFIG.REST_EASE_MS along the shortest arc.
 * Angle and weight are separate states; the raw angle is never scaled.
 */
export class Bone {
  readonly filter = new OneEuroAngleFilter(CONFIG.ONE_EURO_MIN_CUTOFF, CONFIG.ONE_EURO_BETA, CONFIG.ONE_EURO_D_CUTOFF);
  /** 0 = at rest, 1 = following (or holding) the tracked angle. */
  weight = 0;
  /** Last tracked angle, wrapped to (-PI, PI]. */
  filtered = 0;
  /** How long the bone has been lost, ms. */
  lostMs = 0;

  update(angle: number, visible: boolean, nowMs: number, dtMs: number): number {
    if (visible) {
      // Coming back after the hold expired: start the filter at the new angle so the arm does not sweep from a
      // stale value. A short dropout keeps the filter history, so a flickering visibility does not jump the bone.
      if (this.lostMs >= CONFIG.RIG_HOLD_MS || this.weight === 0) this.filter.reset();
      this.lostMs = 0;
      this.filtered = wrapAngle(this.filter.filter(angle, nowMs));
    } else {
      this.lostMs += dtMs;
    }
    const follow = visible || this.lostMs < CONFIG.RIG_HOLD_MS;
    this.weight = easeWeight(this.weight, follow ? 1 : 0, dtMs, CONFIG.REST_EASE_MS);
    return lerpAngle(0, this.filtered, this.weight);
  }
}

/** Turns pose landmarks into smoothed bone angles, lean and bob. Allocation free per frame. */
export class RigSolver {
  readonly pose: RigPose = { L: { upper: 0, fore: 0 }, R: { upper: 0, fore: 0 }, lean: 0, bob: 0, shouldersVisible: false };
  private readonly bones = {
    L: { upper: new Bone(), fore: new Bone() },
    R: { upper: new Bone(), fore: new Bone() },
  };
  private readonly leanFilter = new OneEuroFilter(CONFIG.ONE_EURO_MIN_CUTOFF, CONFIG.ONE_EURO_BETA, CONFIG.ONE_EURO_D_CUTOFF);
  private readonly bobFilter = new OneEuroFilter(CONFIG.ONE_EURO_MIN_CUTOFF, CONFIG.ONE_EURO_BETA, CONFIG.ONE_EURO_D_CUTOFF);
  private bodyWeight = 0;
  private lean = 0;
  private bob = 0;
  private baseline = 0;
  private baselineSet = false;
  private lastMs = -1;

  /** `landmarks` null means no person: everything eases to rest. */
  update(landmarks: readonly PoseLandmark[] | null, aspect: number, nowMs: number): RigPose {
    const dt = this.lastMs < 0 ? 0 : Math.max(0, nowMs - this.lastMs);
    this.lastMs = nowMs;
    const min = CONFIG.RIG_VISIBILITY_MIN;
    const ls = landmarks ? landmarks[LM.LEFT_SHOULDER] : null;
    const rs = landmarks ? landmarks[LM.RIGHT_SHOULDER] : null;
    const shoulders = !!(ls && rs && ls.visibility >= min && rs.visibility >= min);
    const out = this.pose;
    out.shouldersVisible = shoulders;

    for (const side of ['L', 'R'] as const) {
      const ids = ARM_LANDMARKS[side];
      const bones = this.bones[side];
      const s = shoulders && landmarks ? landmarks[ids.shoulder] : null;
      const e = s && landmarks ? landmarks[ids.elbow] : null;
      const w = e && landmarks ? landmarks[ids.wrist] : null;
      const elbowOk = !!(s && e && e.visibility >= min);
      const wristOk = elbowOk && !!(w && w.visibility >= min);
      out[side].upper = bones.upper.update(elbowOk && s && e ? boneAngle(s.x, s.y, e.x, e.y, aspect) : 0, elbowOk, nowMs, dt);
      out[side].fore = bones.fore.update(wristOk && e && w ? boneAngle(e.x, e.y, w.x, w.y, aspect) : 0, wristOk, nowMs, dt);
    }

    if (shoulders && ls && rs) {
      if (this.bodyWeight === 0) {
        this.leanFilter.reset();
        this.bobFilter.reset();
        this.baselineSet = false;
      }
      const maxLean = (CONFIG.LEAN_MAX_DEG * Math.PI) / 180;
      this.lean = clamp(this.leanFilter.filter(shoulderTilt(ls, rs, aspect), nowMs), -maxLean, maxLean);
      const y = (ls.y + rs.y) / 2;
      if (!this.baselineSet) {
        this.baseline = y;
        this.baselineSet = true;
      } else if (dt > 0) {
        this.baseline = ema(this.baseline, y, 1 - Math.exp(-dt / CONFIG.BOB_BASELINE_MS));
      }
      this.bob = clamp(this.bobFilter.filter((y - this.baseline) * CONFIG.BOB_GAIN_PX, nowMs), -CONFIG.BOB_MAX_PX, CONFIG.BOB_MAX_PX);
    }
    this.bodyWeight = easeWeight(this.bodyWeight, shoulders ? 1 : 0, dt, CONFIG.REST_EASE_MS);
    out.lean = this.lean * this.bodyWeight;
    out.bob = this.bob * this.bodyWeight;
    return out;
  }
}
