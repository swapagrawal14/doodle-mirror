/** Moves `alpha` toward `target` (0..1) at a rate of one full fade per `fadeMs`. Pure, no allocation. */
export function stepFade(alpha: number, target: number, dtMs: number, fadeMs: number): number {
  if (!(dtMs > 0)) return alpha;
  if (!(fadeMs > 0)) return target;
  const step = dtMs / fadeMs;
  if (alpha < target) return Math.min(target, alpha + step);
  return Math.max(target, alpha - step);
}
