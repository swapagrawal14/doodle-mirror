import { describe, expect, it } from 'vitest';
import { FrameGate, SegmentGovernor } from '../../src/tracking/segment-governor';

const make = (): SegmentGovernor => new SegmentGovernor(24, 40, 0.5, 10);

function run(g: SegmentGovernor, frameMs: number, n: number): boolean[] {
  const out: boolean[] = [];
  for (let i = 0; i < n; i++) out.push(g.next(frameMs));
  return out;
}

describe('SegmentGovernor', () => {
  it('runs every frame at 30 fps', () => {
    const g = make();
    expect(run(g, 33, 60).every(Boolean)).toBe(true);
    expect(g.interval).toBe(1);
  });

  it('switches to every 2nd frame below 24 fps', () => {
    const g = make();
    run(g, 50, 30); // 20 fps
    expect(g.interval).toBe(2);
    const runs = run(g, 50, 10);
    expect(runs.filter(Boolean).length).toBe(5);
  });

  it('does not switch before the dwell time', () => {
    const g = make();
    run(g, 50, 5);
    expect(g.interval).toBe(1);
  });

  it('stays at every 2nd frame between 24 and 40 fps (hysteresis)', () => {
    const g = make();
    run(g, 50, 30);
    run(g, 30, 60); // 33 fps
    expect(g.interval).toBe(2);
  });

  it('goes back to every frame above 40 fps', () => {
    const g = make();
    run(g, 50, 30);
    run(g, 20, 60); // 50 fps
    expect(g.interval).toBe(1);
  });

  it('ignores bad frame times', () => {
    const g = make();
    run(g, 0, 30);
    run(g, Number.NaN, 30);
    expect(g.interval).toBe(1);
  });
});

describe('FrameGate', () => {
  it('matches the governor exactly when forceHalf is off', () => {
    const g = make();
    const gate = new FrameGate();
    const ref = make();
    for (const ms of [33, 33, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20]) {
      expect(gate.allow(g.next(ms))).toBe(ref.next(ms));
    }
  });
  it('runs every 2nd frame when forceHalf is on, even at full speed', () => {
    const gate = new FrameGate();
    gate.forceHalf = true;
    const out = Array.from({ length: 6 }, () => gate.allow(true));
    expect(out).toEqual([true, false, true, false, true, false]);
  });
});

describe('FrameGate minHalf (lens minimum interval)', () => {
  it('runs every 2nd frame even when the governor says every frame', () => {
    const gate = new FrameGate();
    gate.minHalf = true;
    const runs = Array.from({ length: 6 }, () => gate.allow(true));
    expect(runs).toEqual([true, false, true, false, true, false]);
  });

  it('keeps the minimum when low power is switched off', () => {
    const gate = new FrameGate();
    gate.minHalf = true;
    gate.forceHalf = true;
    gate.forceHalf = false;
    const runs = Array.from({ length: 4 }, () => gate.allow(true));
    expect(runs.filter(Boolean).length).toBe(2);
  });
});
