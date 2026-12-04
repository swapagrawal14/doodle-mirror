// Maths of the 3D head accessory pass, mirrored by the GLSL in render/head-3d.ts. Pure, DOM-free, allocation free per
// frame (callers pass preallocated outputs).
// Space: lens pixels, x to screen right, y down, depth z away from the camera (the convention of lens/perspective.ts).
// The face mesh is drawn into a depth buffer only; sprite quads are then drawn with a depth test, so the parts of a hat
// that sit behind the head are discarded. Axis signs and the z scale are not device tested (see README).
import { CONFIG } from '../config';
import type { Landmark } from '../tracking/types';
import type { AccessoryKind } from './accessories';
import { FACE_OVAL } from './face-regions';
import { FACE_VERTEX_COUNT } from './face-mesh';

/** Kinds drawn by the 3D pass. Fangs sit on the mouth, collar and torso on the body: those stay in the 2D path. */
export function isHead3d(kind: AccessoryKind): boolean {
  return kind === 'hat' || kind === 'hood' || kind === 'clip' || kind === 'clipRight' || kind === 'forehead';
}

/** True when some state is a 3D head kind that is visible and primed (the pass draws nothing otherwise). */
export function anyHead3dVisible(states: readonly { kind: AccessoryKind; alpha: number; primed: boolean }[]): boolean {
  for (let i = 0; i < states.length; i++) {
    const s = states[i];
    if (isHead3d(s.kind) && s.alpha > 0.01 && s.primed) return true;
  }
  return false;
}

/** Vertices of the occluder: the 468 face mesh points plus the cranium ring (one per face oval point). */
export const OCCLUDER_VERTEX_COUNT = FACE_VERTEX_COUNT + FACE_OVAL.length;
/** Triangles of the cranium ring (two per oval segment). */
export const RING_TRIANGLE_COUNT = FACE_OVAL.length * 2;

/** Depth in lens px of a landmark z (MediaPipe z uses the scale of the image width, smaller is closer to the camera). */
export function landmarkDepth(z: number, imageWidth: number, zScale: number = CONFIG.HEAD3D_Z_SCALE): number {
  return z * imageWidth * zScale;
}

/** Clip space x of a lens px x (the GLSL does the same). */
export function clipX(x: number, w: number): number {
  return (x / w) * 2 - 1;
}
export function clipY(y: number, h: number): number {
  return 1 - (y / h) * 2;
}
/** Clip space depth, -1 near to 1 far, for depth in lens px and the half range `range` (px). Clamped like the GPU clip. */
export function clipZ(z: number, range: number): number {
  const d = z / range;
  return d < -1 ? -1 : d > 1 ? 1 : d;
}

/** The depth comparison of the sprite pass (gl.LEQUAL): a fragment is kept when it is not behind what the mesh wrote. */
export function depthPasses(fragmentDepth: number, bufferDepth: number): boolean {
  return fragmentDepth <= bufferDepth;
}

/**
 * Index buffer of the cranium ring for `FACE_OVAL.length` oval points: vertex `FACE_VERTEX_COUNT + i` is the outer
 * point of oval point i. Two triangles per segment, so the ring is a closed strip around the face oval.
 */
export function ringTriangles(): Uint16Array {
  const n = FACE_OVAL.length;
  const out = new Uint16Array(n * 6);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const a = FACE_OVAL[i];
    const b = FACE_OVAL[j];
    const ra = FACE_VERTEX_COUNT + i;
    const rb = FACE_VERTEX_COUNT + j;
    out.set([a, b, ra, b, rb, ra], i * 6);
  }
  return out;
}

/** Face width in px between the cheek landmarks 234 and 454. */
function faceWidthPx(lm: readonly Landmark[], w: number, h: number): number {
  return Math.hypot((lm[454].x - lm[234].x) * w, (lm[454].y - lm[234].y) * h);
}

/**
 * Writes the occluder vertices (x, y, depth in lens px, 3 floats each) into `out`: the 468 landmarks with depth from
 * landmark z, then the cranium ring. The ring point grows away from the oval centre (so it covers the skull and hair
 * around the forehead and cheeks) and lies `HEAD3D_RING_BACK` face widths behind the oval, which hides the back of a hat.
 * Returns the face width in px, or 0 (out untouched) when the landmarks are unusable.
 */
export function occluderVertices(lm: readonly Landmark[], w: number, h: number, out: Float32Array): number {
  if (lm.length < FACE_VERTEX_COUNT || out.length < OCCLUDER_VERTEX_COUNT * 3) return 0;
  const fw = faceWidthPx(lm, w, h);
  if (!(fw > 1e-6)) return 0;
  const zs = CONFIG.HEAD3D_Z_SCALE;
  for (let i = 0; i < FACE_VERTEX_COUNT; i++) {
    out[i * 3] = lm[i].x * w;
    out[i * 3 + 1] = lm[i].y * h;
    out[i * 3 + 2] = landmarkDepth(lm[i].z, w, zs);
  }
  const n = FACE_OVAL.length;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < n; i++) {
    cx += lm[FACE_OVAL[i]].x * w;
    cy += lm[FACE_OVAL[i]].y * h;
  }
  cx /= n;
  cy /= n;
  const grow = CONFIG.HEAD3D_RING_GROW;
  const back = CONFIG.HEAD3D_RING_BACK * fw;
  for (let i = 0; i < n; i++) {
    const o = (FACE_VERTEX_COUNT + i) * 3;
    const s = FACE_OVAL[i] * 3;
    out[o] = out[s] + (out[s] - cx) * grow;
    out[o + 1] = out[s + 1] + (out[s + 1] - cy) * grow;
    out[o + 2] = out[s + 2] + back;
  }
  return fw;
}

