// Hand drawn ink strokes from the face mesh: jaw, eyes, eyebrows, nose and lips. Pure geometry plus a filter bank, no DOM.
// The strokes are drawn with Canvas2D (render/face-ink-draw.ts) so the face reads as drawn even when the shader's edge
// detection fails in bad light.
import { CONFIG } from '../config';
import { OneEuroFilter } from '../util/oneEuro';
import { wobbleFrame, wobbleOffset, wobbleSeed } from '../render/lens-math';
import type { Landmark } from '../tracking/types';

export type StrokeKind = 'jaw' | 'brow' | 'eye' | 'nose' | 'lip';

export interface StrokeDef {
  id: string;
  kind: StrokeKind;
  /** MediaPipe face mesh indices (all under 478). */
  indices: readonly number[];
}

export const FACE_STROKES: readonly StrokeDef[] = [
  { id: 'jaw', kind: 'jaw', indices: [234, 93, 132, 58, 172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397, 288, 361, 323, 454] },
  { id: 'eyeRight', kind: 'eye', indices: [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246, 33] },
  { id: 'eyeLeft', kind: 'eye', indices: [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466, 263] },
  { id: 'browRight', kind: 'brow', indices: [46, 53, 52, 65, 55] },
  { id: 'browLeft', kind: 'brow', indices: [276, 283, 282, 295, 285] },
  { id: 'noseBridge', kind: 'nose', indices: [168, 6, 197, 195, 5, 4, 1] },
  { id: 'noseBase', kind: 'nose', indices: [129, 98, 97, 2, 326, 327, 358] },
  { id: 'lipUpper', kind: 'lip', indices: [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291] },
  { id: 'lipLower', kind: 'lip', indices: [291, 375, 321, 405, 314, 17, 84, 181, 91, 146, 61] },
  { id: 'mouthCentre', kind: 'lip', indices: [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308] },
];

export const FACE_INK_POINTS = FACE_STROKES.reduce((n, s) => n + s.indices.length, 0);

/** Width of a stroke kind as a multiple of the lens ink width. */
export function strokeWidthMul(kind: StrokeKind): number {
  switch (kind) {
    case 'jaw':
      return CONFIG.FACE_INK_JAW_WIDTH;
    case 'brow':
      return CONFIG.FACE_INK_BROW_WIDTH;
    case 'eye':
      return CONFIG.FACE_INK_EYE_WIDTH;
    case 'nose':
      return CONFIG.FACE_INK_NOSE_WIDTH;
    default:
      return CONFIG.FACE_INK_LIP_WIDTH;
  }
}

/**
 * Writes the stroke points (x, y pairs in canvas pixels, strokes concatenated in FACE_STROKES order) for normalised,
 * mirrored landmarks. Returns false (and writes nothing) when the landmark list is too short.
 */
export function strokePoints(landmarks: readonly Landmark[], w: number, h: number, out: Float32Array): boolean {
  if (landmarks.length < 478 || out.length < FACE_INK_POINTS * 2) return false;
  let k = 0;
  for (const s of FACE_STROKES) {
    for (const i of s.indices) {
      out[k++] = landmarks[i].x * w;
      out[k++] = landmarks[i].y * h;
    }
  }
  return true;
}

/**
 * Filtered, wobbled stroke points. All buffers and filters are allocated once; `update` allocates nothing.
 * The output holds x, y pairs in canvas pixels in the order of `strokePoints`.
 */
export class FaceInk {
  readonly points = new Float32Array(FACE_INK_POINTS * 2);
  private readonly raw = new Float32Array(FACE_INK_POINTS * 2);
  /** Filtered points before the wobble, in canvas pixels. Only changes when a new detection is passed in. */
  private readonly smooth = new Float32Array(FACE_INK_POINTS * 2);
  private sizeW = 0;
  private sizeH = 0;
  private readonly filters: OneEuroFilter[] = [];
  private readonly off: [number, number] = [0, 0];
  /** True while the points follow a face. */
  active = false;

  constructor() {
    for (let i = 0; i < FACE_INK_POINTS * 2; i++) {
      this.filters.push(new OneEuroFilter(CONFIG.FACE_INK_MIN_CUTOFF, CONFIG.FACE_INK_BETA, 1));
    }
  }

  /** Forgets the filter state: the next face starts exactly on its landmarks without gliding. */
  reset(): void {
    for (const f of this.filters) f.reset();
    this.active = false;
  }

  /**
   * Updates the points. `landmarks` null (face lost) resets the filters and returns false; the last points stay for the
   * fade out. `wobblePx` is the boil displacement in canvas pixels. `fresh` is true when the landmarks come from a new
   * detection: only then the filters run, so they never see repeated samples between detections. The boil still moves
   * every call.
   */
  update(landmarks: readonly Landmark[] | null, w: number, h: number, nowMs: number, wobblePx: number, fresh = true): boolean {
    if (!landmarks || !strokePoints(landmarks, w, h, this.raw)) {
      if (this.active) this.reset();
      return false;
    }
    const wasActive = this.active;
    this.active = true;
    if (fresh || !wasActive || w !== this.sizeW || h !== this.sizeH) {
      this.sizeW = w;
      this.sizeH = h;
      for (let i = 0; i < FACE_INK_POINTS * 2; i++) this.smooth[i] = this.filters[i].filter(this.raw[i], nowMs);
    }
    const seed = wobbleSeed(wobbleFrame(nowMs, CONFIG.LENS_WOBBLE_HZ));
    const aspect = w / h;
    for (let i = 0; i < FACE_INK_POINTS; i++) {
      const x = this.smooth[2 * i];
      const y = this.smooth[2 * i + 1];
      wobbleOffset(x / w, y / h, aspect, seed, wobblePx, this.off);
      this.points[2 * i] = x + this.off[0];
      this.points[2 * i + 1] = y + this.off[1];
    }
    return true;
  }
}
