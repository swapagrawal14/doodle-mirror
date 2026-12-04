/** One Euro filter (Casiez et al.): low lag on fast motion, low jitter at rest. Time based, so frame rate may vary. */
export class OneEuroFilter {
  private x = 0;
  private dx = 0;
  private lastMs = 0;
  private primed = false;

  constructor(
    private readonly minCutoff = 1.0,
    private readonly beta = 0.02,
    private readonly dCutoff = 1.0,
  ) {}

  get value(): number {
    return this.x;
  }

  reset(): void {
    this.primed = false;
  }

  /** Filters `value` sampled at `nowMs`. The first sample (or the first after reset) passes through. */
  filter(value: number, nowMs: number): number {
    if (!this.primed) {
      this.primed = true;
      this.x = value;
      this.dx = 0;
      this.lastMs = nowMs;
      return value;
    }
    const dt = (nowMs - this.lastMs) / 1000;
    if (dt <= 0) return this.x;
    this.lastMs = nowMs;
    const rawDx = (value - this.x) / dt;
    this.dx += alpha(this.dCutoff, dt) * (rawDx - this.dx);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    this.x += alpha(cutoff, dt) * (value - this.x);
    return this.x;
  }
}

function alpha(cutoff: number, dt: number): number {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
}

/** One Euro filter for angles in radians: the input is unwrapped to the nearest turn of the last output. */
export class OneEuroAngleFilter {
  private readonly inner: OneEuroFilter;
  private primed = false;

  constructor(minCutoff = 1.0, beta = 0.02, dCutoff = 1.0) {
    this.inner = new OneEuroFilter(minCutoff, beta, dCutoff);
  }

  reset(): void {
    this.primed = false;
    this.inner.reset();
  }

  filter(angle: number, nowMs: number): number {
    let a = angle;
    if (this.primed) {
      const prev = this.inner.value;
      a = prev + Math.atan2(Math.sin(angle - prev), Math.cos(angle - prev));
    }
    this.primed = true;
    return this.inner.filter(a, nowMs);
  }
}
