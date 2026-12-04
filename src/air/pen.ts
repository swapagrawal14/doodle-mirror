import { CONFIG } from '../config';
import { OneEuroFilter } from '../util/oneEuro';
import { FistHold, isFist } from './fist';
import { PinchDetector, pinchRatio, type Point2 } from './pinch';
import { StrokeStore, type Brush } from './strokes';

const INDEX_TIP = 8;

/** Turns hand landmarks into strokes: pinch = pen down, open = pen up, held fist = clear. No DOM. */
export class AirPen {
  readonly store = new StrokeStore();
  color: string = CONFIG.AIR_COLORS[0].hex;
  brush: Brush = 'ink';
  /** Keep strokes instead of fading them. */
  keep = false;
  /** Cursor (smoothed fingertip) for drawing a pen marker. Valid when `hasCursor`. */
  cursorX = 0;
  cursorY = 0;
  hasCursor = false;
  private readonly pinch = new PinchDetector();
  private readonly fist = new FistHold();
  private readonly fx = new OneEuroFilter(CONFIG.AIR_SMOOTH_MIN_CUTOFF, CONFIG.AIR_SMOOTH_BETA);
  private readonly fy = new OneEuroFilter(CONFIG.AIR_SMOOTH_MIN_CUTOFF, CONFIG.AIR_SMOOTH_BETA);
  private wasDown = false;
  /** Set for the frame in which a fist hold cleared the canvas. */
  cleared = false;

  /** `hand` is the 21 mirrored landmarks of one hand, or null when no hand is visible. */
  update(hand: readonly Point2[] | null, aspect: number, nowMs: number): void {
    this.cleared = false;
    this.store.aspect = aspect;
    if (!hand) {
      this.lift(nowMs);
      this.hasCursor = false;
      this.fist.update(false, nowMs);
      this.fx.reset();
      this.fy.reset();
      this.store.prune(nowMs, this.keep);
      return;
    }
    const tip = hand[INDEX_TIP];
    this.cursorX = this.fx.filter(tip.x, nowMs);
    this.cursorY = this.fy.filter(tip.y, nowMs);
    this.hasCursor = true;

    const fist = isFist(hand, aspect);
    if (this.fist.update(fist, nowMs)) {
      this.store.clear();
      this.cleared = true;
    }
    let down = false;
    if (fist) this.pinch.reset();
    else down = this.pinch.update(pinchRatio(hand, aspect));
    if (down && !this.wasDown) this.store.begin(this.color, this.brush);
    if (down) this.store.addPoint(this.cursorX, this.cursorY);
    if (!down) this.lift(nowMs);
    this.wasDown = down;
    this.store.prune(nowMs, this.keep);
  }

  /** Progress (0 to 1) of the fist hold, for UI feedback. */
  clearProgress(nowMs: number): number {
    return this.fist.progress(nowMs);
  }

  reset(): void {
    this.store.clear();
    this.pinch.reset();
    this.wasDown = false;
    this.hasCursor = false;
    this.fx.reset();
    this.fy.reset();
  }

  private lift(nowMs: number): void {
    if (this.store.drawing) this.store.end(nowMs);
    this.wasDown = false;
    this.pinch.reset();
  }
}