/** Sprite plane axes in lens space: `e` for the sprite x (right) and `f` for the sprite y (down), each a unit vector (x, y, z). */
export interface Axes {
  ex: number;
  ey: number;
  ez: number;
  fx: number;
  fy: number;
  fz: number;
}

export function createAxes(): Axes {
  return { ex: 1, ey: 0, ez: 0, fx: 0, fy: 1, fz: 0 };
}

/**
 * Axes from the filtered face matrix (4x4 column major, rotation in the upper 3x3, scale removed). The matrix is in
 * unmirrored camera space (x right, y up, z toward the camera). Lens space has y down and z away, so y and z flip, and
 * x flips as well with the selfie `mirror`. Returns false for a degenerate matrix (out untouched).
 */
export function axesFromMatrix(m: ArrayLike<number>, mirror: boolean, out: Axes): boolean {
  const sx = Math.hypot(m[0], m[1], m[2]);
  const sy = Math.hypot(m[4], m[5], m[6]);
  if (!(sx > 1e-9 && sy > 1e-9)) return false;
  // R_lens = C R C with C = diag(cx, -1, -1) (cx = -1 for the selfie mirror). Sprite x is lens (1, 0, 0), which is
  // camera (cx, 0, 0), so it takes column 0 times cx; sprite y (down) is lens (0, 1, 0) = camera (0, -1, 0), minus column 1.
  const cx = mirror ? -1 : 1;
  out.ex = m[0] / sx;
  out.ey = (-cx * m[1]) / sx;
  out.ez = (-cx * m[2]) / sx;
  out.fx = (-cx * m[4]) / sy;
  out.fy = m[5] / sy;
  out.fz = m[6] / sy;
  return true;
}

/**
 * Axes from yaw, pitch and roll (radians, the convention of lens/perspective.ts and lens/head-pose.ts: yaw > 0 turns the
 * screen right side away, pitch > 0 tips the top toward the camera, roll clockwise). Used when there is no face matrix.
 */
export function axesFromEuler(yaw: number, pitch: number, roll: number, out: Axes): void {
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  const sp = Math.sin(pitch);
  const cp = Math.cos(pitch);
  const sr = Math.sin(roll);
  const cr = Math.cos(roll);
  // Same turn as projectPoint: yaw about the vertical axis, then pitch about the horizontal one, then roll in the screen plane.
  const ex = cy;
  const ey = -sy * sp;
  out.ez = sy * cp;
  out.ex = cr * ex - sr * ey;
  out.ey = sr * ex + cr * ey;
  const fy = cp;
  out.fz = sp;
  out.fx = -sr * fy;
  out.fy = cr * fy;
}

/**
 * Corners of a sprite quad in lens space (4 vertices x 3 floats: top left, top right, bottom left, bottom right) written
 * at `out[at]`. The sprite is `spW` x `spH` px, the anchor sits at (`ax`, `ay`) in sprite px and lands on (`px`, `py`,
 * `pz`). `k` is sprite px to lens px.
 */
export function quadCorners(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  spW: number,
  spH: number,
  k: number,
  axes: Axes,
  out: Float32Array | number[],
  at = 0,
): void {
  for (let c = 0; c < 4; c++) {
    const u = ((c & 1 ? spW : 0) - ax) * k;
    const v = ((c & 2 ? spH : 0) - ay) * k;
    const o = at + c * 3;
    out[o] = px + u * axes.ex + v * axes.fx;
    out[o + 1] = py + u * axes.ey + v * axes.fy;
    out[o + 2] = pz + u * axes.ez + v * axes.fz;
  }
}

/** Depth bias in lens px for a kind (toward the camera, so subtract it from the sprite depth). `faceWidth` in px. */
export function depthBias(kind: AccessoryKind, faceWidth: number): number {
  return (kind === 'hood' ? CONFIG.HEAD3D_BIAS_HOOD : CONFIG.HEAD3D_BIAS) * faceWidth;
}

/** Depth of the sprite anchor: the forehead landmark (10), moved toward the camera by the kind's bias. */
export function anchorDepth(lm: readonly Landmark[], w: number, kind: AccessoryKind, faceWidth: number): number {
  return landmarkDepth(lm[10].z, w) - depthBias(kind, faceWidth);
}

/**
 * Depth the mesh would write at (x, y): the nearest of the triangles (flat index triples into `verts`, 3 floats per
 * vertex) that cover the point, or Infinity when none does. For tests and CPU checks, the GPU does this per fragment.
 */
export function meshDepthAt(verts: ArrayLike<number>, tris: ArrayLike<number>, x: number, y: number): number {
  let best = Infinity;
  for (let t = 0; t + 2 < tris.length; t += 3) {
    const a = tris[t] * 3;
    const b = tris[t + 1] * 3;
    const c = tris[t + 2] * 3;
    const d = (verts[b + 1] - verts[c + 1]) * (verts[a] - verts[c]) + (verts[c] - verts[b]) * (verts[a + 1] - verts[c + 1]);
    if (Math.abs(d) < 1e-12) continue;
    const l1 = ((verts[b + 1] - verts[c + 1]) * (x - verts[c]) + (verts[c] - verts[b]) * (y - verts[c + 1])) / d;
    const l2 = ((verts[c + 1] - verts[a + 1]) * (x - verts[c]) + (verts[a] - verts[c]) * (y - verts[c + 1])) / d;
    const l3 = 1 - l1 - l2;
    if (l1 < 0 || l2 < 0 || l3 < 0) continue;
    const z = l1 * verts[a + 2] + l2 * verts[b + 2] + l3 * verts[c + 2];
    if (z < best) best = z;
  }
  return best;
}
