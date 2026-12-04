import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { ARM_LANDMARKS, RigSolver, boneAngle, easeWeight, shoulderTilt, type PoseLandmark } from '../../src/rig/solver';

/** Frames (33 ms) for a lost bone to hold and then ease fully to rest. */
const settle = Math.ceil((CONFIG.RIG_HOLD_MS + CONFIG.REST_EASE_MS) / 33) + 2;
const deg = (r: number): number => (r * 180) / Math.PI;

function blank(): PoseLandmark[] {
  return Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 1 }));
}

/** Upright person: shoulders 11 (screen left) and 12 (screen right), arms hanging straight down. */
function upright(): PoseLandmark[] {
  const lm = blank();
  lm[11] = { x: 0.4, y: 0.4, visibility: 1 };
  lm[12] = { x: 0.6, y: 0.4, visibility: 1 };
  lm[13] = { x: 0.4, y: 0.55, visibility: 1 };
  lm[14] = { x: 0.6, y: 0.55, visibility: 1 };
  lm[15] = { x: 0.4, y: 0.7, visibility: 1 };
  lm[16] = { x: 0.6, y: 0.7, visibility: 1 };
  return lm;
}

describe('boneAngle', () => {
  it('is 0 for a bone hanging straight down (rest)', () => {
    expect(boneAngle(0.5, 0.4, 0.5, 0.7)).toBeCloseTo(0, 6);
  });
  it('is +90 toward screen right, -90 toward screen left, 180 up', () => {
    expect(deg(boneAngle(0.5, 0.5, 0.8, 0.5))).toBeCloseTo(90, 5);
    expect(deg(boneAngle(0.5, 0.5, 0.2, 0.5))).toBeCloseTo(-90, 5);
    expect(Math.abs(deg(boneAngle(0.5, 0.5, 0.5, 0.2)))).toBeCloseTo(180, 5);
  });
  it('corrects x by the video aspect ratio', () => {
    // dx = dy = 0.1 in normalized units is 45 degrees only for a square frame.
    expect(deg(boneAngle(0.5, 0.5, 0.6, 0.6, 1))).toBeCloseTo(45, 5);
    expect(deg(boneAngle(0.5, 0.5, 0.6, 0.6, 16 / 9))).toBeGreaterThan(55);
  });
});

describe('mirroring', () => {
  it('maps landmarks 11/13/15 to the screen-left arm and 12/14/16 to the screen-right arm', () => {
    expect(ARM_LANDMARKS.L).toEqual({ shoulder: 11, elbow: 13, wrist: 15 });
    expect(ARM_LANDMARKS.R).toEqual({ shoulder: 12, elbow: 14, wrist: 16 });
  });
  it('raising the user right hand out to the screen right bends only the right arm', () => {
    const lm = upright();
    lm[14] = { x: 0.8, y: 0.4, visibility: 1 }; // elbow straight out to the screen right
    lm[16] = { x: 0.8, y: 0.2, visibility: 1 }; // forearm up
    const s = new RigSolver();
    let pose = s.update(lm, 1, 0);
    for (let i = 1; i <= 15; i++) pose = s.update(lm, 1, i * 33);
    expect(deg(pose.R.upper)).toBeCloseTo(90, 3);
    expect(Math.abs(deg(pose.R.fore))).toBeCloseTo(180, 3);
    expect(pose.L.upper).toBeCloseTo(0, 6);
  });
});

