import { CONFIG } from '../config';

const CAP = 64;

/**
 * Detects a hand wave from the x position of the hand over time. It keeps the samples of the last
 * FX_WAVE_WINDOW_MS and counts direction reversals: each time x swings back by at least FX_WAVE_AMPLITUDE
 * (fraction of frame width) from its last extreme. FX_WAVE_REVERSALS of them make a wave. A cooldown follows
 * each wave. While `blocked` (pinching: the Air Doodle pen) or with no hand, the history is cleared so a
 * pen stroke can never turn into a wave. Pure, DOM-free and allocation free per frame.
 */
export class WaveDetector {
  private readonly t = new Float64Array(CAP);
  private readonly x = new Float64Array(CAP);
  private head = 0; // next write index
  private count = 0;
  private lastFireMs = -Infinity;

  /** `x` is the hand x (0..1) or null when no hand is visible. Returns true on the frame a wave completes. */
  update(x: number | null, blocked: boolean, nowMs: number): boolean {
    if (x === null || blocked || !Number.isFinite(x)) {
      this.count = 0;
      return false;
    }
    this.t[this.head] = nowMs;
    this.x[this.head] = x;
    this.head = (this.head + 1) % CAP;
    if (this.count < CAP) this.count++;
    if (nowMs - this.lastFireMs < CONFIG.FX_WAVE_COOLDOWN_MS) return false;
    if (this.reversals(nowMs) < CONFIG.FX_WAVE_REVERSALS) return false;
    this.lastFireMs = nowMs;
    this.count = 0;
    return true;
  }

  /** Reversals inside the window, oldest sample first. */
  private reversals(nowMs: number): number {
    const amp = CONFIG.FX_WAVE_AMPLITUDE;
    const oldest = nowMs - CONFIG.FX_WAVE_WINDOW_MS;
    let dir = 0; // 1 rising, -1 falling, 0 not decided yet
    let extreme = 0;
    let seeded = false;
    let n = 0;
    for (let i = 0; i < this.count; i++) {
      const idx = (this.head - this.count + i + CAP * 2) % CAP;
      if (this.t[idx] < oldest) continue;
      const v = this.x[idx];
      if (!seeded) {
        seeded = true;
        extreme = v;
      } else if (dir === 0) {
        if (v - extreme >= amp) { dir = 1; extreme = v; }
        else if (extreme - v >= amp) { dir = -1; extreme = v; }
      } else if (dir === 1) {
        if (v > extreme) extreme = v;
        else if (extreme - v >= amp) { dir = -1; extreme = v; n++; }
      } else {
        if (v < extreme) extreme = v;
        else if (v - extreme >= amp) { dir = 1; extreme = v; n++; }
      }
    }
    return n;
  }

  reset(): void {
    this.count = 0;
  }
}

/** Mean of wrist (0) and index knuckle (5) x. */
export function handX(lm: ReadonlyArray<{ x: number }>): number {
  return (lm[0].x + lm[5].x) / 2;
}

/** The costume after `current` in `order`, wrapping. An unknown current starts at the first. */
export function nextCostume<T extends string>(order: readonly T[], current: string): T {
  const i = order.indexOf(current as T);
  return order[(i + 1) % order.length];
}
