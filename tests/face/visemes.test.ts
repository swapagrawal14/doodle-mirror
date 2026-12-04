import { describe, expect, it } from 'vitest';
import type { Viseme } from '../../src/assets/manifest';
import { VisemeTracker, mapViseme } from '../../src/face/visemes';

const bs = (o: Record<string, number>): Map<string, number> => new Map(Object.entries(o));

const cases: [string, Record<string, number>, Viseme][] = [
  ['laugh: wide jaw and smile', { jawOpen: 0.7, mouthSmileLeft: 0.6, mouthSmileRight: 0.6 }, 'laugh'],
  ['O: funnel', { mouthFunnel: 0.5, jawOpen: 0.2 }, 'O'],
  ['O: pucker with jaw', { mouthPucker: 0.7, jawOpen: 0.1 }, 'O'],
  ['A: jaw open', { jawOpen: 0.5 }, 'A'],
  ['E: stretch with small jaw', { mouthStretchLeft: 0.5, mouthStretchRight: 0.5, jawOpen: 0.1 }, 'E'],
  ['smile: smile with closed jaw', { mouthSmileLeft: 0.6, mouthSmileRight: 0.6, jawOpen: 0.05 }, 'smile'],
  ['not O: pucker alone', { mouthPucker: 0.9 }, 'M'],
  ['not O: pucker with jaw at the limit', { mouthPucker: 0.9, jawOpen: 0.08 }, 'M'],
  ['not O: pucker at threshold with jaw', { mouthPucker: 0.6, jawOpen: 0.1 }, 'M'],
  ['not O: funnel just under 0.45', { mouthFunnel: 0.44 }, 'M'],
  ['O: funnel just over 0.45 with closed jaw', { mouthFunnel: 0.46 }, 'O'],
  ['M: neutral', { jawOpen: 0.02 }, 'M'],
  ['M: empty', {}, 'M'],
  ['laugh beats O', { jawOpen: 0.7, mouthSmileLeft: 0.6, mouthSmileRight: 0.6, mouthFunnel: 0.9 }, 'laugh'],
  ['O beats A', { jawOpen: 0.5, mouthFunnel: 0.5 }, 'O'],
  ['wide jaw without smile is A', { jawOpen: 0.8 }, 'A'],
];

describe('mapViseme', () => {
  for (const [name, input, expected] of cases) {
    it(name, () => expect(mapViseme(bs(input))).toBe(expected));
  }
});

describe('VisemeTracker', () => {
  it('holds each viseme at least 2 frames', () => {
    const t = new VisemeTracker();
    const a = bs({ jawOpen: 0.5 });
    const m = bs({ jawOpen: 0.0 });
    const out: Viseme[] = [];
    // Alternate every frame: the output must not chatter every frame.
    for (let i = 0; i < 10; i++) out.push(t.update(i % 2 === 0 ? a : m));
    let run = 1;
    const runs: number[] = [];
    for (let i = 1; i < out.length; i++) {
      if (out[i] === out[i - 1]) run++;
      else {
        runs.push(run);
        run = 1;
      }
    }
    for (const r of runs) expect(r).toBeGreaterThanOrEqual(2);
  });

  it('starts neutral, not smiling', () => {
    expect(new VisemeTracker().current).toBe('M');
  });

  it('holds the last viseme for 300 ms when the face is lost, then goes neutral', () => {
    const t = new VisemeTracker();
    for (let i = 0; i < 4; i++) t.update(bs({ mouthFunnel: 0.8 }), i * 33);
    expect(t.current).toBe('O');
    expect(t.update(null, 1000)).toBe('O');
    expect(t.update(null, 1299)).toBe('O');
    expect(t.update(null, 1300)).toBe('M');
    expect(t.update(null, 2000)).toBe('M');
  });

  it('treats a covered face like a lost face and ignores its blendshapes', () => {
    const t = new VisemeTracker();
    for (let i = 0; i < 4; i++) t.update(bs({ mouthSmileLeft: 0.8, mouthSmileRight: 0.8 }), i * 33);
    expect(t.current).toBe('smile');
    expect(t.update(bs({ jawOpen: 0.9 }), 1000, true)).toBe('smile');
    expect(t.update(bs({ jawOpen: 0.9 }), 1200, true)).toBe('smile');
    expect(t.update(bs({ jawOpen: 0.9 }), 1300, true)).toBe('M');
  });

  it('restarts the hold timer after the face returns', () => {
    const t = new VisemeTracker();
    for (let i = 0; i < 4; i++) t.update(bs({ mouthFunnel: 0.8 }), i * 33);
    t.update(null, 1000);
    for (let i = 0; i < 4; i++) t.update(bs({ mouthFunnel: 0.8 }), 1100 + i * 33);
    expect(t.update(null, 1400)).toBe('O');
    expect(t.update(null, 1700)).toBe('M');
  });
});
