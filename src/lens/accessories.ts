import { CONFIG } from '../config';
import type { Landmark } from '../tracking/types';
import { OneEuroAngleFilter, OneEuroFilter } from '../util/oneEuro';
import { clamp } from '../util/math';
import { stepFade } from '../util/fade';
import { switchFade, switchPop } from '../util/switchFade';
import { MatrixFilter } from './matrix-filter';
import { clampEuler, createEuler, eulerFromLandmarks, eulerFromMatrix, mirrorEuler } from './head-pose';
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

/** Inner (82, 13, 312) and outer (37, 0, 267) upper lip landmarks the fangs hang from. */
const LIP_INNER = [82, 13, 312] as const;
const LIP_OUTER = [37, 0, 267] as const;

/** Pose landmark indices for the shoulders. */
export const SHOULDER_LEFT = 11;
export const SHOULDER_RIGHT = 12;
export const HIP_LEFT = 23;
export const HIP_RIGHT = 24;

export type AccessoryKind = 'fangs' | 'collar' | 'hood' | 'clip' | 'clipRight' | 'hat' | 'forehead' | 'torso';

/** Kinds that size or place themselves from pose landmarks (shoulders 11, 12 and hips 23, 24): the collar and the ribcage. */
export function needsBodyAnchors(kind: AccessoryKind): boolean {
  return kind === 'collar' || kind === 'torso';
}

/** Pieces that sit on the top of the head. */
const HAT_IDS: readonly string[] = ['witch_hat', 'pumpkin_stem', 'devil_horns'];

/** Item id to placement rule. Unknown ids return null (they are not drawn). */
export function kindOf(id: string): AccessoryKind | null {
  if (id === 'fangs') return 'fangs';
  if (id === 'vampire_collar') return 'collar';
  if (id === 'skeleton_ribcage') return 'torso';
  if (id === 'ghost_hood' || id === 'mummy_wrap' || id === 'pumpkin_face') return 'hood';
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
  /** Fang anchor: upper lip landmarks, centred between the mouth corners, and the roll of the mouth corner line. */
  fangX: number;
  fangY: number;
  fangRoll: number;
  /** Raw head yaw and pitch in radians (see head-pose.ts for the sign convention). Landmark estimate until `update` overrides it. */
  yaw: number;
  pitch: number;
}

const scratchEuler = createEuler();

