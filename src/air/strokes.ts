import { CONFIG } from '../config';

export type Brush = 'ink' | 'glow';

export interface StrokePoint {
  /** Normalised frame coordinates (0 to 1), x mirrored like the lens output. */
  x: number;
  y: number;
  /** Arc length from the first point, as a fraction of frame height. */
  s: number;
}

export interface Stroke {
  seed: number;
  color: string;
  brush: Brush;
  points: StrokePoint[];
  /** Time the pen lifted, or -1 while the pen is still down. */
  endMs: number;
}

/** Opacity of a finished or live stroke: 1 until `AIR_FADE_AFTER_MS` after the pen lifted, then a linear fade. */
export function strokeAlpha(endMs: number, nowMs: number, keep: boolean): number {
  if (keep || endMs < 0) return 1;
  const t = nowMs - endMs - CONFIG.AIR_FADE_AFTER_MS;
  if (t <= 0) return 1;
  return Math.max(0, 1 - t / CONFIG.AIR_FADE_MS);
}

/** Strokes in screen space. Pure data, no DOM. */
export class StrokeStore {
  readonly strokes: Stroke[] = [];
  private current: Stroke | null = null;
  private nextSeed = 1;
  /** `aspect` is frame width / height, used so distances are measured in square space. */
  aspect = 16 / 9;

  get drawing(): boolean {
    return this.current !== null;
  }

  begin(color: string, brush: Brush): void {
    this.end(0);
    const stroke: Stroke = { seed: this.nextSeed++, color, brush, points: [], endMs: -1 };
    this.strokes.push(stroke);
    this.current = stroke;
    while (this.strokes.length > CONFIG.AIR_MAX_STROKES) this.strokes.shift();
  }

  /** Adds a point to the live stroke. Points that are too close to the last one are dropped. Returns true if added. */
  addPoint(x: number, y: number): boolean {
    const c = this.current;
    if (!c || c.points.length >= CONFIG.AIR_MAX_POINTS) return false;
    const last = c.points[c.points.length - 1];
    let s = 0;
    if (last) {
      const d = Math.hypot((x - last.x) * this.aspect, y - last.y);
      if (d < CONFIG.AIR_MIN_POINT_DIST) return false;
      s = last.s + d;
    }
    c.points.push({ x, y, s });
    return true;
  }

  /** Lifts the pen. A stroke with a single point is kept so a tap leaves a dot. */
  end(nowMs: number): void {
    if (this.current) this.current.endMs = nowMs;
    this.current = null;
  }

  clear(): void {
    this.strokes.length = 0;
    this.current = null;
  }

  /** Removes strokes that have fully faded. Call once per frame. */
  prune(nowMs: number, keep: boolean): void {
    if (keep) return;
    for (let i = this.strokes.length - 1; i >= 0; i--) {
      const s = this.strokes[i];
      if (s !== this.current && strokeAlpha(s.endMs, nowMs, false) <= 0) this.strokes.splice(i, 1);
    }
  }
}
