/** What prefers-reduced-motion switches off. Pure and DOM-free; the callers read the media query. */

export interface MotionPolicy {
  /** Trigger particles (bats, puff, sparkles, candy). */
  particles: boolean;
  /** Hat bounce on raised brows. */
  shake: boolean;
  /** The pulsing moon glow in the puppet background. */
  pulse: boolean;
  /** Fade in and out of the runway title card. */
  cardFade: boolean;
  /** Fog burst on a skin swap. When false the poof is a short fade. */
  poofBurst: boolean;
}

export function motionPolicy(reduced: boolean): MotionPolicy {
  const on = !reduced;
  return { particles: on, shake: on, pulse: on, cardFade: on, poofBurst: on };
}

/** Title card opacity: the timeline value, or fully on or off when the card fade is disabled. */
export function cardOpacity(timelineOpacity: number, policy: MotionPolicy): number {
  return policy.cardFade ? timelineOpacity : timelineOpacity > 0 ? 1 : 0;
}

export interface PoofLook {
  /** Fog sprite scale growth 0..1 (the burst grows, the fade does not). */
  grow: number;
  /** Opacity multiplier 0..1. */
  alpha: number;
}

/**
 * Poof appearance at progress `u` (0..1 over the poof duration). The burst grows and fades late; the reduced version
 * is a flat sprite that fades out linearly, with no movement. `peak` is the reduced-motion peak opacity.
 */
export function poofLook(u: number, burst: boolean, peak: number): PoofLook {
  if (u < 0 || u >= 1) return { grow: 0, alpha: 0 };
  if (!burst) return { grow: 0.5, alpha: peak * (1 - u) };
  const grow = 1 - Math.pow(1 - u, 3);
  const t = Math.min(1, Math.max(0, (u - 0.35) / 0.65));
  return { grow, alpha: 1 - t * t * (3 - 2 * t) };
}
