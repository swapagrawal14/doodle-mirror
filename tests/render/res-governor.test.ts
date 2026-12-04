import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { ResGovernor } from '../../src/render/res-governor';

function feed(g: ResGovernor, ms: number, frames: number): number {
  let changes = 0;
  for (let i = 0; i < frames; i++) if (g.update(ms)) changes++;
  return changes;
}

describe('ResGovernor', () => {
  it('starts at full scale and stays there at a steady 30 fps', () => {
    const g = new ResGovernor();
    expect(g.scale).toBe(1);
    feed(g, 1000 / 30, 2000);
    expect(g.scale).toBe(1);
  });

  it('does not drop before the dwell', () => {
    const g = new ResGovernor();
    feed(g, 1000 / 20, CONFIG.LENS_RES_DROP_DWELL_FRAMES - 5);
    expect(g.scale).toBe(1);
  });

  it('drops after the dwell under 26 fps', () => {
    const g = new ResGovernor();
    feed(g, 1000 / 20, CONFIG.LENS_RES_DROP_DWELL_FRAMES + 20);
    expect(g.scale).toBeLessThan(1);
  });

  it('never goes below LENS_MIN_RES_SCALE', () => {
    const g = new ResGovernor();
    feed(g, 1000 / 8, 5000);
    expect(g.scale).toBeGreaterThanOrEqual(CONFIG.LENS_MIN_RES_SCALE);
    expect(g.scale).toBe(CONFIG.LENS_MIN_RES_SCALE);
  });

  it('rises only after a longer dwell above 50 fps', () => {
    const g = new ResGovernor();
    feed(g, 1000 / 8, 500);
    const low = g.scale;
    feed(g, 1000 / 60, CONFIG.LENS_RES_DROP_DWELL_FRAMES + 20);
    expect(g.scale).toBe(low);
    feed(g, 1000 / 60, CONFIG.LENS_RES_RAISE_DWELL_FRAMES + 100);
    expect(g.scale).toBeGreaterThan(low);
  });

  it('does not flip-flop between 26 and 50 fps', () => {
    const g = new ResGovernor();
    feed(g, 1000 / 20, 500);
    const at = g.scale;
    expect(feed(g, 1000 / 40, 5000)).toBe(0);
    expect(g.scale).toBe(at);
  });

  it('ignores stalls and zero frame times', () => {
    const g = new ResGovernor();
    expect(feed(g, 0, 1000)).toBe(0);
    expect(feed(g, 900, 1000)).toBe(0);
    expect(g.scale).toBe(1);
  });

  it('caps the long side at 720 once the frame rate drops and lifts it on recovery', () => {
    const g = new ResGovernor();
    expect(g.maxSide).toBe(Infinity);
    feed(g, 1000 / 20, CONFIG.LENS_RES_DROP_DWELL_FRAMES + 20);
    expect(g.maxSide).toBe(720);
    feed(g, 1000 / 60, CONFIG.LENS_RES_RAISE_DWELL_FRAMES * 3);
    expect(g.scale).toBe(1);
    expect(g.maxSide).toBe(Infinity);
  });

  it('drops under the 30 fps target, not at it', () => {
    const g = new ResGovernor();
    feed(g, 1000 / 29, 600);
    expect(g.scale).toBe(1);
    feed(g, 1000 / 24, 600);
    expect(g.scale).toBeLessThan(1);
  });
});
