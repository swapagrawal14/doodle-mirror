import { describe, expect, it } from 'vitest';
import { crossfadeWindow, distortionCurve, impulseResponse, sawtoothRamp } from '../../src/audio/curves';

describe('distortionCurve', () => {
  it('is linear at drive 0', () => {
    const c = distortionCurve(0, 5);
    expect(Array.from(c)).toEqual([-1, -0.5, 0, 0.5, 1]);
  });
  it('is odd, monotonic, ends at +-1 and bends harder with more drive', () => {
    const c = distortionCurve(10, 101);
    expect(c[0]).toBeCloseTo(-1, 6);
    expect(c[100]).toBeCloseTo(1, 6);
    expect(c[50]).toBeCloseTo(0, 6);
    for (let i = 1; i < 101; i++) expect(c[i]).toBeGreaterThanOrEqual(c[i - 1]);
    expect(c[60]).toBeGreaterThan(c[55]);
    expect(c[75]).toBeGreaterThan(distortionCurve(1, 101)[75]);
    expect(c[75]).toBeGreaterThan(0.99);
  });
});

describe('impulseResponse', () => {
  it('has the requested length and fades out', () => {
    let seed = 1;
    const rand = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const ir = impulseResponse(1000, 0.5, 3, rand);
    expect(ir.length).toBe(500);
    const energy = (a: number, b: number): number => Array.from(ir.slice(a, b)).reduce((s, x) => s + x * x, 0);
    expect(energy(0, 100)).toBeGreaterThan(energy(400, 500) * 20);
    expect(Math.max(...Array.from(ir).map(Math.abs))).toBeLessThanOrEqual(1);
  });
  it('is deterministic for a given rand', () => {
    expect(Array.from(impulseResponse(100, 0.1, 2, () => 0.75))).toEqual(Array.from(impulseResponse(100, 0.1, 2, () => 0.75)));
  });
});

describe('pitch shifter tables', () => {
  it('builds rising and falling ramps', () => {
    const up = sawtoothRamp(4, true);
    const down = sawtoothRamp(4, false);
    expect(Array.from(up)).toEqual([0, 0.25, 0.5, 0.75]);
    expect(Array.from(down)).toEqual([1, 0.75, 0.5, 0.25]);
  });
  it('crossfades at equal power with a half cycle offset', () => {
    const n = 64;
    const w = crossfadeWindow(n);
    expect(w[0]).toBe(0);
    for (let i = 0; i < n; i++) {
      const a = w[i];
      const b = w[(i + n / 2) % n];
      expect(a * a + b * b).toBeCloseTo(1, 6);
    }
  });
});
