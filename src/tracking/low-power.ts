/**
 * Low-power mode state machine. Pure and DOM-free.
 *
 * It sits next to SegmentGovernor, which stays as it was: the governor reacts at 24 fps (segmentation every 2nd frame,
 * smaller shader pass scale) and recovers above 45 fps. Low power reacts later, below `enterFps` (20), and then also
 * paints the face paint on every 2nd frame, forces segmentation to every 2nd frame and shows a badge. It ends only
 * above `exitFps` (26), after a minimum dwell, so the 20 to 26 fps band keeps whatever state it is in.
 */
export class LowPower {
  private emaMs = 0;
  private sinceChange = 0;
  private frame = 0;
  private on = false;

  constructor(
    private readonly enterFps: number,
    private readonly exitFps: number,
    private readonly alpha: number,
    private readonly dwellFrames: number,
  ) {}

  get active(): boolean {
    return this.on;
  }

  /** Smoothed frame rate, 0 before the first frame. */
  get fps(): number {
    return this.emaMs > 0 ? 1000 / this.emaMs : 0;
  }

  /** Call once per rendered frame with the time since the previous frame. Returns whether low power is active. */
  update(frameMs: number): boolean {
    if (frameMs > 0 && Number.isFinite(frameMs)) {
      this.emaMs = this.emaMs === 0 ? frameMs : this.emaMs + this.alpha * (frameMs - this.emaMs);
    }
    this.sinceChange++;
    this.frame++;
    if (this.sinceChange >= this.dwellFrames && this.emaMs > 0) {
      const fps = this.fps;
      if (!this.on && fps < this.enterFps) this.change(true);
      else if (this.on && fps > this.exitFps) this.change(false);
    }
    return this.on;
  }

  /** True when the face paint should be redrawn this frame (every frame normally, every 2nd in low power). */
  paintNow(): boolean {
    return !this.on || this.frame % 2 === 0;
  }

  /** Forget the history, for a tab that was hidden or a camera that was switched. Keeps the state. */
  resetTiming(): void {
    this.emaMs = 0;
    this.sinceChange = 0;
  }

  private change(to: boolean): void {
    this.on = to;
    this.sinceChange = 0;
    this.emaMs = 0; // the old average belongs to the other rate
  }
}
