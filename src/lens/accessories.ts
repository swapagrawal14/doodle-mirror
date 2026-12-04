import { CONFIG } from '../config';
import type { Landmark } from '../tracking/types';
import { OneEuroAngleFilter, OneEuroFilter } from '../util/oneEuro';
import { clamp } from '../util/math';
import type { LensItem } from './costumes';

/*
 * Placement of costume pieces from face landmarks. Pure and DOM-free. Landmarks are normalised and already
 * mirrored (x = 1 - x), so they line up with the mirrored lens canvas. Everything here is in lens canvas pixels:
 * x and y are scaled by the canvas width and height, so the face width and roll stay correct when the video
 * is not square.
 */

/** Mesh landmark indices (MediaPipe face mesh). */
export const LM = {
  /** Forehead top and chin: the vertical ends of the face oval. */
  top: 10,
  chin: 152,
  /** Cheeks at the widest part of the face. */
  cheekA: 234,
  cheekB: 454,
  /** Outer eye corners: the eye line. */
  eyeA: 33,
  eyeB: 263,
  /** Mouth corners and the inner upper lip. */
  mouthA: 61,
  mouthB: 291,
  upperLip: 13,
} as const;

/** Pose landmark indices for the shoulders. */
export const SHOULDER_LEFT = 11;
export const SHOULDER_RIGHT = 12;

export type AccessoryKind = 'fangs' | 'collar' | 'hood' | 'clip' | 'clipRight' | 'hat' | 'forehead';

/** Pieces that sit on the top of the head. */
const HAT_IDS: readonly string[] = ['witch_hat', 'pumpkin_stem', 'devil_horns'];

/** Item id to placement rule. Unknown ids return null (they are not drawn). */
export function kindOf(id: string): AccessoryKind | null {
  if (id === 'fangs') return 'fangs';
  if (id === 'vampire_collar' || id === 'bone_collar') return 'collar';
  if (id === 'ghost_hood' || id === 'mummy_wrap') return 'hood';
  if (HAT_IDS.includes(id)) return 'hat';
  if (id === 'mummy_bandage') return 'forehead';
  if (id === 'clip_tail') return 'clipRight';
  if (id.startsWith('clip_')) return 'clip';
  return null;
}

/** Face geometry in lens pixels. Fields are overwritten each frame. */
export interface FaceMetrics {
  /** Width between the cheek landmarks. */
  faceWidth: number;
  /** Roll of the eye line in radians, 0 when level, positive clockwise on screen (y down). */
  roll: number;
  /** Face oval centre. */
  ovalX: number;
  ovalY: number;
  /** Face oval height: forehead top to chin. */
  ovalH: number;
  mouthWidth: number;
  lipX: number;
  lipY: number;
  chinX: number;
  chinY: number;
  /** Screen-left cheek, used as the temple anchor. */
  templeX: number;
  templeY: number;
  /** Screen-right cheek, the anchor for the right clip. */
  templeRX: number;
  templeRY: number;
  /** Forehead top landmark, the anchor for hats and the forehead bandage. */
  topX: number;
  topY: number;
}

export function createFaceMetrics(): FaceMetrics {
  return {
    faceWidth: 0, roll: 0, ovalX: 0, ovalY: 0, ovalH: 0, mouthWidth: 0, lipX: 0, lipY: 0, chinX: 0, chinY: 0, templeX: 0, templeY: 0, templeRX: 0, templeRY: 0, topX: 0, topY: 0,
  };
}

/** Fills `out` from 478 mirrored landmarks. Returns false when the face is degenerate (zero width). */
export function computeFaceMetrics(lm: readonly Landmark[], w: number, h: number, out: FaceMetrics): boolean {
  const ca = lm[LM.cheekA];
  const cb = lm[LM.cheekB];
  const fw = Math.hypot((ca.x - cb.x) * w, (ca.y - cb.y) * h);
  if (!(fw > 1e-6)) return false;
  out.faceWidth = fw;

  // Eye line, read left to right on screen so the roll stays in (-90, 90) degrees.
  let a = lm[LM.eyeB];
  let b = lm[LM.eyeA];
  if (a.x > b.x) [a, b] = [b, a];
  out.roll = Math.atan2((b.y - a.y) * h, (b.x - a.x) * w);

  const top = lm[LM.top];
  const chin = lm[LM.chin];
  out.ovalX = ((top.x + chin.x) / 2 + (ca.x + cb.x) / 2) * 0.5 * w;
  out.ovalY = ((top.y + chin.y) / 2 + (ca.y + cb.y) / 2) * 0.5 * h;
  out.ovalH = Math.hypot((top.x - chin.x) * w, (top.y - chin.y) * h);
  out.mouthWidth = Math.hypot((lm[LM.mouthA].x - lm[LM.mouthB].x) * w, (lm[LM.mouthA].y - lm[LM.mouthB].y) * h);
  out.lipX = lm[LM.upperLip].x * w;
  out.lipY = lm[LM.upperLip].y * h;
  out.chinX = chin.x * w;
  out.chinY = chin.y * h;
  const left = ca.x <= cb.x ? ca : cb;
  out.templeX = left.x * w;
  out.templeY = left.y * h;
  const right = ca.x <= cb.x ? cb : ca;
  out.templeRX = right.x * w;
  out.templeRY = right.y * h;
  out.topX = top.x * w;
  out.topY = top.y * h;
  return true;
}

