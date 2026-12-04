import { flagFromSearch, type FlagStorage } from '../util/flags';

/** First-run onboarding: three short cards, remembered in storage. Pure, no DOM. */

export interface OnboardingCard {
  id: 'camera' | 'costume' | 'pinch';
  title: string;
  body: string;
}

export const ONBOARDING_CARDS: readonly OnboardingCard[] = [
  { id: 'camera', title: 'Allow the camera', body: 'Press Start mirror and allow the camera. Everything stays on your device.' },
  { id: 'costume', title: 'Pick a costume', body: 'Choose Vampire, Ghost or more from the buttons at the bottom to change outfit.' },
  { id: 'pinch', title: 'Pinch to doodle', body: 'Switch on Air doodle, then pinch your thumb and finger in the air to draw.' },
];

export const ONBOARDING_KEY = 'doodle-mirror.onboarding.done';

/** ?onboarding=0 always skips (and remembers nothing), ?onboarding=1 always shows, otherwise only until it was finished once. */
export function shouldShowOnboarding(search: string, storage: FlagStorage | null): boolean {
  const param = flagFromSearch(search, 'onboarding');
  if (param !== null) return param;
  try {
    return storage?.getItem(ONBOARDING_KEY) !== '1';
  } catch {
    return true;
  }
}

/** Remembers that onboarding was finished or skipped. Storage failures are ignored. */
export function markOnboardingDone(storage: FlagStorage | null): void {
  try {
    storage?.setItem(ONBOARDING_KEY, '1');
  } catch {
    // Showing it again next time is fine.
  }
}

export interface OnboardingStep {
  index: number;
  /** True when moving past the last card: the flow is over. */
  finished: boolean;
}

/** Index after pressing Next. */
export function nextCard(index: number, count: number = ONBOARDING_CARDS.length): OnboardingStep {
  return index + 1 >= count ? { index: count - 1, finished: true } : { index: index + 1, finished: false };
}

/** Index after pressing Back (never below 0). */
export function prevCard(index: number): number {
  return Math.max(0, index - 1);
}
