import { describe, expect, it } from 'vitest';
import { frameLayout, stripLayout } from '../../src/booth/layout';

describe('booth layout', () => {
  it('frames one photo with border and caption band', () => {
    const l = frameLayout(1000, 750, { borderFraction: 0.05, captionFraction: 0.2 });
    expect(l.border).toBe(50);
    expect(l.photos).toEqual([{ x: 50, y: 50, w: 1000, h: 750 }]);
    expect(l.caption).toEqual({ x: 50, y: 800, w: 1000, h: 200 });
    expect(l.width).toBe(1100);
    expect(l.height).toBe(50 + 750 + 200 + 50);
  });

  it('stacks the strip at the source aspect ratio', () => {
    const l = stripLayout(1280, 720, 4, { photoWidth: 400, borderFraction: 0.05, gapFraction: 0.05, captionFraction: 0.4 });
    expect(l.photos).toHaveLength(4);
    expect(l.photos[0]).toEqual({ x: 20, y: 20, w: 400, h: 225 });
    expect(l.photos[1].y).toBe(20 + 225 + 20);
    expect(l.width).toBe(440);
    const last = l.photos[3];
    expect(l.caption.y).toBe(last.y + last.h);
    expect(l.height).toBe(l.caption.y + l.caption.h + l.border);
  });

  it('keeps photos inside the canvas and never overlapping', () => {
    const l = stripLayout(640, 480, 4, { photoWidth: 480, borderFraction: 0.045, gapFraction: 0.04, captionFraction: 0.4 });
    for (let i = 0; i < l.photos.length; i++) {
      const p = l.photos[i];
      expect(p.x + p.w).toBeLessThanOrEqual(l.width);
      expect(p.y + p.h).toBeLessThanOrEqual(l.caption.y);
      if (i > 0) expect(p.y).toBeGreaterThan(l.photos[i - 1].y + l.photos[i - 1].h);
    }
  });
});
