import { CONFIG, POSE_CONFIG as P } from '../config';
import type { PoseId } from '../assets/manifest';
import type { ArmFeatures, PoseFeatures } from '../tracking/features';
import { smoothstep } from '../util/math';

export type PoseScores = Record<PoseId, number>;

export function createScores(): PoseScores {
  return { idle: 1, wave: 0, point: 0, thumbs_up: 0, hands_up: 0, open_arms: 0, facepalm: 0, dab: 0 };
}

type Ramp = readonly [number, number];
const ramp = (r: Ramp, x: number): number => smoothstep(r[0], r[1], x);

const handsUp = (a: ArmFeatures): number => ramp(P.HANDS_UP_RAMP, a.aboveNose);

/** sign: -1 for the left (screen-left) arm, +1 for the right arm. */
function openArms(a: ArmFeatures, sign: number): number {
  const lateral = ramp(P.OPEN_ARMS_LATERAL_RAMP, sign * a.wx);
  const notHigh = 1 - ramp(P.OPEN_ARMS_LEVEL_RAMP, -a.wy);
  const notLow = 1 - ramp(P.OPEN_ARMS_LOW_RAMP, a.wy);
  return lateral * notHigh * notLow;
}

function point(a: ArmFeatures, other: ArmFeatures, sign: number): number {
  const reach = ramp(P.POINT_REACH_RAMP, sign * a.wx - 0.5);
  const notHigh = 1 - ramp(P.POINT_HIGH_RAMP, -a.wy);
  const notLow = 1 - ramp(P.POINT_LOW_RAMP, a.wy);
  const otherDown = ramp(P.POINT_OTHER_DOWN_RAMP, other.wy);
  const finger = a.hasHand ? (a.hand.indexOnly ? 1 : P.POINT_WRONG_HAND_FACTOR) : P.POINT_NO_HAND_FACTOR;
  return reach * notHigh * notLow * otherDown * finger;
}

function thumbsUp(a: ArmFeatures): number {
  const lift = 1 - ramp(P.THUMBS_LIFT_RAMP, a.wy);
  const thumb = a.hasHand
    ? a.hand.thumbUp
      ? 1
      : 0
    : P.THUMBS_POSE_ONLY_MAX * ramp(P.THUMBS_POSE_THUMB_RAMP, a.poseThumbAbove);
  return lift * thumb;
}

function wave(a: ArmFeatures): number {
  const raised = ramp(P.WAVE_RAISED_RAMP, -a.wy);
  const notTooHigh = 1 - ramp(P.WAVE_TOO_HIGH_RAMP, a.aboveNose);
  const motion = P.WAVE_STILL_FLOOR + (1 - P.WAVE_STILL_FLOOR) * ramp(P.WAVE_MOTION_RAMP, a.xRange);
  const palm = a.hasHand ? (a.hand.palmOpen ? 1 : 0.4) : P.WAVE_NO_HAND_PALM;
  return raised * notTooHigh * motion * palm;
}

function diagonalArm(a: ArmFeatures, sign: number): number {
  return (
    ramp(P.DAB_EXTENSION_RAMP, a.extension) *
    ramp(P.DAB_RAISED_RAMP, -a.wy) *
    ramp(P.DAB_LATERAL_RAMP, sign * a.wx)
  );
}

const covers = (a: ArmFeatures, r: Ramp): number => ramp(r, Math.min(a.faceDist, a.palmFaceDist));

/** An open hand raised beside the head (not above it), moving sideways. */
function closeUpWave(a: ArmFeatures, noseX: number): number {
  if (!a.hasHand) return 0;
  const beside = ramp(P.CLOSEUP_WAVE_LATERAL_RAMP, Math.abs(a.wx - noseX));
  const notAbove = 1 - ramp(P.CLOSEUP_WAVE_TOO_HIGH_RAMP, a.aboveNose);
  const notLow = ramp(P.CLOSEUP_WAVE_LOW_RAMP, a.aboveNose);
  const motion = P.WAVE_STILL_FLOOR + (1 - P.WAVE_STILL_FLOOR) * ramp(P.WAVE_MOTION_RAMP, a.xRange);
  const palm = a.hand.palmOpen ? 1 : 0.4;
  return beside * notAbove * notLow * motion * palm;
}

/** Head-only frame: only facepalm, wave and hands_up are reachable, from face and hand landmarks. */
function scoreCloseUp(f: PoseFeatures, out: PoseScores): PoseScores {
  const L = f.left;
  const R = f.right;
  out.point = 0;
  out.thumbs_up = 0;
  out.open_arms = 0;
  out.dab = 0;
  out.hands_up = Math.max(
    L.hasHand ? ramp(P.CLOSEUP_HANDS_UP_RAMP, L.aboveNose) : 0,
    R.hasHand ? ramp(P.CLOSEUP_HANDS_UP_RAMP, R.aboveNose) : 0,
  );
  out.wave = Math.max(closeUpWave(L, f.noseX), closeUpWave(R, f.noseX));
  out.facepalm = Math.max(
    L.hasHand ? covers(L, P.FACEPALM_RAMP) : 0,
    R.hasHand ? covers(R, P.FACEPALM_RAMP) : 0,
  );
  const best = Math.max(out.wave, out.hands_up, out.facepalm);
  out.idle = Math.max(CONFIG.IDLE_THRESHOLD, 1 - P.IDLE_SUPPRESSION * best);
  return out;
}

/** Scores all 8 poses in 0..1 into `out` (reused). Assumes f.valid. */
export function scorePoses(f: PoseFeatures, out: PoseScores): PoseScores {
  if (f.closeUp) return scoreCloseUp(f, out);
  const L = f.left;
  const R = f.right;

  out.hands_up = Math.min(handsUp(L), handsUp(R));
  out.open_arms = Math.min(openArms(L, -1), openArms(R, 1));
  out.point = Math.max(point(L, R, -1), point(R, L, 1));
  out.thumbs_up = Math.max(thumbsUp(L), thumbsUp(R));
  out.wave = Math.max(wave(L), wave(R));

  const dabLR = covers(L, P.DAB_CROSS_RAMP) * diagonalArm(R, 1);
  const dabRL = covers(R, P.DAB_CROSS_RAMP) * diagonalArm(L, -1);
  out.dab = Math.max(dabLR, dabRL);

  const fpL = covers(L, P.FACEPALM_RAMP) * (1 - P.FACEPALM_DAB_PENALTY * diagonalArm(R, 1));
  const fpR = covers(R, P.FACEPALM_RAMP) * (1 - P.FACEPALM_DAB_PENALTY * diagonalArm(L, -1));
  out.facepalm = Math.max(fpL, fpR);

  const best = Math.max(
    out.wave,
    out.point,
    out.thumbs_up,
    out.hands_up,
    out.open_arms,
    out.facepalm,
    out.dab,
  );
  out.idle = Math.max(CONFIG.IDLE_THRESHOLD, 1 - P.IDLE_SUPPRESSION * best);
  return out;
}
