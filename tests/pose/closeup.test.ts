import { describe, expect, it } from 'vitest';
import { CONFIG, POSE_CONFIG } from '../../src/config';
import { createScores, scorePoses, type PoseScores } from '../../src/pose/classifier';
import { DEFAULT_HYSTERESIS, Hysteresis } from '../../src/pose/hysteresis';
import { FeatureExtractor } from '../../src/tracking/features';
import { createTrackingResult, type TrackingResult } from '../../src/tracking/types';
import { handPoints, type HandShape } from '../fixtures/build';

/** Head-only selfie: nose at (0.5, 0.45), face 0.2 wide, so estimated shoulder width is 0.52. */
const NOSE: [number, number] = [0.5, 0.45];
const FACE_W = 0.2;
const SW = FACE_W * POSE_CONFIG.CLOSEUP_SHOULDER_PER_FACE;

interface Hand {
  /** Wrist in image coordinates (x mirrored). */
  at: [number, number];
  shape?: HandShape;
}

function frame(hands: Hand[], opts: { face?: boolean; shoulderVis?: number; pose?: boolean } = {}): TrackingResult {
  const r = createTrackingResult();
  r.hasFace = opts.face ?? true;
  r.face.landmarks[1] = { x: NOSE[0], y: NOSE[1], z: 0, visibility: 1 };
  r.face.landmarks[234] = { x: NOSE[0] - FACE_W / 2, y: NOSE[1], z: 0, visibility: 1 };
  r.face.landmarks[454] = { x: NOSE[0] + FACE_W / 2, y: NOSE[1], z: 0, visibility: 1 };
  r.hasPose = opts.pose ?? true;
  for (const lm of r.pose) lm.visibility = 0;
  r.pose[11].visibility = opts.shoulderVis ?? 0.1;
  r.pose[12].visibility = opts.shoulderVis ?? 0.1;
  r.handCount = 0;
  for (const h of hands) {
    const rel = handPoints(h.shape ?? 'open');
    const lms = r.hands[r.handCount++].landmarks;
    for (let i = 0; i < 21; i++) {
      lms[i].x = h.at[0] + rel[i][0] * SW;
      lms[i].y = h.at[1] + rel[i][1] * SW;
      lms[i].visibility = 1;
    }
  }
  return r;
}

function run(make: (i: number) => TrackingResult, frames = 12): { scores: PoseScores; ex: FeatureExtractor } {
  const ex = new FeatureExtractor();
  let scores = createScores();
  for (let i = 0; i < frames; i++) scores = { ...scorePoses(ex.compute(make(i), 1), createScores()) };
  return { scores, ex };
}

const BESIDE_HEAD: [number, number] = [NOSE[0] + 0.3, NOSE[1] + 0.02];

