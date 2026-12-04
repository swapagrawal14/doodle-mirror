import { describe, expect, it } from 'vitest';
import { FeatureExtractor } from '../../src/tracking/features';
import { createTrackingResult } from '../../src/tracking/types';
import { buildFrame, loadFixtures } from '../fixtures/build';

const fx = (name: string) => loadFixtures().find((f) => f.pose === name)!;

describe('FeatureExtractor', () => {
  it('is invalid without a pose or with hidden shoulders', () => {
    const ex = new FeatureExtractor();
    const r = createTrackingResult();
    expect(ex.compute(r, 1).valid).toBe(false);
    buildFrame(fx('idle'), 1, 0, r);
    r.pose[11].visibility = 0.1;
    expect(ex.compute(r, 1).valid).toBe(false);
  });

  it('normalises by shoulder width around the shoulder midpoint', () => {
    const ex = new FeatureExtractor();
    const f = ex.compute(buildFrame(fx('hands_up'), 1.5), 1.5);
    expect(f.valid).toBe(true);
    expect(f.left.wx).toBeCloseTo(-0.6, 5);
    expect(f.left.wy).toBeCloseTo(-2.0, 5);
    expect(f.right.aboveNose).toBeCloseTo(1.1, 5);
  });

  it('measures wrist x range from the ring buffer (wave)', () => {
    const ex = new FeatureExtractor();
    const r = createTrackingResult();
    const wave = fx('wave');
    let f = ex.compute(buildFrame(wave, 1, 0, r), 1);
    expect(f.right.xRange).toBe(0);
    for (let i = 1; i < 12; i++) f = ex.compute(buildFrame(wave, 1, i, r), 1);
    expect(f.right.xRange).toBeGreaterThan(0.3);
    expect(f.left.xRange).toBeCloseTo(0, 5);
  });

  it('reads finger shapes from hand landmarks and assigns hands to the nearest wrist', () => {
    const ex = new FeatureExtractor();
    const point = ex.compute(buildFrame(fx('point')), 1);
    expect(point.right.hasHand).toBe(true);
    expect(point.left.hasHand).toBe(false);
    expect(point.right.hand.indexOnly).toBe(true);
    expect(point.right.hand.thumbUp).toBe(false);
    const thumb = new FeatureExtractor().compute(buildFrame(fx('thumbs_up')), 1);
    expect(thumb.right.hand.thumbUp).toBe(true);
    expect(thumb.right.hand.indexOnly).toBe(false);
    const open = new FeatureExtractor().compute(buildFrame(fx('wave')), 1);
    expect(open.right.hand.palmOpen).toBe(true);
  });

  it('treats an off-frame wrist as hanging down', () => {
    const ex = new FeatureExtractor();
    const r = buildFrame(fx('idle'));
    r.pose[15].visibility = 0;
    const f = ex.compute(r, 1);
    expect(f.left.wy).toBeGreaterThan(1);
  });
});
