/** Smoothed events per second from event timestamps (EMA of the interval). Allocation free. */
export class FpsMeter {
  private emaMs = 0;
  private lastMs = -1;

  /** `alpha` is the EMA weight of the newest interval (0..1). */
  constructor(private readonly alpha: number) {}

  /** Call once per event with a timestamp in ms. Gaps over 1000 ms (hidden tab) restart the average. */
  tick(nowMs: number): void {
    if (this.lastMs >= 0) {
      const dt = nowMs - this.lastMs;
      if (dt > 1000) this.emaMs = 0;
      else if (dt > 0) this.emaMs = this.emaMs === 0 ? dt : this.emaMs + this.alpha * (dt - this.emaMs);
    }
    this.lastMs = nowMs;
  }

  get fps(): number {
    return this.emaMs > 0 ? 1000 / this.emaMs : 0;
  }

  reset(): void {
    this.emaMs = 0;
    this.lastMs = -1;
  }
}
