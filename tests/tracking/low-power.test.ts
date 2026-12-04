import { describe, expect, it } from 'vitest';
import { LowPower } from '../../src/tracking/low-power';

const make = (): LowPower => new LowPower(20, 26, 0.5, 10);

function run(lp: LowPower, frameMs: number, n: number): void {
  for (let i = 0; i < n; i++) lp.update(frameMs);
}

describe('LowPower', () => {
  it('stays off at 30 fps and paints every frame', () => {
    const lp = make();
    run(lp, 33, 60);
    expect(lp.active).toBe(false);
    const paints = Array.from({ length: 10 }, () => (lp.update(33), lp.paintNow()));
    expect(paints.every(Boolean)).toBe(true);
  });

  it('enters below 20 fps and paints every 2nd frame', () => {
    const lp = make();
    run(lp, 60, 30); // 16.7 fps
    expect(lp.active).toBe(true);
    const paints = Array.from({ length: 10 }, () => (lp.update(60), lp.paintNow()));
    expect(paints.filter(Boolean).length).toBe(5);
  });

  it('does not enter before the dwell time', () => {
    const lp = make();
    run(lp, 60, 5);
    expect(lp.active).toBe(false);
  });

  it('keeps its state between 20 and 26 fps (hysteresis)', () => {
    const lp = make();
    run(lp, 60, 30);
    expect(lp.active).toBe(true);
    run(lp, 1000 / 23, 60); // 23 fps: not low enough to enter, not high enough to leave
    expect(lp.active).toBe(true);
    const off = make();
    run(off, 1000 / 23, 60);
    expect(off.active).toBe(false);
  });

  it('leaves above 26 fps', () => {
    const lp = make();
    run(lp, 60, 30);
    run(lp, 1000 / 40, 60);
    expect(lp.active).toBe(false);
  });

  it('ignores bad frame times and resetTiming keeps the state', () => {
    const lp = make();
    run(lp, 60, 30);
    lp.update(NaN);
    lp.update(-5);
    expect(lp.active).toBe(true);
    lp.resetTiming();
    expect(lp.active).toBe(true);
    expect(lp.fps).toBe(0);
  });
});
