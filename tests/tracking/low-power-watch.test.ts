import { describe, expect, it } from 'vitest';
import { LowPowerWatch } from '../../src/tracking/low-power-watch';

/** Feeds a constant fps for `seconds` at 10 Hz from `startMs`. Returns the time of the trigger, or -1. */
function feed(w: LowPowerWatch, startMs: number, seconds: number, fps: number): number {
  for (let t = startMs; t <= startMs + seconds * 1000; t += 100) if (w.update(t, fps)) return t;
  return -1;
}

describe('LowPowerWatch', () => {
  it('does not trigger at startup (unknown fps)', () => {
    const w = new LowPowerWatch(15, 5000);
    expect(feed(w, 0, 60, 0)).toBe(-1);
  });
  it('ignores a slow warm-up, then needs the full hold time', () => {
    const w = new LowPowerWatch(15, 5000, 4000);
    expect(feed(w, 0, 4, 5)).toBe(-1);
    expect(feed(w, 4100, 4, 5)).toBe(-1);
    expect(feed(w, 8100, 3, 5)).toBeGreaterThan(0);
  });
  it('does not trigger at 30 fps or exactly 15 fps', () => {
    const w = new LowPowerWatch(15, 5000);
    expect(feed(w, 0, 60, 30)).toBe(-1);
    expect(feed(w, 60000, 60, 15)).toBe(-1);
  });
  it('triggers after 5 s below 15 fps, not before', () => {
    const w = new LowPowerWatch(15, 5000);
    expect(feed(w, 1000, 4.9, 10)).toBe(-1);
    const w2 = new LowPowerWatch(15, 5000);
    expect(feed(w2, 1000, 6, 10)).toBe(6000);
  });
  it('a recovery resets the timer', () => {
    const w = new LowPowerWatch(15, 5000);
    expect(feed(w, 0, 4, 10)).toBe(-1);
    expect(w.update(4100, 40)).toBe(false);
    expect(feed(w, 4200, 4, 10)).toBe(-1); // 4 s again, still short of 5 s
    expect(feed(w, 8300, 2, 10)).toBeGreaterThan(0);
  });
  it('fires once until reset', () => {
    const w = new LowPowerWatch(15, 5000);
    expect(feed(w, 0, 6, 10)).toBe(5000);
    expect(feed(w, 6100, 20, 10)).toBe(-1);
    w.reset();
    expect(feed(w, 30000, 6, 10)).toBe(35000);
  });
});
