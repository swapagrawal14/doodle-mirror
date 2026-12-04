import { clamp } from '../util/math';

/*
 * How the face paint is blended with the camera face so skin texture, shading and freckles show through.
 * Pure and DOM-free. renderPaint's output is composited by Canvas2D with the operations below. The per channel
 * formulas are mirrored here so they can be unit tested (Canvas2D "multiply" and "soft-light" follow the W3C
 * compositing spec, which these match).
 */

export type PaintBlendMode = 'multiply' | 'soft-light';

/** Multiply: backdrop times source. Never lighter than the backdrop. All values 0 to 1. */
export function multiplyChannel(backdrop: number, source: number): number {
  return backdrop * source;
}

/** W3C soft light for one channel. All values 0 to 1. A mid grey (0.5) source leaves the backdrop unchanged. */
export function softLightChannel(backdrop: number, source: number): number {
  const cb = clamp(backdrop, 0, 1);
  const cs = clamp(source, 0, 1);
  if (cs <= 0.5) return cb - (1 - 2 * cs) * cb * (1 - cb);
  const d = cb <= 0.25 ? ((16 * cb - 12) * cb + 4) * cb : Math.sqrt(cb);
  return cb + (2 * cs - 1) * (d - cb);
}

/** Blends one channel with the paint alpha: the backdrop where the paint is clear, the blend where it is solid. */
export function blendChannel(mode: PaintBlendMode, backdrop: number, source: number, alpha: number): number {
  const b = mode === 'multiply' ? multiplyChannel(backdrop, source) : softLightChannel(backdrop, source);
  const a = clamp(alpha, 0, 1);
  return backdrop * (1 - a) + b * a;
}

export interface PaintPass {
  /** Canvas2D globalCompositeOperation. */
  op: 'source-over' | PaintBlendMode;
  /** Canvas2D globalAlpha. */
  alpha: number;
}

/**
 * The draw passes for one paint frame at slider `opacity` (0 to 1). First a blended pass, so the skin shows
 * through, then a weaker normal pass (`solid` of the opacity) so light paint colours and dark ink keep their
 * strength on any skin tone. Passes with no alpha are left out.
 */
export function paintPasses(opacity: number, mode: PaintBlendMode, solid: number): PaintPass[] {
  const o = clamp(opacity, 0, 1);
  const s = clamp(solid, 0, 1);
  const out: PaintPass[] = [];
  if (o > 0) out.push({ op: mode, alpha: o });
  if (o * s > 0) out.push({ op: 'source-over', alpha: o * s });
  return out;
}
