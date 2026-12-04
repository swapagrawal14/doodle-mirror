import { describe, expect, it } from 'vitest';
import { markOnboardingDone, nextCard, ONBOARDING_CARDS, ONBOARDING_KEY, prevCard, shouldShowOnboarding } from '../../src/onboarding/state';
import type { FlagStorage } from '../../src/util/flags';

function memory(): FlagStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}
const broken: FlagStorage = {
  getItem: () => {
    throw new Error('denied');
  },
  setItem: () => {
    throw new Error('denied');
  },
};

describe('onboarding', () => {
  it('has three cards: camera, costume, pinch', () => {
    expect(ONBOARDING_CARDS.map((c) => c.id)).toEqual(['camera', 'costume', 'pinch']);
  });
  it('shows on first run, then never again once done', () => {
    const s = memory();
    expect(shouldShowOnboarding('', s)).toBe(true);
    markOnboardingDone(s);
    expect(s.data.get(ONBOARDING_KEY)).toBe('1');
    expect(shouldShowOnboarding('', s)).toBe(false);
  });
  it('?onboarding=0 skips and ?onboarding=1 forces', () => {
    const s = memory();
    expect(shouldShowOnboarding('?onboarding=0', s)).toBe(false);
    expect(s.data.size).toBe(0);
    markOnboardingDone(s);
    expect(shouldShowOnboarding('?onboarding=1', s)).toBe(true);
  });
  it('survives missing or failing storage', () => {
    expect(shouldShowOnboarding('', null)).toBe(true);
    expect(shouldShowOnboarding('', broken)).toBe(true);
    expect(() => markOnboardingDone(broken)).not.toThrow();
    expect(() => markOnboardingDone(null)).not.toThrow();
  });
  it('steps through the cards', () => {
    expect(nextCard(0)).toEqual({ index: 1, finished: false });
    expect(nextCard(1)).toEqual({ index: 2, finished: false });
    expect(nextCard(2)).toEqual({ index: 2, finished: true });
    expect(prevCard(0)).toBe(0);
    expect(prevCard(2)).toBe(1);
  });
});
