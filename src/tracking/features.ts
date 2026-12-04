import { CONFIG, POSE_CONFIG as P } from '../config';
import type { Landmark, TrackingResult } from './types';

// MediaPipe pose landmark indices (x is already mirrored, so "left" is the screen-left side).
const NOSE = 0;
const L_EAR = 7;
const R_EAR = 8;
const L_SHOULDER = 11;
const R_SHOULDER = 12;
const L_ELBOW = 13;
const R_ELBOW = 14;
const L_WRIST = 15;
const R_WRIST = 16;
const L_THUMB = 21;
const R_THUMB = 22;

export interface HandFeatures {
  /** thumb, index, middle, ring, pinky */
  extended: [boolean, boolean, boolean, boolean, boolean];
  thumbUp: boolean;
  indexOnly: boolean;
  palmOpen: boolean;
}

export interface ArmFeatures {
  wx: number;
  wy: number;
  ex: number;
  ey: number;
  /** Shoulder to wrist distance. */
  extension: number;
  /** Nose y minus wrist y: positive when the wrist is above the nose. */
  aboveNose: number;
  /** Wrist to nose distance in face widths. */
  faceDist: number;
  /** Palm centre to nose distance in face widths (equals faceDist without hand data). */
  palmFaceDist: number;
  /** Max minus min wrist x over the history window. */
  xRange: number;
  /** Pose-landmark thumb height above the wrist. */
  poseThumbAbove: number;
  hasHand: boolean;
  hand: HandFeatures;
}

export interface PoseFeatures {
  valid: boolean;
  faceW: number;
  noseX: number;
  noseY: number;
  left: ArmFeatures;
  right: ArmFeatures;
}

function createHand(): HandFeatures {
  return { extended: [false, false, false, false, false], thumbUp: false, indexOnly: false, palmOpen: false };
}

function createArm(): ArmFeatures {
  return {
    wx: 0,
    wy: 0,
    ex: 0,
    ey: 0,
    extension: 0,
    aboveNose: 0,
    faceDist: 0,
    palmFaceDist: 0,
    xRange: 0,
    poseThumbAbove: 0,
    hasHand: false,
    hand: createHand(),
  };
}

export function createPoseFeatures(): PoseFeatures {
  return { valid: false, faceW: P.FACE_WIDTH_DEFAULT, noseX: 0, noseY: 0, left: createArm(), right: createArm() };
}

/** Finger tip and pip indices in the hand landmark set (index, middle, ring, pinky). */
const FINGER_TIPS = [8, 12, 16, 20];
const FINGER_PIPS = [6, 10, 14, 18];

/**
 * Turns landmarks into features. Keeps a wrist-x ring buffer, so use one instance per stream.
 * Allocation-free after construction.
 */
export class FeatureExtractor {
  private readonly out = createPoseFeatures();
  private readonly history = [new Float32Array(CONFIG.WRIST_HISTORY_FRAMES), new Float32Array(CONFIG.WRIST_HISTORY_FRAMES)];
  private historyCount = 0;
  private historyHead = 0;

  reset(): void {
    this.historyCount = 0;
    this.historyHead = 0;
  }

  /** @param aspect video width / height, used to put x and y in the same units. */
  compute(result: TrackingResult, aspect: number): PoseFeatures {
    const out = this.out;
    out.valid = false;
    if (!result.hasPose) {
      this.reset();
      return out;
    }
    const pose = result.pose;
    const ls = pose[L_SHOULDER];
    const rs = pose[R_SHOULDER];
    if (ls.visibility < P.MIN_SHOULDER_VISIBILITY || rs.visibility < P.MIN_SHOULDER_VISIBILITY) {
      this.reset();
      return out;
    }
    const sw = Math.hypot((ls.x - rs.x) * aspect, ls.y - rs.y);
    if (sw < 1e-4) return out;

    const mx = (ls.x + rs.x) / 2;
    const my = (ls.y + rs.y) / 2;
    const nose = pose[NOSE];
    out.noseX = ((nose.x - mx) * aspect) / sw;
    out.noseY = (nose.y - my) / sw;

    const lEar = pose[L_EAR];
    const rEar = pose[R_EAR];
    const earW = Math.hypot((lEar.x - rEar.x) * aspect, lEar.y - rEar.y) / sw;
    out.faceW =
      lEar.visibility > 0.3 && rEar.visibility > 0.3 && earW > 0.1 ? earW : P.FACE_WIDTH_DEFAULT;

    this.fillArm(out.left, pose, L_SHOULDER, L_ELBOW, L_WRIST, L_THUMB, mx, my, sw, aspect);
    this.fillArm(out.right, pose, R_SHOULDER, R_ELBOW, R_WRIST, R_THUMB, mx, my, sw, aspect);
    this.assignHands(result, aspect, mx, my, sw);

    // History is pushed after the arms are filled so it includes this frame.
    const slot = this.historyHead;
    this.history[0][slot] = out.left.wx;
    this.history[1][slot] = out.right.wx;
    this.historyHead = (slot + 1) % CONFIG.WRIST_HISTORY_FRAMES;
    if (this.historyCount < CONFIG.WRIST_HISTORY_FRAMES) this.historyCount++;
    out.left.xRange = this.range(0);
    out.right.xRange = this.range(1);

    out.valid = true;
    return out;
  }