export function createFaceMetrics(): FaceMetrics {
  return {
    faceWidth: 0, roll: 0, ovalX: 0, ovalY: 0, ovalH: 0, mouthWidth: 0, lipX: 0, lipY: 0, chinX: 0, chinY: 0, templeX: 0, templeY: 0, templeRX: 0, templeRY: 0, topX: 0, topY: 0, fangX: 0, fangY: 0, fangRoll: 0, yaw: 0, pitch: 0,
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

  // Fangs: height from the weighted upper lip landmarks, x centred between the mouth corners, roll from the corner line.
  const ma = lm[LM.mouthA];
  const mb = lm[LM.mouthB];
  let lx = 0;
  let ly = 0;
  for (const i of LIP_INNER) ly += lm[i].y * CONFIG.FANG_LIP_INNER;
  for (const i of LIP_OUTER) ly += lm[i].y * CONFIG.FANG_LIP_OUTER;
  for (const i of LIP_INNER) lx += lm[i].x * CONFIG.FANG_LIP_INNER;
  for (const i of LIP_OUTER) lx += lm[i].x * CONFIG.FANG_LIP_OUTER;
  const wsum = (CONFIG.FANG_LIP_INNER + CONFIG.FANG_LIP_OUTER) * 3;
  lx /= wsum;
  ly /= wsum;
  const cx = (ma.x + mb.x) / 2;
  const cy = (ma.y + mb.y) / 2;
  // Project the lip mean onto the line perpendicular to the corner line through the corner midpoint: x follows the mouth
  // centre, y follows the lip. For a level mouth this is (cx, ly).
  const mLeft = ma.x <= mb.x ? ma : mb;
  const mRight = ma.x <= mb.x ? mb : ma;
  out.fangRoll = Math.atan2((mRight.y - mLeft.y) * h, (mRight.x - mLeft.x) * w);
  const sr = Math.sin(out.fangRoll);
  const cr = Math.cos(out.fangRoll);
  const dxp = (lx - cx) * w;
  const dyp = (ly - cy) * h;
  const down = -sr * dxp + cr * dyp; // lip offset below the corner line
  out.fangX = cx * w - sr * down;
  out.fangY = cy * h + cr * down;

  if (!eulerFromLandmarks(lm, w, h, scratchEuler)) {
    scratchEuler.yaw = 0;
    scratchEuler.pitch = 0;
  }
  clampEuler(scratchEuler);
  out.yaw = scratchEuler.yaw;
  out.pitch = scratchEuler.pitch;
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

/** Torso geometry in lens pixels: shoulder line centre, the spine axis down to the hip line, and the shoulder width. */
export interface TorsoFrame {
  x: number;
  y: number;
  /** Shoulder width. */
  width: number;
  /** Shoulder centre to hip centre distance. */
  length: number;
  /** Clockwise rotation of the spine axis from straight down, radians. */
  rotation: number;
  /** True when both hips were tracked, false when the hips are estimated from the shoulders. */
  hips: boolean;
}

export function createTorsoFrame(): TorsoFrame {
  return { x: 0, y: 0, width: 0, length: 0, rotation: 0, hips: false };
}

/**
 * Fills `out` from the mirrored pose landmarks. Needs both shoulders; uses both hips when they are visible and below the
 * shoulders, else estimates the hip line from the shoulder width. Returns false without usable shoulders.
 */
export function torsoFrame(pose: readonly Landmark[] | null, w: number, h: number, out: TorsoFrame, minVisibility: number = CONFIG.RIG_VISIBILITY_MIN): boolean {
  const sw = shoulderWidth(pose, w, h, minVisibility);
  if (!pose || sw === null) return false;
  const a = pose[SHOULDER_LEFT];
  const b = pose[SHOULDER_RIGHT];
  const sx = ((a.x + b.x) / 2) * w;
  const sy = ((a.y + b.y) / 2) * h;
  out.x = sx;
  out.y = sy;
  out.width = sw;
  const ha = pose[HIP_LEFT];
  const hb = pose[HIP_RIGHT];
  if (ha && hb && ha.visibility >= minVisibility && hb.visibility >= minVisibility) {
    const dx = ((ha.x + hb.x) / 2) * w - sx;
    const dy = ((ha.y + hb.y) / 2) * h - sy;
    const len = Math.hypot(dx, dy);
    if (dy > 0 && len > sw * 0.5) {
      out.length = len;
      out.rotation = Math.atan2(-dx, dy);
      out.hips = true;
      return true;
    }
  }
  // Shoulders only: the spine is perpendicular to the shoulder line, pointing down on screen.
  let ux = (b.x - a.x) * w;
  let uy = (b.y - a.y) * h;
  if (ux < 0) {
    ux = -ux;
    uy = -uy;
  }
  out.length = sw * CONFIG.TORSO_LENGTH_PER_SHOULDER;
  out.rotation = Math.atan2(uy, ux);
  out.hips = false;
  return true;
}

/** Where and how to draw one item. `width` is the drawn image width in lens pixels. */
export interface Placement {
  /** Lens pixel position of the item's anchor point. */
  x: number;
  y: number;
  width: number;
  /** Radians, clockwise on screen. */
  rotation: number;
  /** Head yaw and pitch for the perspective slices, already weighted per kind (0 = flat). */
  yaw: number;
  pitch: number;
  /** Drawn height from the anchor down to the image bottom, in lens pixels. 0 keeps the aspect ratio (all but the torso). */
  height: number;
}

export function createPlacement(): Placement {
  return { x: 0, y: 0, width: 0, rotation: 0, yaw: 0, pitch: 0, height: 0 };
}

/**
 * Raw (unsmoothed) placement of one item. `shoulder` is the shoulder width in lens px or null.
 * Returns false when the kind is unknown.
 */
export function placeItem(item: LensItem, m: FaceMetrics, shoulder: number | null, out: Placement, torso: TorsoFrame | null = null): boolean {
  const kind = kindOf(item.id);
  if (!kind) return false;
  const sinR = Math.sin(m.roll);
  const cosR = Math.cos(m.roll);
  out.rotation = m.roll;
  const wgt = CONFIG.YAW_WEIGHT[kind] ?? 1;
  out.yaw = m.yaw * wgt;
  out.pitch = m.pitch * wgt;
  out.height = 0;
  switch (kind) {
    case 'fangs':
      out.x = m.fangX;
      out.y = m.fangY;
      out.rotation = m.fangRoll;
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
    case 'torso': {
      // Anchor on the shoulder line centre, bottom edge on the hip line. Without shoulders: estimate from the face.
      const sw = torso ? torso.width : CONFIG.TORSO_SHOULDER_PER_FACE * m.faceWidth;
      const len = torso ? torso.length : sw * CONFIG.TORSO_LENGTH_PER_SHOULDER;
      if (torso) {
        out.x = torso.x;
        out.y = torso.y;
        out.rotation = torso.rotation;
      } else {
        const drop = CONFIG.TORSO_DROP_FACES * m.faceWidth;
        out.x = m.chinX - sinR * drop;
        out.y = m.chinY + cosR * drop;
      }
      out.width = CONFIG.TORSO_WIDTH_PER_SHOULDER * sw;
      out.height = len;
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
      // The hat also slides along the eye line with yaw so it sits on the turning skull.
      const shift = CONFIG.HAT_YAW_SHIFT_FACES * m.faceWidth * Math.sin(m.yaw);
      out.x = m.topX + sinR * rise + cosR * shift;
      out.y = m.topY - cosR * rise + sinR * shift;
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
  fyaw: OneEuroFilter;
  fpitch: OneEuroFilter;
  primed: boolean;
  /** Costume switch fade (0..1) and pop scale, shared by all items. Draw with alpha * fade and width * pop. */
  fade: number;
  pop: number;
  fh: OneEuroFilter;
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
    fyaw: new OneEuroFilter(c.HEAD_MIN_CUTOFF, c.HEAD_BETA, c.ACCESSORY_D_CUTOFF),
    fpitch: new OneEuroFilter(c.HEAD_MIN_CUTOFF, c.HEAD_BETA, c.ACCESSORY_D_CUTOFF),
    primed: false,
    fade: 1,
    pop: 1,
    fh: new OneEuroFilter(c.ACCESSORY_MIN_CUTOFF, c.ACCESSORY_BETA, c.ACCESSORY_D_CUTOFF),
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
  private lostForMs = 0;
  private readonly euler = createEuler();
  private readonly matrixFilter = new MatrixFilter();
  private readonly filtered = new Float32Array(16);
  private matrixOk = false;
  private readonly torso = createTorsoFrame();
  /** Time the current item set was chosen (ms), or -1 until the next update. */
  private switchStartMs = -1;

  /** Raw face geometry of the last `update`. Valid only while `hasFace` is true. */
  get faceMetrics(): Readonly<FaceMetrics> {
    return this.metrics;
  }

  /** True when the last `update` found a usable face. */
  get hasFace(): boolean {
    return this.faceOk;
  }

  /** The One Euro filtered face matrix of the last `update` (column major, unmirrored). Valid while `hasMatrix` is true. */
  get headMatrix(): Float32Array {
    return this.filtered;
  }

  /** True when the last `update` had a face matrix, so yaw and pitch come from the filtered matrix, else the landmarks. */
  get hasMatrix(): boolean {
    return this.matrixOk;
  }

  setItems(items: readonly LensItem[]): void {
    this.states.length = 0;
    for (const item of items) {
      const kind = kindOf(item.id);
      if (kind) this.states.push(makeState(item, kind));
    }
    this.faceWasLost = true;
    this.switchStartMs = -1;
  }

  /**
   * `face` is the 478 mirrored landmarks or null, `pose` the 33 pose landmarks or null, `w` x `h` the lens canvas.
   * `matrix` is the facial transformation matrix (4x4 column major, unmirrored camera space) or null; `mirror` says
   * whether the tracker mirrors landmarks (front camera), so yaw and roll of the matrix flip sign to match them.
   * Without a matrix yaw and pitch come from the landmarks.
   * Returns true when a face is being tracked.
   */
  update(
    face: readonly Landmark[] | null,
    jawOpen: number,
    pose: readonly Landmark[] | null,
    w: number,
    h: number,
    nowMs: number,
    matrix: ArrayLike<number> | null = null,
    mirror = true,
  ): boolean {
    const dt = this.lastMs < 0 ? 0 : clamp(nowMs - this.lastMs, 0, 250);
    this.lastMs = nowMs;
    const step = CONFIG.ACCESSORY_FADE_MS > 0 ? dt / CONFIG.ACCESSORY_FADE_MS : 1;
    if (this.switchStartMs < 0) this.switchStartMs = nowMs;
    const st = CONFIG.SWITCH_FADE_MS > 0 ? (nowMs - this.switchStartMs) / CONFIG.SWITCH_FADE_MS : 1;
    const fade = switchFade(st);
    const pop = switchPop(st, CONFIG.SWITCH_POP_FROM);
    for (const s of this.states) {
      s.fade = fade;
      s.pop = pop;
    }
    const ok = face !== null && computeFaceMetrics(face, w, h, this.metrics);
    this.faceOk = ok;
    if (!ok) {
      // Hold the last placement for ACCESSORY_LOST_HOLD_MS, then fade out over ACCESSORY_LOST_FADE_MS.
      if (!this.faceWasLost) this.lostForMs = 0;
      else this.lostForMs += dt;
      const fading = this.lostForMs > CONFIG.ACCESSORY_LOST_HOLD_MS;
      for (const s of this.states) {
        if (fading) {
          s.alpha = stepFade(s.alpha, 0, dt, CONFIG.ACCESSORY_LOST_FADE_MS);
          if (s.alpha <= 0) s.primed = false;
        }
        if (s.alpha <= 0) s.shown = false;
      }
      this.faceWasLost = true;
      this.matrixOk = false;
      return false;
    }
    if (this.faceWasLost) {
      // Face (back) after a loss: snap to the new place (filters reset), no glide from the old one.
      for (const s of this.states) {
        s.fx.reset();
        s.fy.reset();
        s.fw.reset();
        s.fr.reset();
        s.fyaw.reset();
        s.fpitch.reset();
        s.fh.reset();
        if (s.alpha <= 0) s.primed = false;
      }
      this.matrixFilter.reset();
      this.faceWasLost = false;
      this.lostForMs = 0;
    }
    this.matrixOk = matrix !== null && this.matrixFilter.filter(matrix, nowMs, this.filtered);
    if (this.matrixOk && eulerFromMatrix(this.filtered, this.euler)) {
      mirrorEuler(this.euler, mirror);
      clampEuler(this.euler);
      this.metrics.yaw = this.euler.yaw;
      this.metrics.pitch = this.euler.pitch;
    }
    const shoulder = shoulderWidth(pose, w, h);
    const torso = torsoFrame(pose, w, h, this.torso) ? this.torso : null;
    for (const s of this.states) {
      if (!placeItem(s.item, this.metrics, shoulder, this.raw, torso)) continue;
      const p = s.place;
      p.x = s.fx.filter(this.raw.x, nowMs);
      p.y = s.fy.filter(this.raw.y, nowMs);
      p.width = s.fw.filter(this.raw.width, nowMs);
      p.rotation = s.fr.filter(this.raw.rotation, nowMs);
      p.yaw = s.fyaw.filter(this.raw.yaw, nowMs);
      p.pitch = s.fpitch.filter(this.raw.pitch, nowMs);
      p.height = this.raw.height > 0 ? s.fh.filter(this.raw.height, nowMs) : 0;
      s.primed = true;
      s.shown = s.kind === 'fangs' ? fangGate(jawOpen, s.shown) : true;
      s.alpha = clamp(s.alpha + (s.shown ? step : -step), 0, 1);
    }
    return true;
  }
}
