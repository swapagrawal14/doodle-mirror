/**
 * Decides on which frames the person segmenter runs. Pure and DOM-free so it can be unit tested.
 * It runs every frame while the loop holds `minFps`, drops to every 2nd frame (the last mask is reused)
 * when the smoothed frame rate falls under `minFps`, and returns to every frame only above `recoverFps`
 * and after a minimum dwell, so it cannot flip-flop.
 */
export class SegmentGovernor {
  private emaMs = 0;
  private frames = 0;
  private sinceChange = 0;
  private everyN: 1 | 2 = 1;

  constructor(
    private readonly minFps: number,
    private readonly recoverFps: number,
    private readonly alpha: number,
    private readonly dwellFrames: number,
  ) {}

  /** Current interval: 1 = every frame, 2 = every 2nd frame. */
  get interval(): 1 | 2 {
    return this.everyN;
  }

  /** Smoothed frame rate, 0 before the first frame. */
  get fps(): number {
    return this.emaMs > 0 ? 1000 / this.emaMs : 0;
  }

  /** Call once per frame with the time since the previous frame. Returns true if segmentation should run now. */
  next(frameMs: number): boolean {
    if (frameMs > 0 && Number.isFinite(frameMs)) {
      this.emaMs = this.emaMs === 0 ? frameMs : this.emaMs + this.alpha * (frameMs - this.emaMs);
    }
    this.sinceChange++;
    if (this.sinceChange >= this.dwellFrames && this.emaMs > 0) {
      const fps = this.fps;
      if (this.everyN === 1 && fps < this.minFps) this.change(2);
      else if (this.everyN === 2 && fps > this.recoverFps) this.change(1);
    }
    return this.frames++ % this.everyN === 0;
  }

  private change(to: 1 | 2): void {
    this.everyN = to;
    this.sinceChange = 0;
    this.emaMs = 0; // the old average belongs to the other rate
  }
}

/**
 * Decides whether a frame is segmented. With `forceHalf` off it is exactly the governor's answer; with it on (low power)
 * every 2nd frame runs whatever the governor says.
 */
export class FrameGate {
  forceHalf = false;
  /** Doodle Lens: never faster than every 2nd frame, independent of `forceHalf` (low power). */
  minHalf = false;
  private forced = 0;

  allow(governed: boolean): boolean {
    return this.forceHalf || this.minHalf ? this.forced++ % 2 === 0 : governed;
  }
}
