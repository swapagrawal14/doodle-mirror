import { CONFIG } from '../config';

export interface Point2 {
  x: number;
  y: number;
}

const WRIST = 0;
const THUMB_TIP = 4;
const INDEX_TIP = 8;
const MIDDLE_MCP = 9;

/** Hand size: wrist to middle finger knuckle. Never zero. */
export function handSize(lm: readonly Point2[], aspect: number): number {
  return Math.max(1e-6, dist(lm[WRIST], lm[MIDDLE_MCP], aspect));
}

/** Distance in a square pixel space: x is scaled by the frame aspect (width / height) so it matches y. */
export function dist(a: Point2, b: Point2, aspect: number): number {
  return Math.hypot((a.x - b.x) * aspect, a.y - b.y);
}

/** Thumb tip to index tip distance divided by hand size. Scale invariant. */
export function pinchRatio(lm: readonly Point2[], aspect: number): number {
  return dist(lm[THUMB_TIP], lm[INDEX_TIP], aspect) / handSize(lm, aspect);
}

/** Pen state with hysteresis: down below `on`, up above `off`, unchanged in between. */
export class PinchDetector {
  down = false;

  constructor(
    private readonly on: number = CONFIG.AIR_PINCH_ON,
    private readonly off: number = CONFIG.AIR_PINCH_OFF,
  ) {}

  /** Feed the ratio, or null when no hand is visible (pen lifts). Returns the new state. */
  update(ratio: number | null): boolean {
    if (ratio === null) this.down = false;
    else if (!this.down && ratio < this.on) this.down = true;
    else if (this.down && ratio > this.off) this.down = false;
    return this.down;
  }

  reset(): void {
    this.down = false;
  }
}