describe('RigSolver', () => {
  it('rests at zero for an upright pose', () => {
    const pose = new RigSolver().update(upright(), 1, 0);
    expect(pose.L.upper).toBeCloseTo(0, 6);
    expect(pose.R.fore).toBeCloseTo(0, 6);
    expect(pose.lean).toBeCloseTo(0, 6);
    expect(pose.shouldersVisible).toBe(true);
  });

  it('eases a low-visibility wrist back to rest over REST_EASE_MS, not instantly', () => {
    const s = new RigSolver();
    const lm = upright();
    lm[16] = { x: 0.8, y: 0.55, visibility: 1 };
    let t = 0;
    s.update(lm, 1, t);
    for (let i = 0; i < 20; i++) s.update(lm, 1, (t += 33));
    const tracked = s.pose.R.fore;
    expect(deg(tracked)).toBeGreaterThan(80);
    lm[16].visibility = 0.1;
    // Holds through RIG_HOLD_MS, then eases.
    for (let i = 0; i < Math.floor(CONFIG.RIG_HOLD_MS / 33) - 1; i++) s.update(lm, 1, (t += 33));
    expect(s.pose.R.fore).toBeCloseTo(tracked, 6);
    for (let i = 0; i < 3; i++) s.update(lm, 1, (t += 33));
    expect(s.pose.R.fore).toBeGreaterThan(0.5 * tracked);
    expect(s.pose.R.fore).toBeLessThan(tracked);
    const steps = Math.ceil(CONFIG.REST_EASE_MS / 33) + 1;
    for (let i = 0; i < steps; i++) s.update(lm, 1, (t += 33));
    expect(s.pose.R.fore).toBeCloseTo(0, 6);
    // The upper arm keeps following.
    expect(s.pose.R.upper).toBeCloseTo(0, 6);
  });

  it('eases both bones when the elbow is not visible', () => {
    const s = new RigSolver();
    const lm = upright();
    lm[14] = { x: 0.8, y: 0.4, visibility: 1 };
    lm[16] = { x: 0.8, y: 0.6, visibility: 1 };
    let t = 0;
    for (let i = 0; i < 10; i++) s.update(lm, 1, (t += 33));
    lm[14].visibility = 0;
    for (let i = 0; i < settle; i++) s.update(lm, 1, (t += 33));
    expect(s.pose.R.upper).toBeCloseTo(0, 6);
    expect(s.pose.R.fore).toBeCloseTo(0, 6);
  });

  it('rests the arms when the shoulders are not visible (close-up selfie)', () => {
    const s = new RigSolver();
    const lm = upright();
    lm[14] = { x: 0.8, y: 0.4, visibility: 1 };
    let t = 0;
    for (let i = 0; i < 10; i++) s.update(lm, 1, (t += 33));
    expect(s.pose.R.upper).not.toBe(0);
    lm[11].visibility = 0.1;
    lm[12].visibility = 0.1;
    for (let i = 0; i < settle; i++) s.update(lm, 1, (t += 33));
    expect(s.pose.shouldersVisible).toBe(false);
    expect(s.pose.R.upper).toBeCloseTo(0, 6);
    expect(s.pose.lean).toBeCloseTo(0, 6);
    s.update(null, 1, t + 33);
    expect(s.pose.L.upper).toBeCloseTo(0, 6);
  });

  it('holds the pose for RIG_HOLD_MS after wrist visibility drops, with the elbow still visible (hand above head)', () => {
    const s = new RigSolver();
    const lm = upright();
    lm[14] = { x: 0.6, y: 0.3, visibility: 1 };
    lm[16] = { x: 0.6, y: 0.1, visibility: 1 }; // hand above head
    let t = 0;
    for (let i = 0; i < 20; i++) s.update(lm, 1, (t += 33));
    const fore = s.pose.R.fore;
    const upper = s.pose.R.upper;
    expect(Math.abs(deg(fore))).toBeCloseTo(180, 3);
    lm[16].visibility = 0.1;
    const start = t;
    while (t - start < CONFIG.RIG_HOLD_MS - 33) {
      s.update(lm, 1, (t += 33));
      expect(s.pose.R.fore).toBeCloseTo(fore, 6);
      expect(s.pose.R.upper).toBeCloseTo(upper, 6);
    }
    while (t - start < CONFIG.RIG_HOLD_MS + CONFIG.REST_EASE_MS + 66) s.update(lm, 1, (t += 33));
    expect(s.pose.R.fore).toBeCloseTo(0, 6);
  });

  it('re-acquiring after a lost spell restarts cleanly without sweeping from the stale angle', () => {
    const s = new RigSolver();
    const lm = upright();
    lm[16] = { x: 0.8, y: 0.55, visibility: 1 };
    let t = 0;
    for (let i = 0; i < 20; i++) s.update(lm, 1, (t += 33));
    lm[16].visibility = 0;
    for (let i = 0; i < settle; i++) s.update(lm, 1, (t += 33));
    expect(s.pose.R.fore).toBeCloseTo(0, 6);
    lm[16] = { x: 0.6, y: 0.7, visibility: 1 };
    s.update(lm, 1, (t += 33));
    // Target is straight down (0); the filter restarted there, so no residual of the old ~90 deg.
    expect(s.pose.R.fore).toBeCloseTo(0, 6);
    // Re-acquire during the hold keeps the weight at 1.
    lm[16] = { x: 0.8, y: 0.55, visibility: 1 };
    for (let i = 0; i < 40; i++) s.update(lm, 1, (t += 33));
    const tracked = s.pose.R.fore;
    lm[16].visibility = 0;
    for (let i = 0; i < 5; i++) s.update(lm, 1, (t += 33));
    lm[16].visibility = 1;
    s.update(lm, 1, (t + 33));
    expect(s.pose.R.fore).toBeCloseTo(tracked, 1);
  });

  it('keeps the filter history for a short dropout and resets only after the hold expired', () => {
    const s = new RigSolver();
    const lm = upright();
    lm[16] = { x: 0.8, y: 0.55, visibility: 1 };
    let t = 0;
    for (let i = 0; i < 30; i++) s.update(lm, 1, (t += 33));
    const bone = (s as unknown as { bones: { R: { fore: { lostMs: number; filter: { reset: () => void } } } } }).bones.R.fore;
    let resets = 0;
    const reset = bone.filter.reset.bind(bone.filter);
    bone.filter.reset = () => {
      resets++;
      reset();
    };
    lm[16].visibility = 0;
    s.update(lm, 1, (t += 33));
    lm[16].visibility = 1;
    s.update(lm, 1, (t += 33));
    expect(resets).toBe(0);
    lm[16].visibility = 0;
    for (let i = 0; i < Math.ceil(CONFIG.RIG_HOLD_MS / 33) + 2; i++) s.update(lm, 1, (t += 33));
    lm[16].visibility = 1;
    s.update(lm, 1, (t + 33));
    expect(resets).toBe(1);
  });

  it('uses the lowered visibility threshold', () => {
    expect(CONFIG.RIG_VISIBILITY_MIN).toBe(0.3);
    const s = new RigSolver();
    const lm = upright();
    lm[16] = { x: 0.8, y: 0.55, visibility: 0.4 };
    let t = 0;
    for (let i = 0; i < 20; i++) s.update(lm, 1, (t += 33));
    expect(deg(s.pose.R.fore)).toBeGreaterThan(80);
  });

  it('clamps lean to +/-LEAN_MAX_DEG, clockwise positive', () => {
    const s = new RigSolver();
    const lm = upright();
    lm[12].y = 0.6; // right shoulder far lower than the left
    let t = 0;
    for (let i = 0; i < 60; i++) s.update(lm, 1, (t += 33));
    expect(deg(s.pose.lean)).toBeCloseTo(CONFIG.LEAN_MAX_DEG, 3);
    const s2 = new RigSolver();
    lm[12].y = 0.4;
    lm[11].y = 0.6;
    t = 0;
    for (let i = 0; i < 60; i++) s2.update(lm, 1, (t += 33));
    expect(deg(s2.pose.lean)).toBeCloseTo(-CONFIG.LEAN_MAX_DEG, 3);
  });

  it('bobs up when the shoulders rise above their baseline, within the clamp', () => {
    const s = new RigSolver();
    const lm = upright();
    let t = 0;
    for (let i = 0; i < 30; i++) s.update(lm, 1, (t += 33));
    expect(s.pose.bob).toBeCloseTo(0, 3);
    lm[11].y = lm[12].y = 0.35;
    for (let i = 0; i < 10; i++) s.update(lm, 1, (t += 33));
    expect(s.pose.bob).toBeLessThan(0);
    lm[11].y = lm[12].y = -5;
    for (let i = 0; i < 10; i++) s.update(lm, 1, (t += 33));
    expect(s.pose.bob).toBeGreaterThanOrEqual(-CONFIG.BOB_MAX_PX);
  });
});

describe('helpers', () => {
  it('easeWeight moves linearly and stops at the target', () => {
    expect(easeWeight(1, 0, 150, 300)).toBeCloseTo(0.5, 6);
    expect(easeWeight(0.1, 0, 150, 300)).toBe(0);
    expect(easeWeight(0, 1, 3000, 300)).toBe(1);
  });
  it('shoulderTilt is positive when the screen-right shoulder is lower', () => {
    const l = { x: 0.4, y: 0.4, visibility: 1 };
    const r = { x: 0.6, y: 0.5, visibility: 1 };
    expect(shoulderTilt(l, r)).toBeGreaterThan(0);
  });
});
