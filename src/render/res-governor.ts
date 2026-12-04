import { CONFIG } from '../config';

/**
 * Picks the resolution scale of the lens canvas from the frame time. It drops one rung after the smoothed frame rate
 * stays under LENS_RES_DROP_FPS for a dwell, and raises one rung after it stays over LENS_RES_RAISE_FPS for a longer
 * dwell. The scale never goes under LENS_MIN_RES_SCALE, so the picture stays sharp. While the frame rate is
 * short of target (any rung under full), the internal long side is also capped at LENS_RES_CAP_SIDE (720 px); the
 * canvas still covers the whole screen through CSS. Pure and DOM-free.
 */
export class ResGovernor {
  private readonly steps: number[];
  private rung = 0;
  private emaMs = 0;
  private lowFrames = 0;
  private highFrames = 0;

  constructor(
    steps: readonly number[] = CONFIG.LENS_RES_STEPS,
    floor = CONFIG.LENS_MIN_RES_SCALE,
    private readonly dropFps = CONFIG.LENS_RES_DROP_FPS,
    private readonly raiseFps = CONFIG.LENS_RES_RAISE_FPS,
    private readonly dropDwell = CONFIG.LENS_RES_DROP_DWELL_FRAMES,
    private readonly raiseDwell = CONFIG.LENS_RES_RAISE_DWELL_FRAMES,
    private readonly alpha = CONFIG.LENS_FPS_EMA,
  ) {
    const kept = steps.filter((s) => s >= floor).sort((a, b) => b - a);
    this.steps = kept.length > 0 ? kept : [Math.max(floor, 0.01)];
  }

  /** Current scale, 1 = full. */
  get scale(): number {
    return this.steps[this.rung];
  }

  /** Long side cap in pixels for the internal render: Infinity at full scale, LENS_RES_CAP_SIDE after the first drop. */
  get maxSide(): number {
    return this.rung > 0 ? CONFIG.LENS_RES_CAP_SIDE : Infinity;
  }

  /** Smoothed frame rate, 0 before the first frame. */
  get fps(): number {
    return this.emaMs > 0 ? 1000 / this.emaMs : 0;
  }

  /** Feed the time between two frames (ms). Returns true when the scale changed. 0 or a stall (over 250 ms) is ignored. */
  update(frameMs: number): boolean {
    if (!(frameMs > 0) || frameMs > 250) return false;
    this.emaMs = this.emaMs === 0 ? frameMs : this.emaMs + this.alpha * (frameMs - this.emaMs);
    const fps = 1000 / this.emaMs;
    if (fps < this.dropFps) {
      this.lowFrames++;
      this.highFrames = 0;
    } else if (fps > this.raiseFps) {
      this.highFrames++;
      this.lowFrames = 0;
    } else {
      this.lowFrames = 0;
      this.highFrames = 0;
    }
    if (this.lowFrames >= this.dropDwell && this.rung < this.steps.length - 1) {
      this.rung++;
      this.reset();
      return true;
    }
    if (this.highFrames >= this.raiseDwell && this.rung > 0) {
      this.rung--;
      this.reset();
      return true;
    }
    return false;
  }

  private reset(): void {
    this.lowFrames = 0;
    this.highFrames = 0;
    this.emaMs = 0; // judge the new size on fresh frames
  }
}
