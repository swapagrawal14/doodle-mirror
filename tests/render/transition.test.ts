import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { computeLayout } from '../../src/render/layout';
import { fitAspect, fitStage } from '../../src/render/stage';
import { createTransitionSample, sampleTransition, transitionDuration } from '../../src/render/transition';

describe('cut transition', () => {
  const s = createTransitionSample();

  it('starts with an anticipation squash on the outgoing pose only', () => {
    sampleTransition('cut', 0, s);
    expect(s.showOutgoing).toBe(true);
    expect(s.showIncoming).toBe(false);
    expect(s.outScaleX).toBeCloseTo(1);
    sampleTransition('cut', CONFIG.ANTICIPATION_MS - 1, s);
    expect(s.outScaleX).toBeCloseTo(CONFIG.ANTICIPATION_SCALE[0], 1);
    expect(s.outScaleY).toBeCloseTo(CONFIG.ANTICIPATION_SCALE[1], 1);
  });

  it('cuts on the beat: never shows both poses', () => {
    for (let t = 0; t < 400; t += 5) {
      sampleTransition('cut', t, s);
      expect(s.showOutgoing && s.showIncoming).toBe(false);
      expect(s.outAlpha).toBe(1);
      expect(s.inAlpha).toBe(1);
    }
  });

  it('warps the incoming pose from (1.04, 0.96) to (1, 1) and finishes inside 250 ms', () => {
    sampleTransition('cut', CONFIG.ANTICIPATION_MS, s);
    expect(s.showIncoming).toBe(true);
    expect(s.inScaleX).toBeCloseTo(CONFIG.WARP_START_SCALE[0]);
    expect(s.inScaleY).toBeCloseTo(CONFIG.WARP_START_SCALE[1]);
    sampleTransition('cut', transitionDuration('cut'), s);
    expect(s.inScaleX).toBeCloseTo(1);
    expect(s.inScaleY).toBeCloseTo(1);
    expect(s.bobY).toBeCloseTo(0);
    expect(s.done).toBe(true);
    expect(transitionDuration('cut')).toBeLessThanOrEqual(250);
  });

  it('is not done mid-way', () => {
    sampleTransition('cut', 100, s);
    expect(s.done).toBe(false);
  });
});

describe('crossfade transition', () => {
  const s = createTransitionSample();
  it('blends alphas within 120 ms and ends on the incoming pose', () => {
    sampleTransition('crossfade', 0, s);
    expect(s.outAlpha).toBeCloseTo(1);
    expect(s.inAlpha).toBeCloseTo(0);
    sampleTransition('crossfade', CONFIG.CROSSFADE_MS / 2, s);
    expect(s.outAlpha + s.inAlpha).toBeCloseTo(1);
    sampleTransition('crossfade', CONFIG.CROSSFADE_MS, s);
    expect(s.showOutgoing).toBe(false);
    expect(s.inAlpha).toBeCloseTo(1);
    expect(s.done).toBe(true);
    expect(CONFIG.CROSSFADE_MS).toBeLessThanOrEqual(120);
  });
});

describe('layout', () => {
  it('uses one scale and floor line from the manifest canvas', () => {
    const l = computeLayout({ w: 1024, h: 1536, floorY: 1490 });
    expect(l.scale).toBeCloseTo((CONFIG.CHARACTER_HEIGHT_FRACTION * CONFIG.STAGE_H) / 1536);
    expect(l.floorLineY).toBeCloseTo(CONFIG.FLOOR_FRACTION * CONFIG.STAGE_H);
    expect(l.centreX).toBe(CONFIG.STAGE_W / 2);
  });
  it('fits the 9:16 stage into any box', () => {
    expect(fitStage(540, 2000)).toEqual({ w: 540, h: 960 });
    expect(fitStage(2000, 960)).toEqual({ w: 540, h: 960 });
  });
  it('fits the lens canvas by its own aspect ratio', () => {
    expect(fitAspect(4 / 3, 800, 1000)).toEqual({ w: 800, h: 600 });
    expect(fitAspect(4 / 3, 2000, 300)).toEqual({ w: 400, h: 300 });
    expect(fitAspect(9 / 16, 1000, 800)).toEqual({ w: 450, h: 800 });
    expect(fitAspect(0, 100, 100)).toEqual({ w: 0, h: 0 });
  });
});
