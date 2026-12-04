import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { clampEuler, createEuler, eulerFromLandmarks, eulerFromMatrix, mirrorEuler } from '../../src/lens/head-pose';
import { createTrackingResult, type Landmark } from '../../src/tracking/types';

const deg = (d: number): number => (d * Math.PI) / 180;

/** Column major 4x4 of R = Ry(yaw) Rx(pitch) Rz(roll) times a uniform scale. */
function matrix(yaw: number, pitch: number, roll: number, scale = 1): Float32Array {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  const ry = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]];
  const rx = [[1, 0, 0], [0, cp, -sp], [0, sp, cp]];
  const rz = [[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]];
  const mul = (a: number[][], b: number[][]) => a.map((row) => [0, 1, 2].map((j) => row[0] * b[0][j] + row[1] * b[1][j] + row[2] * b[2][j]));
  const r = mul(mul(ry, rx), rz);
  const m = new Float32Array(16);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) m[j * 4 + i] = r[i][j] * scale;
  m[15] = 1;
  m[12] = 3; // translation must not matter
  return m;
}

describe('eulerFromMatrix', () => {
  it('returns zeros for identity', () => {
    const e = createEuler();
    expect(eulerFromMatrix(matrix(0, 0, 0), e)).toBe(true);
    expect(e.yaw).toBeCloseTo(0, 6);
    expect(e.pitch).toBeCloseTo(0, 6);
    expect(e.roll).toBeCloseTo(0, 6);
  });
  it('round trips yaw 30 and pitch -20', () => {
    const e = createEuler();
    eulerFromMatrix(matrix(deg(30), deg(-20), deg(5)), e);
    expect(e.yaw).toBeCloseTo(deg(30), 5);
    expect(e.pitch).toBeCloseTo(deg(-20), 5);
    expect(e.roll).toBeCloseTo(deg(5), 5);
  });
  it('ignores uniform scale', () => {
    const e = createEuler();
    eulerFromMatrix(matrix(deg(30), deg(-20), 0, 12.5), e);
    expect(e.yaw).toBeCloseTo(deg(30), 5);
    expect(e.pitch).toBeCloseTo(deg(-20), 5);
  });
  it('rejects a zero matrix', () => {
    expect(eulerFromMatrix(new Float32Array(16), createEuler())).toBe(false);
  });
});

describe('mirrorEuler', () => {
  it('flips yaw and roll and keeps pitch', () => {
    const e = { yaw: 0.4, pitch: -0.2, roll: 0.1 };
    mirrorEuler(e);
    expect(e).toEqual({ yaw: -0.4, pitch: -0.2, roll: -0.1 });
  });
  it('does nothing without the mirror (back camera)', () => {
    const e = { yaw: 0.4, pitch: -0.2, roll: 0.1 };
    mirrorEuler(e, false);
    expect(e).toEqual({ yaw: 0.4, pitch: -0.2, roll: 0.1 });
  });
});

describe('clampEuler', () => {
  it('limits yaw and pitch', () => {
    const e = { yaw: 2, pitch: -2, roll: 0 };
    clampEuler(e);
    expect(e.yaw).toBe(CONFIG.HEAD_MAX_YAW);
    expect(e.pitch).toBe(-CONFIG.HEAD_MAX_PITCH);
  });
});

/** Synthetic mirrored face: cheeks at +-0.1, eyes, nose and chin placed by yaw offset and nose height. */
function lms(noseDx: number, noseT: number): Landmark[] {
  const lm = createTrackingResult().face.landmarks;
  const put = (i: number, x: number, y: number): void => {
    lm[i].x = x;
    lm[i].y = y;
  };
  put(234, 0.4, 0.5);
  put(454, 0.6, 0.5);
  put(33, 0.45, 0.4);
  put(263, 0.55, 0.4);
  put(152, 0.5, 0.7);
  put(1, 0.5 + noseDx, 0.4 + noseT * 0.3); // 0.3 = chin height below the eye line
  return lm;
}

describe('eulerFromLandmarks', () => {
  it('is level with the nose centred at the neutral height', () => {
    const e = createEuler();
    expect(eulerFromLandmarks(lms(0, CONFIG.HEAD_PITCH_NEUTRAL_T), 100, 100, e)).toBe(true);
    expect(e.yaw).toBeCloseTo(0, 6);
    expect(e.pitch).toBeCloseTo(0, 6);
  });
  it('yaw follows the nose toward screen right and is symmetric', () => {
    const a = createEuler();
    const b = createEuler();
    eulerFromLandmarks(lms(0.05, 0.45), 100, 100, a);
    eulerFromLandmarks(lms(-0.05, 0.45), 100, 100, b);
    expect(a.yaw).toBeCloseTo(Math.asin(0.5), 6);
    expect(b.yaw).toBeCloseTo(-a.yaw, 9);
  });
  it('pitch grows when the nose sits lower', () => {
    const lo = createEuler();
    const hi = createEuler();
    eulerFromLandmarks(lms(0, 0.6), 100, 100, lo);
    eulerFromLandmarks(lms(0, 0.3), 100, 100, hi);
    expect(lo.pitch).toBeGreaterThan(0);
    expect(hi.pitch).toBeLessThan(0);
  });
  it('rejects zero cheek width', () => {
    const lm = lms(0, 0.45);
    lm[454] = { ...lm[234] };
    expect(eulerFromLandmarks(lm, 100, 100, createEuler())).toBe(false);
  });
});
