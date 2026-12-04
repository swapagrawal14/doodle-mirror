import { describe, expect, it } from 'vitest';
import { cardOpacity, motionPolicy, poofLook } from '../../src/util/motion';

describe('motion policy', () => {
  it('allows everything by default', () => {
    expect(motionPolicy(false)).toEqual({ particles: true, shake: true, pulse: true, cardFade: true, poofBurst: true });
  });

  it('turns every animation off when reduced', () => {
    expect(Object.values(motionPolicy(true)).every((v) => v === false)).toBe(true);
  });

  it('the title card snaps instead of fading when reduced', () => {
    expect(cardOpacity(0.4, motionPolicy(false))).toBe(0.4);
    expect(cardOpacity(0.4, motionPolicy(true))).toBe(1);
    expect(cardOpacity(0, motionPolicy(true))).toBe(0);
  });

  it('the burst poof grows, the reduced poof is a flat fade', () => {
    expect(poofLook(0.5, true, 0.5).grow).toBeGreaterThan(poofLook(0.1, true, 0.5).grow);
    const a = poofLook(0.2, false, 0.5);
    const b = poofLook(0.8, false, 0.5);
    expect(a.grow).toBe(b.grow);
    expect(a.alpha).toBeGreaterThan(b.alpha);
    expect(a.alpha).toBeLessThanOrEqual(0.5);
  });

  it('draws nothing outside the poof window', () => {
    expect(poofLook(-0.1, true, 0.5).alpha).toBe(0);
    expect(poofLook(1, false, 0.5).alpha).toBe(0);
  });
});
