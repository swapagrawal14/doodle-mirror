/**
 * Decides when to switch low power on by itself: only after the frame rate stayed below `fpsBelow` for `holdMs`
 * without a break. Pure and DOM-free. It never fires at startup (an unknown rate, 0, counts as no data), a single
 * good reading restarts the timer, and it fires once until `reset()`.
 */
export class LowPowerWatch {
  private since = -1;
  private fired = false;
  private start = -1;

  constructor(
    private readonly fpsBelow: number,
    private readonly holdMs: number,
    /** Readings during the first `warmupMs` after the first update are ignored (slow startup is not a slow device). */
    private readonly warmupMs = 0,
  ) {}

  /** Call once per rendered frame with the clock in ms and the smoothed fps. Returns true exactly once, when it triggers. */
  update(nowMs: number, fps: number): boolean {
    if (this.fired) return false;
    if (Number.isFinite(nowMs)) {
      if (this.start < 0) this.start = nowMs;
      if (nowMs - this.start < this.warmupMs) return false;
    }
    if (!(fps > 0) || fps >= this.fpsBelow || !Number.isFinite(nowMs)) {
      this.since = -1;
      return false;
    }
    if (this.since < 0) this.since = nowMs;
    if (nowMs - this.since >= this.holdMs) {
      this.fired = true;
      return true;
    }
    return false;
  }

  /** Forget the history and allow another trigger (hidden tab, camera switch, the user turned low power off). */
  reset(): void {
    this.since = -1;
    this.start = -1;
    this.fired = false;
  }
}
