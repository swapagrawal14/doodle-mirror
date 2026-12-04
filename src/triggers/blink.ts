import { CONFIG } from '../config';

/**
 * Both eyes closed, then both open again, makes one blink event. Pure and DOM-free.
 * Hysteresis (close above FX_BLINK_CLOSE, open below FX_BLINK_OPEN) stops flicker around one threshold. One eye
 * closed (a wink) never counts. Closing for less than FX_BLINK_MIN_MS (tracker noise) or longer than
 * FX_BLINK_MAX_MS (eyes held shut) is ignored. A cooldown spaces the events.
 */
export class BlinkDetector {
  private closedAt = -1;
  private lastFireMs = -Infinity;

  /** Feed both eyeBlink values each tracker frame. Returns true on the frame the eyes reopen after a blink. */
  update(left: number, right: number, nowMs: number): boolean {
    const closing = left > CONFIG.FX_BLINK_CLOSE && right > CONFIG.FX_BLINK_CLOSE;
    const opened = left < CONFIG.FX_BLINK_OPEN && right < CONFIG.FX_BLINK_OPEN;
    if (this.closedAt < 0) {
      if (closing) this.closedAt = nowMs;
      return false;
    }
    if (!opened) return false; // still closed, or part way (between the thresholds)
    const held = nowMs - this.closedAt;
    this.closedAt = -1;
    if (held < CONFIG.FX_BLINK_MIN_MS || held > CONFIG.FX_BLINK_MAX_MS) return false;
    if (nowMs - this.lastFireMs < CONFIG.FX_BLINK_COOLDOWN_MS) return false;
    this.lastFireMs = nowMs;
    return true;
  }

  /** Call when the face is lost: a half seen blink must not complete later. */
  reset(): void {
    this.closedAt = -1;
  }
}
