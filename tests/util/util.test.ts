import { describe, expect, it } from 'vitest';
import { easeInOutCubic, easeOutBack } from '../../src/util/easing';
import { clamp, createPrng, ema, lerp, lerpAngle, smoothstep } from '../../src/util/math';

describe('easing', () => {
  it('easeOutBack hits endpoints and overshoots', () => {
    expect(easeOutBack(0)).toBeCloseTo(0);
    expect(easeOutBack(1)).toBeCloseTo(1);
    expect(Math.max(...[0.5, 0.6, 0.7, 0.8].map((t) => easeOutBack(t)))).toBeGreaterThan(1);
  });
  it('easeInOutCubic hits endpoints, midpoint and is monotonic', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5);
    let prev = -1;
    for (let i = 0; i <= 20; i++) {
      const v = easeInOutCubic(i / 20);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
  });
});

describe('math', () => {
  it('lerp and clamp', () => {
    expect(lerp(10, 20, 0.5)).toBe(15);
    expect(clamp(5, 0, 1)).toBe(1);
    expect(clamp(-5, 0, 1)).toBe(0);
  });
  it('smoothstep rises and falls', () => {
    expect(smoothstep(0, 1, -1)).toBe(0);
    expect(smoothstep(0, 1, 2)).toBe(1);
    expect(smoothstep(0, 1, 0.5)).toBeCloseTo(0.5);
    expect(smoothstep(1, 0, 0)).toBe(1);
    expect(smoothstep(1, 0, 1)).toBe(0);
  });
  it('ema moves toward the target', () => {
    expect(ema(0, 10, 0.5)).toBe(5);
    expect(ema(3, 10, 1)).toBe(10);
  });
  it('prng is deterministic per seed and in range', () => {
    const a = createPrng(42);
    const b = createPrng(42);
    const c = createPrng(43);
    const seqA = Array.from({ length: 5 }, a);
    expect(Array.from({ length: 5 }, b)).toEqual(seqA);
    expect(Array.from({ length: 5 }, c)).not.toEqual(seqA);
    for (const v of seqA) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('lerpAngle', () => {
  it('takes the shortest arc across +-PI', () => {
    const mid = lerpAngle(3.0, -3.0, 0.5);
    expect(Math.abs(Math.abs(mid) - Math.PI)).toBeLessThan(1e-9);
    expect(lerpAngle(3.0, -3.0, 0.25)).toBeGreaterThan(3.0);
  });
  it('hits the endpoints and eases toward 0 the short way', () => {
    expect(lerpAngle(0, 2, 0)).toBeCloseTo(0, 9);
    expect(lerpAngle(0, 2, 1)).toBeCloseTo(2, 9);
    expect(lerpAngle(0, -2, 0.5)).toBeCloseTo(-1, 9);
  });
});
