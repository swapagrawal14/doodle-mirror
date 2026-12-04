import { describe, expect, it } from 'vitest';
import { POSE_IDS } from '../../src/assets/manifest';
import { CONFIG } from '../../src/config';
import { createScores, scorePoses } from '../../src/pose/classifier';
import { FeatureExtractor } from '../../src/tracking/features';
import { createTrackingResult } from '../../src/tracking/types';
import { buildFrame, loadFixtures, type PoseFixture } from '../fixtures/build';

function scoreFixture(fx: PoseFixture, aspect = 1) {
  const ex = new FeatureExtractor();
  const result = createTrackingResult();
  let features = ex.compute(buildFrame(fx, aspect, 0, result), aspect);
  for (let i = 1; i < 12; i++) features = ex.compute(buildFrame(fx, aspect, i, result), aspect);
  return scorePoses(features, createScores());
}

const fixtures = loadFixtures();

describe('pose classifier fixtures', () => {
  it('has a fixture for every pose', () => {
    expect(fixtures.map((f) => f.pose).sort()).toEqual([...POSE_IDS].sort());
  });

  for (const fx of fixtures) {
    it(`${fx.pose} fixture scores its own pose highest with margin`, () => {
      const scores = scoreFixture(fx);
      const own = scores[fx.pose];
      for (const id of POSE_IDS) {
        if (id === fx.pose) continue;
        expect(own, `${fx.pose} vs ${id}: ${JSON.stringify(scores)}`).toBeGreaterThan(scores[id] + CONFIG.SWITCH_MARGIN);
      }
    });

    it(`${fx.pose} fixture is unchanged by video aspect ratio`, () => {
      const a = scoreFixture(fx, 1);
      const b = scoreFixture(fx, 4 / 3);
      for (const id of POSE_IDS) expect(b[id]).toBeCloseTo(a[id], 5);
    });
  }

  it('all scores are within 0..1', () => {
    for (const fx of fixtures) {
      for (const v of Object.values(scoreFixture(fx))) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('hand landmarks disambiguate', () => {
  const base = (name: string): PoseFixture => structuredClone(fixtures.find((f) => f.pose === name) as PoseFixture);

  it('point needs an index-only hand: an open hand at the same place is not point', () => {
    const fx = base('point');
    fx.hands = [{ side: 'right', shape: 'open' }];
    const s = scoreFixture(fx);
    expect(s.point).toBeLessThan(0.3);
  });

  it('thumbs_up needs the thumb up: a fist is not thumbs_up', () => {
    const fx = base('thumbs_up');
    fx.hands = [{ side: 'right', shape: 'fist' }];
    expect(scoreFixture(fx).thumbs_up).toBe(0);
  });

  it('a still raised hand does not wave', () => {
    const fx = base('wave');
    delete fx.oscillate;
    const s = scoreFixture(fx);
    expect(s.wave).toBeLessThan(0.4);
    expect(s.idle).toBeGreaterThan(s.wave);
  });
});

describe('pose landmarks only (no hand data)', () => {
  it('thumbs_up falls back to the pose thumb landmark', () => {
    const fx = structuredClone(fixtures.find((f) => f.pose === 'thumbs_up') as PoseFixture);
    delete fx.hands;
    fx.thumbAbove = 0.25;
    const s = scoreFixture(fx);
    expect(s.thumbs_up).toBeGreaterThan(0.4);
  });

  it('point still works without hands, at reduced confidence', () => {
    const fx = structuredClone(fixtures.find((f) => f.pose === 'point') as PoseFixture);
    delete fx.hands;
    const s = scoreFixture(fx);
    expect(s.point).toBeGreaterThan(0.3);
  });

  it('idle is never below the idle threshold', () => {
    for (const fx of fixtures) expect(scoreFixture(fx).idle).toBeGreaterThanOrEqual(CONFIG.IDLE_THRESHOLD);
  });
});
