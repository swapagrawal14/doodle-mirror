import { describe, expect, it } from 'vitest';
import { OneEuroAngleFilter, OneEuroFilter } from '../../src/util/oneEuro';

describe('OneEuroFilter', () => {
  it('passes the first sample through', () => {
    const f = new OneEuroFilter(1, 0.02);
    expect(f.filter(3.5, 0)).toBe(3.5);
  });

  it('smooths jitter around a steady value', () => {
    const f = new OneEuroFilter(1, 0.02);
    let maxErr = 0;
    f.filter(0, 0);
    for (let i = 1; i < 90; i++) {
      const noisy = i % 2 === 0 ? 0.1 : -0.1;
      const y = f.filter(noisy, i * 33);
      if (i > 30) maxErr = Math.max(maxErr, Math.abs(y));
    }
    expect(maxErr).toBeLessThan(0.05);
  });

  it('follows a step faster with a larger beta', () => {
    const run = (beta: number): number => {
      const f = new OneEuroFilter(1, beta);
      f.filter(0, 0);
      let y = 0;
      for (let i = 1; i <= 5; i++) y = f.filter(10, i * 33);
      return y;
    };
    expect(run(0.5)).toBeGreaterThan(run(0));
  });

  it('converges to a constant input', () => {
    const f = new OneEuroFilter(1, 0.02);
    f.filter(0, 0);
    let y = 0;
    for (let i = 1; i < 200; i++) y = f.filter(5, i * 33);
    expect(y).toBeCloseTo(5, 3);
  });

  it('reset makes the next sample pass through', () => {
    const f = new OneEuroFilter();
    f.filter(0, 0);
    f.filter(1, 33);
    f.reset();
    expect(f.filter(7, 66)).toBe(7);
  });

  it('ignores non-advancing timestamps', () => {
    const f = new OneEuroFilter();
    f.filter(1, 100);
    expect(f.filter(50, 100)).toBe(1);
  });

  it('uses time, not frame count: a longer gap moves further', () => {
    const a = new OneEuroFilter();
    const b = new OneEuroFilter();
    a.filter(0, 0);
    b.filter(0, 0);
    expect(b.filter(1, 500)).toBeGreaterThan(a.filter(1, 33));
  });
});

describe('OneEuroAngleFilter', () => {
  it('takes the short way across the +/-PI seam', () => {
    const f = new OneEuroAngleFilter(1, 0.02);
    f.filter(Math.PI - 0.05, 0);
    const y = f.filter(-Math.PI + 0.05, 33);
    expect(Math.cos(y)).toBeLessThan(-0.99);
  });
});
