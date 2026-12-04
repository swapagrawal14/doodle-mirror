import { describe, expect, it } from 'vitest';
import { stepFade } from '../../src/util/fade';

describe('stepFade', () => {
  it('moves toward the target at one full fade per fadeMs and clamps', () => {
    expect(stepFade(0, 1, 50, 200)).toBeCloseTo(0.25);
    expect(stepFade(0.9, 1, 100, 200)).toBe(1);
    expect(stepFade(1, 0, 100, 200)).toBeCloseTo(0.5);
    expect(stepFade(0.1, 0, 100, 200)).toBe(0);
  });
  it('ignores a zero or negative dt and jumps when fadeMs is 0', () => {
    expect(stepFade(0.4, 1, 0, 200)).toBe(0.4);
    expect(stepFade(0.4, 1, -5, 200)).toBe(0.4);
    expect(stepFade(0.4, 1, 10, 0)).toBe(1);
  });
});

describe('stepFade edge cases', () => {
  it('jumps to the target when the fade time is zero', () => {
    expect(stepFade(0.3, 1, 16, 0)).toBe(1);
    expect(stepFade(0.9, 0, 16, 0)).toBe(0);
  });
  it('stays at the target', () => {
    expect(stepFade(1, 1, 100, 200)).toBe(1);
    expect(stepFade(0, 0, 100, 200)).toBe(0);
  });
});
