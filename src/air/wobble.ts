import { CONFIG } from '../config';

/** Deterministic hash of two integers to [0, 1). */
function hash(a: number, b: number): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/**
 * Hand-drawn wobble for a point at arc length `s` along a stroke (fraction of frame height). Value noise sampled
 * on a lattice of CONFIG.AIR_WOBBLE_WAVELENGTH, so it is smooth, the same every frame and zero-mean.
 * Returns an offset in fractions of the frame height.
 */
export function wobbleOffset(seed: number, s: number, out: { dx: number; dy: number }): void {
  const t = s / CONFIG.AIR_WOBBLE_WAVELENGTH;
  const i = Math.floor(t);
  const f = t - i;
  const k = f * f * (3 - 2 * f);
  const nx = (hash(seed, i) * (1 - k) + hash(seed, i + 1) * k) * 2 - 1;
  const ny = (hash(seed + 7919, i) * (1 - k) + hash(seed + 7919, i + 1) * k) * 2 - 1;
  out.dx = nx * CONFIG.AIR_WOBBLE_AMP;
  out.dy = ny * CONFIG.AIR_WOBBLE_AMP;
}
