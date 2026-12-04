// Per costume colour grade for the Clean look. Pure; the shader mirrors applyLut with the same three vectors, so no
// LUT texture is needed. A grade is lift (added), gain (multiplied) and gamma (per channel) in that order.
import { CONFIG } from '../config';
import { switchFade } from '../util/switchFade';

export interface Lut {
  lift: readonly [number, number, number];
  gamma: readonly [number, number, number];
  gain: readonly [number, number, number];
}

export const NEUTRAL_LUT: Lut = { lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1] };

/** Costume or skin id to its grade. Anything not listed (default, skeleton, mummy, devil, ...) is neutral. */
export const COSTUME_LUTS: Readonly<Record<string, Lut>> = {
  vampire: { lift: [0.02, 0, 0.018], gamma: [0.94, 1.04, 1], gain: [1.16, 0.92, 1] }, // cool red
  ghost: { lift: [0, 0.01, 0.035], gamma: [1.02, 1, 0.94], gain: [0.93, 0.99, 1.12] }, // cool blue
  witch: { lift: [0.022, 0, 0.032], gamma: [1, 1.04, 0.96], gain: [1.04, 0.92, 1.1] }, // purple
  pumpkin: { lift: [0.025, 0.01, 0], gamma: [0.96, 1, 1.04], gain: [1.1, 1, 0.86] }, // warm orange
};

/** The grade for a costume id. Always returns the shared table object, never allocates. */
export function selectLut(costumeId: string | null | undefined): Lut {
  return (costumeId && Object.prototype.hasOwnProperty.call(COSTUME_LUTS, costumeId) ? COSTUME_LUTS[costumeId] : null) ?? NEUTRAL_LUT;
}

/** Name of the grade `selectLut` returns, for the debug badge: the costume id, or "neutral". */
export function lutId(costumeId: string | null | undefined): string {
  return selectLut(costumeId) === NEUTRAL_LUT ? 'neutral' : (costumeId as string);
}

const c01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Grades one channel value in 0..1. Mirrors `grade` in the shader. */
function gradeChannel(v: number, lift: number, gamma: number, gain: number): number {
  return Math.pow(c01(v * gain + lift), 1 / gamma);
}

/** Applies a grade to a colour, mixed in by `strength` (0 untouched, 1 full). */
export function applyLut(rgb: readonly [number, number, number], lut: Lut, strength: number = CONFIG.CLEAN_LUT_STRENGTH): [number, number, number] {
  const k = c01(strength);
  const out: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < 3; i++) out[i] = rgb[i] + (gradeChannel(rgb[i], lut.lift[i], lut.gamma[i], lut.gain[i]) - rgb[i]) * k;
  return out;
}

/**
 * Cross fades the grade on a costume switch over `CONFIG.SWITCH_FADE_MS` (the same timing and curve as the accessories).
 * `set` starts a fade from whatever is showing now, `update` writes the blended vectors into `out` and allocates nothing.
 */
export class LutFader {
  private readonly from = { lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1] };
  private to: Lut = NEUTRAL_LUT;
  private startMs = -1;

  constructor(initial: Lut = NEUTRAL_LUT) {
    this.to = initial;
    this.copyTo(this.from, initial);
  }

  private copyTo(dst: { lift: number[]; gamma: number[]; gain: number[] }, src: Lut): void {
    for (let i = 0; i < 3; i++) {
      dst.lift[i] = src.lift[i];
      dst.gamma[i] = src.gamma[i];
      dst.gain[i] = src.gain[i];
    }
  }

  private t(nowMs: number): number {
    return CONFIG.SWITCH_FADE_MS > 0 && this.startMs >= 0 ? switchFade((nowMs - this.startMs) / CONFIG.SWITCH_FADE_MS) : 1;
  }

  /** Fades to the grade of `costumeId`. Setting the grade already targeted does nothing. */
  set(costumeId: string | null | undefined, nowMs: number): void {
    const next = selectLut(costumeId);
    if (next === this.to) return;
    const t = this.t(nowMs);
    for (let i = 0; i < 3; i++) {
      this.from.lift[i] += (this.to.lift[i] - this.from.lift[i]) * t;
      this.from.gamma[i] += (this.to.gamma[i] - this.from.gamma[i]) * t;
      this.from.gain[i] += (this.to.gain[i] - this.from.gain[i]) * t;
    }
    this.to = next;
    this.startMs = nowMs;
  }

  /** Blended grade at `nowMs`, written into `out`. */
  update(nowMs: number, out: { lift: number[]; gamma: number[]; gain: number[] }): void {
    const t = this.t(nowMs);
    for (let i = 0; i < 3; i++) {
      out.lift[i] = this.from.lift[i] + (this.to.lift[i] - this.from.lift[i]) * t;
      out.gamma[i] = this.from.gamma[i] + (this.to.gamma[i] - this.from.gamma[i]) * t;
      out.gain[i] = this.from.gain[i] + (this.to.gain[i] - this.from.gain[i]) * t;
    }
  }
}
