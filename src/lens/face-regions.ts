// Face regions that keep real camera pixels (both eyes, the mouth) and the face oval that gets weaker smoothing.
// Each region is a rotated ellipse fitted to a landmark ring, in canvas pixels. Pure, allocation free. The shader reads
// the result as `u_reg` (see regionRadius and preserveWeight in render/lens-math.ts).
import { CONFIG } from '../config';
import { REGION_BROW_L, REGION_BROW_R, REGION_EYE_L, REGION_EYE_R, REGION_FACE, REGION_FLOATS, REGION_LIPS, REGION_MOUTH, REGION_STRIDE } from '../render/lens-math';
import type { Landmark } from '../tracking/types';
import { INNER_LIPS_HOLE, LEFT_EYE_HOLE, RIGHT_EYE_HOLE } from './face-mesh';

/** MediaPipe face oval ring (jaw, cheeks and forehead). */
export const FACE_OVAL: readonly number[] = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93,
  234, 127, 162, 21, 54, 103, 67, 109,
];

/** Eyebrow rings (outer to inner corner first and last) and the outer lip ring, used by the Clean look to keep them sharp. */
export const BROW_RIGHT: readonly number[] = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46];
export const BROW_LEFT: readonly number[] = [300, 293, 334, 296, 336, 285, 295, 282, 283, 276];
export const OUTER_LIPS: readonly number[] = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185];

function fit(lm: readonly Landmark[], ring: readonly number[], a: number, b: number, grow: number, w: number, h: number, out: Float32Array, region: number): void {
  const ax = (lm[b].x - lm[a].x) * w;
  const ay = (lm[b].y - lm[a].y) * h;
  const len = Math.hypot(ax, ay) || 1;
  const c = ax / len;
  const s = ay / len;
  let uMin = Infinity;
  let uMax = -Infinity;
  let vMin = Infinity;
  let vMax = -Infinity;
  for (const i of ring) {
    const x = lm[i].x * w;
    const y = lm[i].y * h;
    const u = x * c + y * s;
    const v = -x * s + y * c;
    if (u < uMin) uMin = u;
    if (u > uMax) uMax = u;
    if (v < vMin) vMin = v;
    if (v > vMax) vMax = v;
  }
  const uc = (uMin + uMax) / 2;
  const vc = (vMin + vMax) / 2;
  const o = region * REGION_STRIDE;
  out[o] = uc * c - vc * s;
  out[o + 1] = uc * s + vc * c;
  out[o + 2] = c;
  out[o + 3] = s;
  out[o + 4] = ((uMax - uMin) / 2) * grow;
  out[o + 5] = ((vMax - vMin) / 2) * grow;
  out[o + 6] = 0;
  out[o + 7] = 0;
}

/**
 * Fits the regions (eye right, eye left, mouth, face oval, brow right, brow left, outer lips) for normalised, mirrored landmarks into `out`
 * (REGION_FLOATS). Returns false and writes nothing when the landmark list is too short.
 */
export function faceRegions(landmarks: readonly Landmark[], w: number, h: number, out: Float32Array): boolean {
  if (landmarks.length < 478 || out.length < REGION_FLOATS || !(w > 0) || !(h > 0)) return false;
  // Eye corners and mouth corners give the axis; the face oval uses the cheek points.
  fit(landmarks, RIGHT_EYE_HOLE, 33, 133, CONFIG.LENS_PRESERVE_EYE_GROW, w, h, out, REGION_EYE_R);
  fit(landmarks, LEFT_EYE_HOLE, 362, 263, CONFIG.LENS_PRESERVE_EYE_GROW, w, h, out, REGION_EYE_L);
  fit(landmarks, INNER_LIPS_HOLE, 78, 308, CONFIG.LENS_PRESERVE_MOUTH_GROW, w, h, out, REGION_MOUTH);
  fit(landmarks, FACE_OVAL, 234, 454, 1, w, h, out, REGION_FACE);
  fit(landmarks, BROW_RIGHT, 46, 107, CONFIG.CLEAN_BROW_GROW, w, h, out, REGION_BROW_R);
  fit(landmarks, BROW_LEFT, 276, 336, CONFIG.CLEAN_BROW_GROW, w, h, out, REGION_BROW_L);
  fit(landmarks, OUTER_LIPS, 61, 291, CONFIG.CLEAN_LIPS_GROW, w, h, out, REGION_LIPS);
  return true;
}
