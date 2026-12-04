// Head yaw and pitch for stickers. Pure and DOM-free.
// Convention (screen view, after mirroring): yaw > 0 when the nose turns toward screen right, pitch > 0 when the nose
// tips down, roll > 0 clockwise on screen. The camera space matrix is assumed right handed with +x to the image right,
// +y up and +z toward the camera; the axis signs are not device tested (see README device checks).
import { CONFIG } from '../config';
import type { Landmark } from '../tracking/types';
import { clamp } from '../util/math';

export interface Euler {
  yaw: number;
  pitch: number;
  roll: number;
}

export function createEuler(): Euler {
  return { yaw: 0, pitch: 0, roll: 0 };
}

/**
 * Euler angles (R = Ry(yaw) Rx(pitch) Rz(roll)) from a 4x4 column major transform in UNMIRRORED camera space.
 * Scale in the upper 3x3 is removed first. Returns false (out untouched) when the matrix is degenerate.
 */
export function eulerFromMatrix(m: ArrayLike<number>, out: Euler): boolean {
  // Column j of the rotation is (m[4j], m[4j+1], m[4j+2]). Column lengths give the scale.
  const sx = Math.hypot(m[0], m[1], m[2]);
  const sy = Math.hypot(m[4], m[5], m[6]);
  const sz = Math.hypot(m[8], m[9], m[10]);
  if (!(sx > 1e-9 && sy > 1e-9 && sz > 1e-9)) return false;
  const r02 = m[8] / sz;
  const r22 = m[10] / sz;
  const r12 = m[9] / sz;
  const r10 = m[1] / sx;
  const r11 = m[5] / sy;
  out.yaw = Math.atan2(r02, r22);
  out.pitch = Math.asin(clamp(-r12, -1, 1));
  out.roll = Math.atan2(r10, r11);
  return true;
}

/** Applies the selfie mirror to angles read from an unmirrored matrix: yaw and roll flip sign, pitch stays. */
export function mirrorEuler(e: Euler, mirror = true): void {
  if (!mirror) return;
  e.yaw = -e.yaw;
  e.roll = -e.roll;
}

/** Clamps yaw and pitch to the head limits. */
export function clampEuler(e: Euler): void {
  e.yaw = clamp(e.yaw, -CONFIG.HEAD_MAX_YAW, CONFIG.HEAD_MAX_YAW);
  e.pitch = clamp(e.pitch, -CONFIG.HEAD_MAX_PITCH, CONFIG.HEAD_MAX_PITCH);
}

const NOSE_TIP = 1;
const CHEEK_A = 234;
const CHEEK_B = 454;
const EYE_A = 33;
const EYE_B = 263;
const CHIN = 152;

/**
 * Fallback yaw and pitch from mirrored landmarks (roll is left at 0, the placement reads roll from the eye line).
 * Yaw: nose tip offset along the cheek line, as asin of the fraction of the half cheek width.
 * Pitch: nose tip height between the eye line and the chin against `HEAD_PITCH_NEUTRAL_T`.
 * Returns false when the face is degenerate.
 */
export function eulerFromLandmarks(lm: readonly Landmark[], w: number, h: number, out: Euler): boolean {
  let a = lm[CHEEK_A];
  let b = lm[CHEEK_B];
  if (a.x > b.x) [a, b] = [b, a];
  const ax = (b.x - a.x) * w;
  const ay = (b.y - a.y) * h;
  const len = Math.hypot(ax, ay);
  if (!(len > 1e-6)) return false;
  const ux = ax / len; // across, to screen right
  const uy = ay / len;
  const dx = -uy; // down the face
  const dy = ux;
  const nose = lm[NOSE_TIP];
  const mx = ((a.x + b.x) / 2) * w;
  const my = ((a.y + b.y) / 2) * h;
  const nx = nose.x * w - mx;
  const ny = nose.y * h - my;
  out.yaw = Math.asin(clamp(((nx * ux + ny * uy) / len) * 2, -1, 1));

  const ex = ((lm[EYE_A].x + lm[EYE_B].x) / 2) * w;
  const ey = ((lm[EYE_A].y + lm[EYE_B].y) / 2) * h;
  const noseDown = (nose.x * w - ex) * dx + (nose.y * h - ey) * dy;
  const chinDown = (lm[CHIN].x * w - ex) * dx + (lm[CHIN].y * h - ey) * dy;
  if (!(chinDown > 1e-6)) {
    out.pitch = 0;
  } else {
    out.pitch = (noseDown / chinDown - CONFIG.HEAD_PITCH_NEUTRAL_T) * CONFIG.HEAD_PITCH_GAIN;
  }
  out.roll = 0;
  return true;
}
