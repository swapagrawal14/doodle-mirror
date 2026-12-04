import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { BlinkDetector } from '../../src/triggers/blink';
import { LevelTrigger, browRaise, smileAmount } from '../../src/triggers/level';
import { WaveDetector, nextCostume } from '../../src/triggers/wave';
import { Triggers } from '../../src/triggers/triggers';
import { openHand, withPinch } from '../air/helpers';

/** Feeds a sequence of [timeMs, left, right] and returns the times at which it fired. */
function blinkRun(seq: Array<[number, number, number]>): number[] {
  const d = new BlinkDetector();
  return seq.filter(([t, l, r]) => d.update(l, r, t)).map(([t]) => t);
}

describe('BlinkDetector', () => {
  it('fires when both eyes close and reopen', () => {
    expect(blinkRun([[0, 0, 0], [33, 0.9, 0.9], [100, 0.9, 0.9], [166, 0.1, 0.1]])).toEqual([166]);
  });
  it('ignores a wink (one eye)', () => {
    expect(blinkRun([[0, 0, 0], [33, 0.9, 0.1], [100, 0.9, 0.1], [166, 0, 0]])).toEqual([]);
  });
  it('ignores a one frame spike shorter than the minimum', () => {
    expect(blinkRun([[0, 0, 0], [30, 0.9, 0.9], [40, 0, 0]])).toEqual([]);
  });
  it('ignores eyes held shut longer than the maximum', () => {
    expect(blinkRun([[0, 0, 0], [30, 0.9, 0.9], [30 + CONFIG.FX_BLINK_MAX_MS + 50, 0, 0]])).toEqual([]);
  });
  it('does not flicker: values between the thresholds neither close nor reopen', () => {
    const mid = (CONFIG.FX_BLINK_CLOSE + CONFIG.FX_BLINK_OPEN) / 2;
    expect(blinkRun([[0, 0, 0], [30, 0.9, 0.9], [100, mid, mid], [160, 0.9, 0.9], [220, 0, 0]])).toEqual([220]);
  });
  it('needs the eyes to open past the open threshold', () => {
    const mid = (CONFIG.FX_BLINK_CLOSE + CONFIG.FX_BLINK_OPEN) / 2;
    expect(blinkRun([[0, 0, 0], [30, 0.9, 0.9], [150, mid, mid]])).toEqual([]);
  });
  it('honours the cooldown and fires again after it', () => {
    const blink = (t: number): Array<[number, number, number]> => [[t, 0.9, 0.9], [t + 100, 0, 0]];
    const second = CONFIG.FX_BLINK_COOLDOWN_MS + 500;
    expect(blinkRun([[0, 0, 0], ...blink(30), ...blink(600), ...blink(second)])).toEqual([130, second + 100]);
  });
  it('reset drops a half seen blink', () => {
    const d = new BlinkDetector();
    d.update(0.9, 0.9, 0);
    d.reset();
    expect(d.update(0, 0, 100)).toBe(false);
  });
});

describe('LevelTrigger', () => {
  it('fires once on the rising edge and re-arms below the off level', () => {
    const t = new LevelTrigger(0.5, 0.3, 0);
    expect([0.2, 0.6, 0.7, 0.4, 0.45, 0.6].map((v, i) => t.update(v, i * 100))).toEqual([false, true, false, false, false, false]);
    expect(t.update(0.1, 700)).toBe(false);
    expect(t.update(0.9, 800)).toBe(true);
  });
  it('is strictly above the on level', () => {
    expect(new LevelTrigger(0.5, 0.3, 0).update(0.5, 0)).toBe(false);
  });
  it('waits for the cooldown even when re-armed', () => {
    const t = new LevelTrigger(0.5, 0.3, 1000);
    expect(t.update(0.9, 0)).toBe(true);
    t.update(0, 100);
    expect(t.update(0.9, 200)).toBe(false);
    expect(t.update(0.9, 1100)).toBe(true);
  });
  it('combines brow and smile blendshapes', () => {
    expect(browRaise(new Map([['browInnerUp', 1], ['browOuterUpLeft', 0.5], ['browOuterUpRight', 0.5]]))).toBeCloseTo(0.75);
    expect(smileAmount(new Map([['mouthSmileLeft', 0.8], ['mouthSmileRight', 0.4]]))).toBeCloseTo(0.6);
    expect(smileAmount(new Map())).toBe(0);
  });
});

/** x(t) as a sine of `cycles` full swings over `ms`, sampled at 30 fps. Returns the firing times. */
function waveRun(det: WaveDetector, amp: number, cycles: number, ms: number, t0 = 0, blocked = false): number[] {
  const fired: number[] = [];
  for (let t = 0; t <= ms; t += 33) {
    const x = 0.5 + amp * Math.sin((t / ms) * cycles * Math.PI * 2);
    if (det.update(x, blocked, t0 + t)) fired.push(t0 + t);
  }
  return fired;
}