describe('close-up fallback', () => {
  it('is used when shoulders are below the visibility threshold and the face is tracked', () => {
    const f = new FeatureExtractor().compute(frame([]), 1);
    expect(f.valid).toBe(true);
    expect(f.closeUp).toBe(true);
    expect(f.faceW).toBeCloseTo(1 / POSE_CONFIG.CLOSEUP_SHOULDER_PER_FACE, 5);
  });

  it('is not used without a tracked face', () => {
    expect(new FeatureExtractor().compute(frame([], { face: false }), 1).valid).toBe(false);
  });

  it('is not used when shoulders are visible at the lowered threshold (0.35)', () => {
    expect(POSE_CONFIG.MIN_SHOULDER_VISIBILITY).toBe(0.35);
    const r = frame([], { shoulderVis: 0.4 });
    for (const i of [11, 12]) {
      r.pose[i].x = i === 11 ? 0.3 : 0.7;
      r.pose[i].y = 0.8;
    }
    expect(new FeatureExtractor().compute(r, 1).closeUp).toBe(false);
  });

  it('works when the pose landmarker finds nothing but the face is tracked', () => {
    const f = new FeatureExtractor().compute(frame([], { pose: false }), 1);
    expect(f.valid && f.closeUp).toBe(true);
  });

  it('classifies a hand over the nose as facepalm', () => {
    const { scores } = run(() => frame([{ at: [NOSE[0], NOSE[1] + 0.04] }]));
    expect(scores.facepalm).toBeGreaterThan(0.8);
    expect(scores.facepalm).toBeGreaterThan(scores.wave + CONFIG.SWITCH_MARGIN);
    expect(scores.facepalm).toBeGreaterThan(scores.hands_up + CONFIG.SWITCH_MARGIN);
    expect(scores.facepalm).toBeGreaterThan(scores.idle + CONFIG.SWITCH_MARGIN);
  });

  it('classifies an open hand beside the head moving sideways as wave', () => {
    const { scores } = run((i) => frame([{ at: [BESIDE_HEAD[0] + 0.12 * Math.sin(i * 1.2), BESIDE_HEAD[1]] }]));
    expect(scores.wave).toBeGreaterThan(0.7);
    expect(scores.wave).toBeGreaterThan(scores.facepalm + CONFIG.SWITCH_MARGIN);
    expect(scores.wave).toBeGreaterThan(scores.hands_up + CONFIG.SWITCH_MARGIN);
    expect(scores.wave).toBeGreaterThan(scores.idle + CONFIG.SWITCH_MARGIN);
  });

  it('does not call a still hand beside the head a strong wave', () => {
    const moving = run((i) => frame([{ at: [BESIDE_HEAD[0] + 0.12 * Math.sin(i * 1.2), BESIDE_HEAD[1]] }]));
    const still = run(() => frame([{ at: BESIDE_HEAD }]));
    expect(still.scores.wave).toBeLessThan(moving.scores.wave);
  });

  it('classifies a hand above the head as hands_up, not wave', () => {
    const { scores } = run((i) => frame([{ at: [NOSE[0] + 0.25 + 0.05 * Math.sin(i * 1.2), NOSE[1] - 0.45] }]));
    expect(scores.hands_up).toBeGreaterThan(0.8);
    expect(scores.hands_up).toBeGreaterThan(scores.wave + CONFIG.SWITCH_MARGIN);
    expect(scores.hands_up).toBeGreaterThan(scores.facepalm + CONFIG.SWITCH_MARGIN);
  });

  it('stays idle with no hands and never scores shoulder-only poses', () => {
    const { scores } = run(() => frame([]));
    expect(scores.idle).toBe(1);
    expect(scores.point + scores.thumbs_up + scores.open_arms + scores.dab).toBe(0);
  });

  it('a hand entering from the side does not read as a wave from stale history', () => {
    const { ex } = run(() => frame([]), 10);
    const f = ex.compute(frame([{ at: BESIDE_HEAD }]), 1);
    expect(f.right.xRange).toBe(0);
  });

  it('flags faceCovered for a hand over the face but not for one beside it', () => {
    const ex = new FeatureExtractor();
    expect(ex.compute(frame([{ at: [NOSE[0], NOSE[1] + 0.04] }]), 1).faceCovered).toBe(true);
    expect(ex.compute(frame([{ at: BESIDE_HEAD }]), 1).faceCovered).toBe(false);
    expect(ex.compute(frame([]), 1).faceCovered).toBe(false);
  });

  it('confirms a steady close-up facepalm after CONFIRM_FRAMES (4) frames', () => {
    expect(CONFIG.CONFIRM_FRAMES).toBe(4);
    const ex = new FeatureExtractor();
    const h = new Hysteresis({ ...DEFAULT_HYSTERESIS, minHoldFrames: 0 });
    let changedAt = -1;
    for (let i = 0; i < 20 && changedAt < 0; i++) {
      const s = scorePoses(ex.compute(frame([{ at: [NOSE[0], NOSE[1] + 0.04] }]), 1), createScores());
      if (h.update(s).changed) changedAt = i;
    }
    expect(h.current).toBe('facepalm');
    expect(changedAt).toBe(3);
  });
});