/** Shoulder width in lens pixels, or null unless both shoulders are visible enough. */
export function shoulderWidth(pose: readonly Landmark[] | null, w: number, h: number, minVisibility: number = CONFIG.RIG_VISIBILITY_MIN): number | null {
  if (!pose) return null;
  const l = pose[SHOULDER_LEFT];
  const r = pose[SHOULDER_RIGHT];
  if (!l || !r || l.visibility < minVisibility || r.visibility < minVisibility) return null;
  const sw = Math.hypot((l.x - r.x) * w, (l.y - r.y) * h);
  return sw > 1e-6 ? sw : null;
}

/** Where and how to draw one item. `width` is the drawn image width in lens pixels. */
export interface Placement {
  /** Lens pixel position of the item's anchor point. */
  x: number;
  y: number;
  width: number;
  /** Radians, clockwise on screen. */
  rotation: number;
}

export function createPlacement(): Placement {
  return { x: 0, y: 0, width: 0, rotation: 0 };
}

/**
 * Raw (unsmoothed) placement of one item. `shoulder` is the shoulder width in lens px or null.
 * Returns false when the kind is unknown.
 */
export function placeItem(item: LensItem, m: FaceMetrics, shoulder: number | null, out: Placement): boolean {
  const kind = kindOf(item.id);
  if (!kind) return false;
  const sinR = Math.sin(m.roll);
  const cosR = Math.cos(m.roll);
  out.rotation = m.roll;
  switch (kind) {
    case 'fangs':
      out.x = m.lipX;
      out.y = m.lipY;
      out.width = CONFIG.FANG_WIDTH_PER_MOUTH * m.mouthWidth;
      return true;
    case 'collar': {
      // Down axis of the face is (-sin, cos). The anchor sits just under the chin.
      const drop = CONFIG.COLLAR_DROP_FACES * m.faceWidth;
      out.x = m.chinX - sinR * drop;
      out.y = m.chinY + cosR * drop;
      out.width = shoulder !== null ? CONFIG.COLLAR_WIDTH_PER_SHOULDER * shoulder : CONFIG.COLLAR_WIDTH_PER_FACE * m.faceWidth;
      return true;
    }
    case 'hood': {
      // The art's face oval centre (the item anchor) lands on the face oval centre; oval width = 1.15 x face width.
      const ovalW = item.faceOval ? item.faceOval.w : item.width * 0.3;
      out.x = m.ovalX;
      out.y = m.ovalY;
      out.width = (CONFIG.HOOD_OVAL_PER_FACE * m.faceWidth * item.width) / ovalW;
      return true;
    }
    case 'clip': {
      // Up axis of the face is (sin, -cos), the eye line direction is (cos, sin).
      const rise = CONFIG.CLIP_RISE_FACES * m.faceWidth;
      const inset = CONFIG.CLIP_INSET_FACES * m.faceWidth;
      out.x = m.templeX + sinR * rise + cosR * inset;
      out.y = m.templeY - cosR * rise + sinR * inset;
      out.width = (item.widthPerFace ?? CONFIG.CLIP_WIDTH_PER_FACE) * m.faceWidth;
      return true;
    }
    case 'clipRight': {
      // Mirror of the clip: the screen-right cheek, shifted toward the face centre (against the eye line direction).
      const rise = CONFIG.CLIP_RISE_FACES * m.faceWidth;
      const inset = CONFIG.CLIP_INSET_FACES * m.faceWidth;
      out.x = m.templeRX + sinR * rise - cosR * inset;
      out.y = m.templeRY - cosR * rise - sinR * inset;
      out.width = (item.widthPerFace ?? CONFIG.CLIP_WIDTH_PER_FACE) * m.faceWidth;
      return true;
    }
    case 'hat': {
      const rise = CONFIG.HAT_RISE_FACES * m.faceWidth;
      out.x = m.topX + sinR * rise;
      out.y = m.topY - cosR * rise;
      out.width = (item.widthPerFace ?? CONFIG.HAT_WIDTH_PER_FACE) * m.faceWidth;
      return true;
    }
    case 'forehead': {
      const drop = CONFIG.FOREHEAD_DROP_FACES * m.faceWidth;
      out.x = m.topX - sinR * drop;
      out.y = m.topY + cosR * drop;
      out.width = (item.widthPerFace ?? CONFIG.FOREHEAD_WIDTH_PER_FACE) * m.faceWidth;
      return true;
    }
  }
}

