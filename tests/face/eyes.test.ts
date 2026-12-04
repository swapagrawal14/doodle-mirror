import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { EyeTracker, LEFT_EYE, RIGHT_EYE, earFromLandmarks, eyeStateFromBlink, eyeStateFromEar } from '../../src/face/eyes';

/** 478 landmarks with both eyes at a given opening (EAR = opening / width). */
function faceWithEar(ear: number): { x: number; y: number }[] {
  const lm = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
  const width = 0.1;
  const half = (ear * width) / 2; // each vertical pair distance = ear * width
  for (const [idx, cx] of [
    [LEFT_EYE, 0.35],
    [RIGHT_EYE, 0.65],
  ] as const) {
    lm[idx[0]] = { x: cx - width / 2, y: 0.4 };
    lm[idx[3]] = { x: cx + width / 2, y: 0.4 };
    lm[idx[1]] = { x: cx - 0.02, y: 0.4 - half };
    lm[idx[5]] = { x: cx - 0.02, y: 0.4 + half };
    lm[idx[2]] = { x: cx + 0.02, y: 0.4 - half };
    lm[idx[4]] = { x: cx + 0.02, y: 0.4 + half };
  }
  return lm;
}

const noBlend = new Map<string, number>();

describe('EAR', () => {
  it('computes the aspect ratio from landmarks', () => {
    expect(earFromLandmarks(faceWithEar(0.3))).toBeCloseTo(0.3, 5);
    expect(earFromLandmarks(faceWithEar(0.1))).toBeCloseTo(0.1, 5);
  });
  it('returns null when landmarks are missing', () => {
    expect(earFromLandmarks([])).toBeNull();
  });
  it('maps thresholds to open, half, closed', () => {
    expect(eyeStateFromEar(CONFIG.EAR_OPEN + 0.01)).toBe('open');
    expect(eyeStateFromEar((CONFIG.EAR_OPEN + CONFIG.EAR_CLOSED) / 2)).toBe('half');
    expect(eyeStateFromEar(CONFIG.EAR_CLOSED - 0.01)).toBe('closed');
  });
  it('maps blink blendshapes', () => {
    expect(eyeStateFromBlink(0.05)).toBe('open');
    expect(eyeStateFromBlink(0.4)).toBe('half');
    expect(eyeStateFromBlink(0.9)).toBe('closed');
  });
});

describe('EyeTracker', () => {
  it('smooths EAR with an EMA so one noisy frame does not blink', () => {
    const t = new EyeTracker(() => 0.5);
    for (let i = 0; i < 10; i++) t.update({ landmarks: faceWithEar(0.3), blendshapes: noBlend }, i * 33);
    expect(t.update({ landmarks: faceWithEar(0.3), blendshapes: noBlend }, 400)).toBe('open');
    // One frame at EAR 0.1: smoothed = 0.2, which is half, not closed.
    expect(t.update({ landmarks: faceWithEar(0.1), blendshapes: noBlend }, 433)).toBe('half');
    // Staying closed settles on closed.
    let state = 'half';
    for (let i = 0; i < 6; i++) state = t.update({ landmarks: faceWithEar(0.1), blendshapes: noBlend }, 466 + i * 33);
    expect(state).toBe('closed');
  });

  it('falls back to eye blink blendshapes when landmarks are missing', () => {
    const t = new EyeTracker();
    const bs = new Map([
      ['eyeBlinkLeft', 0.9],
      ['eyeBlinkRight', 0.8],
    ]);
    expect(t.update({ landmarks: [], blendshapes: bs }, 0)).toBe('closed');
  });

  it('auto-blinks every 3 to 6 s when no face is tracked', () => {
    const t = new EyeTracker(() => 0); // always the minimum interval, 3 s
    expect(t.update(null, 0)).toBe('open');
    expect(t.update(null, 2900)).toBe('open');
    expect(t.update(null, 3000)).toBe('closed');
    expect(t.update(null, 3000 + CONFIG.AUTO_BLINK_MS + 1)).toBe('open');
    expect(t.update(null, 6000)).toBe('closed');
  });

  it('never blinks sooner than 3 s or later than 6 s apart', () => {
    let seed = 1;
    const rand = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const t = new EyeTracker(rand);
    const starts: number[] = [];
    let prev = 'open';
    for (let ms = 0; ms < 120000; ms += 10) {
      const s = t.update(null, ms);
      if (s === 'closed' && prev === 'open') starts.push(ms);
      prev = s;
    }
    for (let i = 1; i < starts.length; i++) {
      const gap = starts[i] - starts[i - 1];
      expect(gap).toBeGreaterThanOrEqual(3000 - 10);
      expect(gap).toBeLessThanOrEqual(6000 + 10);
    }
    expect(starts.length).toBeGreaterThan(15);
  });
});
