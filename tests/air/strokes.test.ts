import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { StrokeStore, strokeAlpha } from '../../src/air/strokes';
import { wobbleOffset } from '../../src/air/wobble';

describe('strokeAlpha', () => {
  it('is 1 while drawing and for 8 s after the pen lifts, then fades to 0', () => {
    expect(strokeAlpha(-1, 99999, false)).toBe(1);
    expect(strokeAlpha(1000, 1000 + CONFIG.AIR_FADE_AFTER_MS, false)).toBe(1);
    expect(strokeAlpha(1000, 1000 + CONFIG.AIR_FADE_AFTER_MS + CONFIG.AIR_FADE_MS / 2, false)).toBeCloseTo(0.5);
    expect(strokeAlpha(1000, 1000 + CONFIG.AIR_FADE_AFTER_MS + CONFIG.AIR_FADE_MS, false)).toBe(0);
  });
  it('never fades when keep is on', () => {
    expect(strokeAlpha(0, 1e9, true)).toBe(1);
  });
});

describe('StrokeStore', () => {
  it('records points with arc length and drops near duplicates', () => {
    const s = new StrokeStore();
    s.aspect = 1;
    s.begin('#fff', 'ink');
    expect(s.addPoint(0.1, 0.1)).toBe(true);
    expect(s.addPoint(0.1, 0.1 + CONFIG.AIR_MIN_POINT_DIST / 2)).toBe(false);
    expect(s.addPoint(0.2, 0.1)).toBe(true);
    const pts = s.strokes[0].points;
    expect(pts).toHaveLength(2);
    expect(pts[1].s).toBeCloseTo(0.1);
  });
  it('ignores points when no stroke is live', () => {
    const s = new StrokeStore();
    expect(s.addPoint(0.5, 0.5)).toBe(false);
  });
  it('caps the number of points and strokes', () => {
    const s = new StrokeStore();
    s.aspect = 1;
    s.begin('#fff', 'ink');
    for (let i = 0; i < CONFIG.AIR_MAX_POINTS + 50; i++) s.addPoint(0.001 * (i % 900) + (i % 2) * 0.05, 0.01 * (i % 50));
    expect(s.strokes[0].points.length).toBeLessThanOrEqual(CONFIG.AIR_MAX_POINTS);
    for (let i = 0; i < CONFIG.AIR_MAX_STROKES + 5; i++) s.begin('#fff', 'ink');
    expect(s.strokes.length).toBe(CONFIG.AIR_MAX_STROKES);
  });
  it('prunes faded strokes but keeps live and fresh ones, and keeps all when keep is on', () => {
    const s = new StrokeStore();
    s.begin('#a', 'ink');
    s.addPoint(0.1, 0.1);
    s.end(0);
    s.begin('#b', 'ink');
    s.addPoint(0.2, 0.2);
    const late = CONFIG.AIR_FADE_AFTER_MS + CONFIG.AIR_FADE_MS + 1;
    s.prune(late, true);
    expect(s.strokes).toHaveLength(2);
    s.prune(late, false);
    expect(s.strokes.map((x) => x.color)).toEqual(['#b']);
  });
  it('clear removes everything and stops the live stroke', () => {
    const s = new StrokeStore();
    s.begin('#a', 'glow');
    s.clear();
    expect(s.strokes).toHaveLength(0);
    expect(s.drawing).toBe(false);
  });
});

describe('wobbleOffset', () => {
  const a = { dx: 0, dy: 0 };
  const b = { dx: 0, dy: 0 };
  it('is deterministic, bounded and varies along the stroke', () => {
    wobbleOffset(3, 0.123, a);
    wobbleOffset(3, 0.123, b);
    expect(a).toEqual(b);
    let moved = false;
    for (let s = 0; s < 1; s += 0.013) {
      wobbleOffset(3, s, a);
      expect(Math.abs(a.dx)).toBeLessThanOrEqual(CONFIG.AIR_WOBBLE_AMP);
      expect(Math.abs(a.dy)).toBeLessThanOrEqual(CONFIG.AIR_WOBBLE_AMP);
      if (Math.abs(a.dx) > 1e-6) moved = true;
    }
    expect(moved).toBe(true);
  });
  it('differs between strokes', () => {
    wobbleOffset(1, 0.2, a);
    wobbleOffset(2, 0.2, b);
    expect(a.dx).not.toBe(b.dx);
  });
});
