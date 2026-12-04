// Draw order of head accessories against the head. Pure and DOM-free.
// The head (the face mesh outline of the person layer) is an occluder: pieces on the "back" layer are drawn first and
// the head is put back over them, pieces on the "front" layer are drawn after it. A hat is split into a back band (the
// rim below the brim line, which wraps behind the forehead) and a front crown. Clip stickers (horns and the like) sit
// on the head sides: the one on the far side of a turned head goes entirely behind it.
import { CONFIG } from '../config';
import type { Landmark } from '../tracking/types';
import type { AccessoryKind } from './accessories';

export type Layer = 'front' | 'back';
/** How much of an item a draw step shows: all of it, only the part below its brim line, or only the part above. */
export type Region = 'all' | 'below' | 'above';
export type StepType = 'item' | 'occluder';

export interface DrawStep {
  type: StepType;
  /** Index into the item list given to `planDraw` (-1 for the occluder). */
  index: number;
  layer: Layer;
  region: Region;
}

export function createSteps(n: number): DrawStep[] {
  return Array.from({ length: n * 2 + 1 }, () => ({ type: 'item' as StepType, index: -1, layer: 'front' as Layer, region: 'all' as Region }));
}

/** Layer of a whole item (`hat` kinds are split instead, see `isSplit`). Yaw > 0: the nose turns toward screen right. */
export function layerOf(kind: AccessoryKind, yaw: number): Layer {
  const far = CONFIG.OCCLUDE_FAR_YAW;
  // Nose to the right turns the screen left side of the head away from the camera.
  if (kind === 'clip') return yaw > far ? 'back' : 'front';
  if (kind === 'clipRight') return yaw < -far ? 'back' : 'front';
  return 'front';
}

/** True for kinds drawn as a back band plus a front crown. */
export function isSplit(kind: AccessoryKind): boolean {
  return kind === 'hat';
}

export interface PlanOut {
  steps: DrawStep[];
  count: number;
}

/**
 * Fills `out.steps` with the draw order for items of these `kinds` (collar and torso are not part of the head pass and
 * are skipped), given head yaw. Order: back pieces in item order, the occluder, front pieces in item order. Stable and
 * deterministic. `out.steps` needs room for 2n + 1 steps (see `createSteps`). Allocation free.
 */
export function planDraw(kinds: ReadonlyArray<AccessoryKind>, yaw: number, out: PlanOut): void {
  const steps = out.steps;
  let n = 0;
  const put = (type: StepType, index: number, layer: Layer, region: Region): void => {
    const s = steps[n++];
    s.type = type;
    s.index = index;
    s.layer = layer;
    s.region = region;
  };
  for (let i = 0; i < kinds.length; i++) {
    const k = kinds[i];
    if (k === 'collar' || k === 'torso') continue;
    if (isSplit(k)) put('item', i, 'back', 'below');
    else if (layerOf(k, yaw) === 'back') put('item', i, 'back', 'all');
  }
  put('occluder', -1, 'front', 'all');
  for (let i = 0; i < kinds.length; i++) {
    const k = kinds[i];
    if (k === 'collar' || k === 'torso') continue;
    if (isSplit(k)) put('item', i, 'front', 'above');
    else if (layerOf(k, yaw) === 'front') put('item', i, 'front', 'all');
  }
  out.count = n;
}

/**
 * Half plane that splits a hat at its brim line, in lens pixels: the line passes through (`px`, `py`) shifted up by
 * `rise * width` along the rotated up axis. Returns the signed distance of (x, y) from the line, positive below it.
 */
export function brimSide(x: number, y: number, px: number, py: number, rotation: number, width: number): number {
  const up = CONFIG.OCCLUDE_BAND_RISE * width;
  // Down axis of the rotated sprite (clockwise roll): (-sin, cos).
  const dx = -Math.sin(rotation);
  const dy = Math.cos(rotation);
  return (x - px) * dx + (y - py) * dy + up;
}

export interface Cranium {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  /** Roll of the head in radians (clockwise on screen). */
  rotation: number;
}

export function createCranium(): Cranium {
  return { cx: 0, cy: 0, rx: 0, ry: 0, rotation: 0 };
}

/**
 * Head proxy for the occluder: an ellipse behind and above the face oval that stands for the skull and hair. The face
 * mesh only covers the face, so a hat band behind the head would still show over the hair without it. Placed from the
 * cheek landmarks (234, 454) and the forehead point (10), in canvas pixels. Returns false without usable landmarks.
 * Allocation free.
 */
export function craniumEllipse(lm: readonly Landmark[], w: number, h: number, out: Cranium): boolean {
  if (lm.length < 455) return false;
  const ax = (lm[454].x - lm[234].x) * w;
  const ay = (lm[454].y - lm[234].y) * h;
  const width = Math.hypot(ax, ay);
  if (!(width > 1e-6)) return false;
  const ux = ax / width;
  const uy = ay / width;
  // Up axis: perpendicular to the cheek line, toward the forehead.
  let vx = uy;
  let vy = -ux;
  const mx = ((lm[234].x + lm[454].x) / 2) * w;
  const my = ((lm[234].y + lm[454].y) / 2) * h;
  if ((lm[10].x * w - mx) * vx + (lm[10].y * h - my) * vy < 0) {
    vx = -vx;
    vy = -vy;
  }
  const rise = CONFIG.OCCLUDE_CRANIUM_RISE * width;
  out.cx = mx + vx * rise;
  out.cy = my + vy * rise;
  out.rx = CONFIG.OCCLUDE_CRANIUM_RX * width;
  out.ry = CONFIG.OCCLUDE_CRANIUM_RY * width;
  out.rotation = Math.atan2(uy, ux);
  return true;
}
