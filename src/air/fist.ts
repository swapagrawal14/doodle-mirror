import { CONFIG } from '../config';
import { dist, type Point2 } from './pinch';

const WRIST = 0;
/** [PIP joint, tip] for index, middle, ring and pinky. */
const FINGERS: ReadonlyArray<readonly [number, number]> = [
  [6, 8],
  [10, 12],
  [14, 16],
  [18, 20],
];

/** A fist: enough fingertips sit closer to the wrist than their middle joint. */
export function isFist(lm: readonly Point2[], aspect: number): boolean {
  let curled = 0;
  for (const [pip, tip] of FINGERS) {
    if (dist(lm[tip], lm[WRIST], aspect) < dist(lm[pip], lm[WRIST], aspect) * CONFIG.AIR_FIST_CURL) curled++;
  }
  return curled >= CONFIG.AIR_FIST_MIN_FINGERS;
}

/** Fires once after a fist has been held for `holdMs`. Must be released before it can fire again. */
export class FistHold {
  private since = -1;
  private fired = false;

  constructor(private readonly holdMs: number = CONFIG.AIR_FIST_HOLD_MS) {}

  /** Returns true on the frame the hold completes. */
  update(fist: boolean, nowMs: number): boolean {
    if (!fist) {
      this.since = -1;
      this.fired = false;
      return false;
    }
    if (this.since < 0) this.since = nowMs;
    if (!this.fired && nowMs - this.since >= this.holdMs) {
      this.fired = true;
      return true;
    }
    return false;
  }

  /** 0 to 1 progress towards the clear, for UI feedback. */
  progress(nowMs: number): number {
    if (this.since < 0) return 0;
    return Math.min(1, (nowMs - this.since) / this.holdMs);
  }
}