describe('WaveDetector', () => {
  it('fires on a side to side wave', () => {
    expect(waveRun(new WaveDetector(), 0.12, 2.5, 1000).length).toBe(1);
  });
  it('ignores a slow drift in one direction', () => {
    const d = new WaveDetector();
    let fired = false;
    for (let t = 0; t < 3000; t += 33) fired = d.update(0.2 + t / 6000, false, t) || fired;
    expect(fired).toBe(false);
  });
  it('ignores jitter below the amplitude', () => {
    expect(waveRun(new WaveDetector(), CONFIG.FX_WAVE_AMPLITUDE * 0.3, 8, 1000)).toEqual([]);
  });
  it('ignores a single swing back and forth', () => {
    expect(waveRun(new WaveDetector(), 0.12, 1, 1000)).toEqual([]);
  });
  it('never fires while blocked (pinching), and drops the history', () => {
    const d = new WaveDetector();
    expect(waveRun(d, 0.12, 4, 1500, 0, true)).toEqual([]);
    // A half wave before the block does not carry over.
    const e = new WaveDetector();
    waveRun(e, 0.12, 1.6, 600);
    e.update(0.5, true, 700);
    expect(waveRun(e, 0.12, 0.6, 400, 750)).toEqual([]);
  });
  it('drops the history when the hand disappears', () => {
    const d = new WaveDetector();
    waveRun(d, 0.12, 1.6, 600);
    d.update(null, false, 650);
    expect(waveRun(d, 0.12, 0.6, 400, 700)).toEqual([]);
  });
  it('waits for the cooldown before the next wave', () => {
    const d = new WaveDetector();
    expect(waveRun(d, 0.12, 2.5, 1000).length).toBe(1);
    expect(waveRun(d, 0.12, 2.5, 800, 1100)).toEqual([]);
    expect(waveRun(d, 0.12, 2.5, 1000, CONFIG.FX_WAVE_COOLDOWN_MS + 1100).length).toBe(1);
  });
  it('ignores swings older than the window', () => {
    const d = new WaveDetector();
    // Three reversals spread over 6 seconds.
    expect(waveRun(d, 0.12, 3, 6000)).toEqual([]);
  });
});

describe('nextCostume', () => {
  const order = ['default', 'vampire', 'ghost'] as const;
  it('advances and wraps', () => {
    expect(nextCostume(order, 'default')).toBe('vampire');
    expect(nextCostume(order, 'ghost')).toBe('default');
  });
  it('starts at the first when the current one is not in the list', () => {
    expect(nextCostume(order, 'witch')).toBe('default');
  });
});

describe('Triggers', () => {
  const face = (o: Record<string, number>): Map<string, number> => new Map(Object.entries(o));
  it('reports jaw open, brows and smile from blendshapes', () => {
    const t = new Triggers();
    t.update(face({}), null, 1, 0);
    const e = t.update(face({ jawOpen: 0.8, browInnerUp: 0.9, browOuterUpLeft: 0.9, browOuterUpRight: 0.9, mouthSmileLeft: 0.9, mouthSmileRight: 0.9 }), null, 1, 100);
    expect([e.breath, e.brows, e.smile, e.blink, e.wave]).toEqual([true, true, true, false, false]);
  });
  it('does not fire jaw open at exactly 0.5', () => {
    const t = new Triggers();
    expect(t.update(face({ jawOpen: 0.5 }), null, 1, 0).breath).toBe(false);
  });
  it('treats a lost face as nothing happening', () => {
    const t = new Triggers();
    const e = t.update(null, null, 1, 0);
    expect(e.blink || e.breath || e.brows || e.smile).toBe(false);
  });
  it('does not wave while the hand pinches', () => {
    const t = new Triggers();
    let fired = false;
    for (let ms = 0; ms <= 1000; ms += 33) {
      const dx = 0.12 * Math.sin((ms / 1000) * 2.5 * Math.PI * 2);
      const hand = withPinch(openHand(), 0.2).map((p) => ({ x: p.x + dx, y: p.y }));
      fired = t.update(null, hand, 1, ms).wave || fired;
    }
    expect(fired).toBe(false);
  });
  it('waves with an open hand', () => {
    const t = new Triggers();
    let fired = false;
    for (let ms = 0; ms <= 1000; ms += 33) {
      const dx = 0.12 * Math.sin((ms / 1000) * 2.5 * Math.PI * 2);
      const hand = openHand().map((p) => ({ x: p.x + dx, y: p.y }));
      fired = t.update(null, hand, 1, ms).wave || fired;
    }
    expect(fired).toBe(true);
  });
});
