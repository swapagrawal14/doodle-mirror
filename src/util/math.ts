export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Interpolates between two angles in radians along the shortest arc. Result is wrapped to (-PI, PI]. */
export function lerpAngle(a: number, b: number, t: number): number {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  const r = a + d * t;
  return Math.atan2(Math.sin(r), Math.cos(r));
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** 0 below edge0, 1 above edge1, smooth between. Works for edge0 > edge1 (falling ramp). */
export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Exponential moving average. alpha=1 returns the new value. */
export function ema(prev: number, next: number, alpha: number): number {
  return prev + (next - prev) * alpha;
}

/** Small seeded PRNG (mulberry32). Returns a function giving floats in [0, 1). */
export function createPrng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
