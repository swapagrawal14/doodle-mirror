import { easeOutBack } from './easing';

/** Costume switch fade: 0 at t = 0, 1 at t >= 1, rising monotonically. t is the elapsed fraction of the switch. */
export function switchFade(t: number): number {
  if (!(t > 0)) return 0;
  if (t >= 1) return 1;
  return t * t * (3 - 2 * t);
}

/** Costume switch pop: scale from `from` at t = 0 with a small overshoot, settling at exactly 1 for t >= 1. */
export function switchPop(t: number, from: number): number {
  if (!(t > 0)) return from;
  if (t >= 1) return 1;
  return from + (1 - from) * easeOutBack(t, 1.2);
}
