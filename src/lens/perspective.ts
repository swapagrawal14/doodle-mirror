// Perspective for flat stickers: a sticker plane is turned by head yaw and pitch and projected, then drawn as vertical
// slices with affine transforms (canvas 2D has no projective transform). Pure and allocation free after creation.
import { CONFIG } from '../config';

/** Projected point (x, y in sticker half width units, s = perspective scale). */
export interface Projected {
  x: number;
  y: number;
  s: number;
}

export function createProjected(): Projected {
  return { x: 0, y: 0, s: 1 };
}

/**
 * Projects a point (u, v) of the sticker plane (-1..1 across and down from the anchor) after turning the plane by `yaw`
 * about the vertical axis, then `pitch` about the horizontal axis. Positive yaw moves the screen-right side away.
 * `focal` is the camera distance in half widths. The scale `s` is focal / (focal + depth): below 1 for far points.
 */
export function projectPoint(u: number, v: number, yaw: number, pitch: number, focal: number, out: Projected): void {
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  const sp = Math.sin(pitch);
  const cp = Math.cos(pitch);
  // Yaw about the vertical axis. z grows away from the camera, so the screen-right side moves away for positive yaw.
  const x1 = u * cy;
  const z1 = u * sy;
  // Pitch about the horizontal axis (y grows down). Positive pitch (nose tips down) brings the top toward the camera.
  const y2 = v * cp - z1 * sp;
  const z2 = v * sp + z1 * cp;
  const s = focal / Math.max(1e-3, focal + z2);
  out.x = x1 * s;
  out.y = y2 * s;
  out.s = s;
}

/**
 * One vertical slice, drawn as two triangles (upper left and lower right) so that each triangle maps exactly onto its
 * projected corners and neighbouring slices share corners: no gaps and no steps (a single affine map per slice cannot
 * match all four corners of a perspective quad).
 * Maps take sprite fractions (fx, fy in 0..1) to projected half sticker width units relative to the anchor:
 * x' = a fx + c fy + e, y' = b fx + d fy + f. Triangle A is (top left, top right, bottom left), B is (top right,
 * bottom right, bottom left).
 */
export interface Slice {
  /** Source x and width as fractions (0..1) of the sprite width. */
  sx: number;
  sw: number;
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
  a2: number;
  b2: number;
  c2: number;
  d2: number;
  e2: number;
  f2: number;
}

export function createSlices(n: number): Slice[] {
  const out: Slice[] = [];
  for (let i = 0; i < n; i++) out.push({ sx: 0, sw: 0, a: 0, b: 0, c: 0, d: 0, e: 0, f: 0, a2: 0, b2: 0, c2: 0, d2: 0, e2: 0, f2: 0 });
  return out;
}

const tl = createProjected();
const tr = createProjected();
const bl = createProjected();
const br = createProjected();

/**
 * Fills `out` (length n) with slices that tile the sticker. The sticker quad is the unit square mapped to (-1..1)^2
 * around the anchor `ax`, `ay` (fractions 0..1 of the sprite; 0.5, 0.5 is the centre); `aspect` is height / width,
 * so the vertical unit is the same as the horizontal one. Slice i covers x in [i/n, (i+1)/n]. Multiply the output
 * units by the half sprite width in pixels to get canvas px.
 */
export function sliceTransforms(yaw: number, pitch: number, ax: number, ay: number, aspect: number, out: Slice[], focal: number = CONFIG.PERSPECTIVE_FOCAL): void {
  const n = out.length;
  const vTop = (0 - ay) * 2 * aspect;
  const vBot = (1 - ay) * 2 * aspect;
  for (let i = 0; i < n; i++) {
    const f0 = i / n;
    const f1 = (i + 1) / n;
    const u0 = (f0 - ax) * 2;
    const u1 = (f1 - ax) * 2;
    projectPoint(u0, vTop, yaw, pitch, focal, tl);
    projectPoint(u1, vTop, yaw, pitch, focal, tr);
    projectPoint(u0, vBot, yaw, pitch, focal, bl);
    projectPoint(u1, vBot, yaw, pitch, focal, br);
    const sl = out[i];
    sl.sx = f0;
    sl.sw = f1 - f0;
    const dfx = f1 - f0;
    // Triangle A: origin at the top left.
    sl.a = (tr.x - tl.x) / dfx;
    sl.b = (tr.y - tl.y) / dfx;
    sl.c = bl.x - tl.x;
    sl.d = bl.y - tl.y;
    sl.e = tl.x - sl.a * f0;
    sl.f = tl.y - sl.b * f0;
    // Triangle B: x basis along the bottom edge, y basis along the right edge, origin fixed by the bottom right.
    sl.a2 = (br.x - bl.x) / dfx;
    sl.b2 = (br.y - bl.y) / dfx;
    sl.c2 = br.x - tr.x;
    sl.d2 = br.y - tr.y;
    sl.e2 = br.x - sl.a2 * f1 - sl.c2;
    sl.f2 = br.y - sl.b2 * f1 - sl.d2;
  }
}
