/**
 * Rising edge trigger on a 0..1 signal with hysteresis and a cooldown. Fires once when the value goes above
 * `on`; it re-arms only after the value falls below `off` (off < on) and the cooldown has passed.
 * Used for jaw open, eyebrows up and smile. Pure and DOM-free.
 */
export class LevelTrigger {
  private armed = true;
  private lastFireMs = -Infinity;

  constructor(
    private readonly on: number,
    private readonly off: number,
    private readonly cooldownMs: number,
  ) {}

  update(value: number, nowMs: number): boolean {
    if (!this.armed) {
      if (value < this.off) this.armed = true;
      return false;
    }
    if (value <= this.on || nowMs - this.lastFireMs < this.cooldownMs) return false;
    this.armed = false;
    this.lastFireMs = nowMs;
    return true;
  }

  /** Face lost: re-arm. The cooldown still applies. */
  reset(): void {
    this.armed = true;
  }
}

/** Blendshape value or 0. */
export function bs(blendshapes: ReadonlyMap<string, number>, name: string): number {
  return blendshapes.get(name) ?? 0;
}

/** Eyebrow raise 0..1: mean of the inner brow and the mean of the two outer brows. */
export function browRaise(b: ReadonlyMap<string, number>): number {
  return (bs(b, 'browInnerUp') + (bs(b, 'browOuterUpLeft') + bs(b, 'browOuterUpRight')) / 2) / 2;
}

/** Smile 0..1: mean of both mouth corners. */
export function smileAmount(b: ReadonlyMap<string, number>): number {
  return (bs(b, 'mouthSmileLeft') + bs(b, 'mouthSmileRight')) / 2;
}
