import { describe, expect, it } from 'vitest';
import { FistHold, isFist } from '../../src/air/fist';
import { fistHand, openHand } from './helpers';

describe('isFist', () => {
  it('is false for an open hand and true for a curled one', () => {
    expect(isFist(openHand(), 1)).toBe(false);
    expect(isFist(fistHand(), 1)).toBe(true);
  });
});

describe('FistHold', () => {
  it('fires once after the hold time', () => {
    const f = new FistHold(1000);
    expect(f.update(true, 0)).toBe(false);
    expect(f.update(true, 999)).toBe(false);
    expect(f.update(true, 1000)).toBe(true);
    expect(f.update(true, 1500)).toBe(false);
  });
  it('resets when the fist opens and can fire again', () => {
    const f = new FistHold(1000);
    f.update(true, 0);
    f.update(false, 500);
    expect(f.update(true, 600)).toBe(false);
    expect(f.update(true, 1599)).toBe(false);
    expect(f.update(true, 1600)).toBe(true);
    f.update(false, 1700);
    f.update(true, 1800);
    expect(f.update(true, 2800)).toBe(true);
  });
  it('reports progress', () => {
    const f = new FistHold(1000);
    f.update(true, 100);
    expect(f.progress(600)).toBeCloseTo(0.5);
    expect(f.progress(5000)).toBe(1);
  });
});