  private range(side: 0 | 1): number {
    const h = this.history[side];
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < this.historyCount; i++) {
      const v = h[i];
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    return this.historyCount > 1 ? hi - lo : 0;
  }

  private fillArm(
    arm: ArmFeatures,
    pose: Landmark[],
    sIdx: number,
    eIdx: number,
    wIdx: number,
    tIdx: number,
    mx: number,
    my: number,
    sw: number,
    aspect: number,
  ): void {
    const out = this.out;
    const s = pose[sIdx];
    const e = pose[eIdx];
    const w = pose[wIdx];
    const sx = ((s.x - mx) * aspect) / sw;
    const sy = (s.y - my) / sw;
    if (w.visibility < P.MIN_WRIST_VISIBILITY) {
      // Off-frame wrist: assume the arm hangs down.
      arm.wx = sx;
      arm.wy = sy + 1.6;
      arm.ex = sx;
      arm.ey = sy + 0.8;
      arm.poseThumbAbove = 0;
    } else {
      arm.wx = ((w.x - mx) * aspect) / sw;
      arm.wy = (w.y - my) / sw;
      arm.ex = ((e.x - mx) * aspect) / sw;
      arm.ey = (e.y - my) / sw;
      arm.poseThumbAbove = (w.y - pose[tIdx].y) / sw;
    }
    arm.extension = Math.hypot(arm.wx - sx, arm.wy - sy);
    arm.aboveNose = out.noseY - arm.wy;
    arm.faceDist = Math.hypot(arm.wx - out.noseX, arm.wy - out.noseY) / out.faceW;
    arm.palmFaceDist = arm.faceDist;
    arm.hasHand = false;
  }

  private assignHands(result: TrackingResult, aspect: number, mx: number, my: number, sw: number): void {
    const out = this.out;
    for (let h = 0; h < result.handCount; h++) {
      const lm = result.hands[h].landmarks;
      const hx = ((lm[0].x - mx) * aspect) / sw;
      const hy = (lm[0].y - my) / sw;
      const dl = out.left.hasHand ? Infinity : Math.hypot(hx - out.left.wx, hy - out.left.wy);
      const dr = out.right.hasHand ? Infinity : Math.hypot(hx - out.right.wx, hy - out.right.wy);
      const arm = dl <= dr ? out.left : out.right;
      if (Math.min(dl, dr) > P.HAND_MATCH_DISTANCE) continue;
      arm.hasHand = true;
      this.fillHand(arm, lm, aspect, mx, my, sw);
    }
  }

  private fillHand(arm: ArmFeatures, lm: Landmark[], aspect: number, mx: number, my: number, sw: number): void {
    const d = (a: number, b: number): number =>
      Math.hypot((lm[a].x - lm[b].x) * aspect, lm[a].y - lm[b].y);
    const hand = arm.hand;
    let fingers = 0;
    for (let i = 0; i < 4; i++) {
      const ext = d(0, FINGER_TIPS[i]) > d(0, FINGER_PIPS[i]) * P.FINGER_EXTENDED_RATIO;
      hand.extended[i + 1] = ext;
      if (ext) fingers++;
    }
    const thumbExt = d(4, 17) > d(3, 17) * P.THUMB_EXTENDED_RATIO && d(4, 5) > d(3, 5) * 0.9;
    hand.extended[0] = thumbExt;
    const handSize = d(0, 9);
    const lift = ((lm[5].y - lm[4].y) / Math.max(handSize, 1e-4));
    hand.thumbUp = thumbExt && fingers === 0 && lift > P.THUMB_UP_LIFT;
    hand.indexOnly = hand.extended[1] && fingers === 1;
    hand.palmOpen = fingers >= 4;
    // Palm centre = mid of wrist and middle-finger base.
    const px = ((lm[0].x + lm[9].x) / 2 - mx) * aspect / sw;
    const py = ((lm[0].y + lm[9].y) / 2 - my) / sw;
    arm.palmFaceDist = Math.hypot(px - this.out.noseX, py - this.out.noseY) / this.out.faceW;
  }
}