/** Fang gate with hysteresis. Strictly above the threshold turns on; below threshold minus margin turns off. */
export function fangGate(jawOpen: number, wasOn: boolean): boolean {
  return jawOpen > CONFIG.FANG_JAW_OPEN || (wasOn && jawOpen >= CONFIG.FANG_JAW_OPEN - CONFIG.FANG_JAW_HYSTERESIS);
}

/** Smoothed state of one item. */
export interface ItemState {
  item: LensItem;
  kind: AccessoryKind;
  /** Smoothed placement. */
  place: Placement;
  /** 0..1, ramps with ACCESSORY_FADE_MS. Draw only when above 0. */
  alpha: number;
  /** True when the item wants to be visible (face present, and for fangs the jaw gate is open). */
  shown: boolean;
  fx: OneEuroFilter;
  fy: OneEuroFilter;
  fw: OneEuroFilter;
  fr: OneEuroAngleFilter;
  primed: boolean;
}

function makeState(item: LensItem, kind: AccessoryKind): ItemState {
  const c = CONFIG;
  return {
    item,
    kind,
    place: createPlacement(),
    alpha: 0,
    shown: false,
    fx: new OneEuroFilter(c.ACCESSORY_MIN_CUTOFF, c.ACCESSORY_BETA, c.ACCESSORY_D_CUTOFF),
    fy: new OneEuroFilter(c.ACCESSORY_MIN_CUTOFF, c.ACCESSORY_BETA, c.ACCESSORY_D_CUTOFF),
    fw: new OneEuroFilter(c.ACCESSORY_MIN_CUTOFF, c.ACCESSORY_BETA, c.ACCESSORY_D_CUTOFF),
    fr: new OneEuroAngleFilter(c.ACCESSORY_MIN_CUTOFF, c.ACCESSORY_BETA, c.ACCESSORY_D_CUTOFF),
    primed: false,
  };
}

/**
 * Smooths placements for the active skin's items. Call `setItems` when the skin changes (allocates), then
 * `update` once per frame (no allocation). Filters reset when the face comes back after a loss, so a piece
 * never glides across the screen from its old position.
 */
export class AccessoryTracker {
  /** States in the order of the items given to `setItems`, unknown kinds removed. */
  readonly states: ItemState[] = [];
  private readonly metrics = createFaceMetrics();
  private readonly raw = createPlacement();
  private lastMs = -1;
  private faceWasLost = true;
  private faceOk = false;

  /** Raw face geometry of the last `update`. Valid only while `hasFace` is true. */
  get faceMetrics(): Readonly<FaceMetrics> {
    return this.metrics;
  }

  /** True when the last `update` found a usable face. */
  get hasFace(): boolean {
    return this.faceOk;
  }

  setItems(items: readonly LensItem[]): void {
    this.states.length = 0;
    for (const item of items) {
      const kind = kindOf(item.id);
      if (kind) this.states.push(makeState(item, kind));
    }
    this.faceWasLost = true;
  }

  /**
   * `face` is the 478 mirrored landmarks or null, `pose` the 33 pose landmarks or null, `w` x `h` the lens canvas.
   * Returns true when a face is being tracked.
   */
  update(face: readonly Landmark[] | null, jawOpen: number, pose: readonly Landmark[] | null, w: number, h: number, nowMs: number): boolean {
    const dt = this.lastMs < 0 ? 0 : clamp(nowMs - this.lastMs, 0, 250);
    this.lastMs = nowMs;
    const step = CONFIG.ACCESSORY_FADE_MS > 0 ? dt / CONFIG.ACCESSORY_FADE_MS : 1;
    const ok = face !== null && computeFaceMetrics(face, w, h, this.metrics);
    this.faceOk = ok;
    if (!ok) {
      for (const s of this.states) {
        s.shown = false;
        s.alpha = Math.max(0, s.alpha - step);
        s.primed = false;
      }
      this.faceWasLost = true;
      return false;
    }
    if (this.faceWasLost) {
      for (const s of this.states) {
        s.fx.reset();
        s.fy.reset();
        s.fw.reset();
        s.fr.reset();
        s.primed = false;
        s.alpha = 0;
      }
      this.faceWasLost = false;
    }
    const shoulder = shoulderWidth(pose, w, h);
    for (const s of this.states) {
      if (!placeItem(s.item, this.metrics, shoulder, this.raw)) continue;
      const p = s.place;
      p.x = s.fx.filter(this.raw.x, nowMs);
      p.y = s.fy.filter(this.raw.y, nowMs);
      p.width = s.fw.filter(this.raw.width, nowMs);
      p.rotation = s.fr.filter(this.raw.rotation, nowMs);
      s.primed = true;
      s.shown = s.kind === 'fangs' ? fangGate(jawOpen, s.shown) : true;
      s.alpha = clamp(s.alpha + (s.shown ? step : -step), 0, 1);
    }
    return true;
  }
}
