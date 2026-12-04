import { describe, expect, it } from 'vitest';
import { eulerFromMatrix, createEuler } from '../../src/lens/head-pose';
import { MatrixFilter } from '../../src/lens/matrix-filter';

/** Column major 4x4 from yaw (about y), scale s and translation. */
function mat(yaw: number, s = 1, tx = 0, ty = 0, tz = -40, roll = 0): number[] {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cr = Math.cos(roll), sr = Math.sin(roll);
  // R = Ry(yaw) Rz(roll)
  const r = [
    [cy * cr, -cy * sr, sy],
    [sr, cr, 0],
    [-sy * cr, sy * sr, cy],
  ];
  return [r[0][0] * s, r[1][0] * s, r[2][0] * s, 0, r[0][1] * s, r[1][1] * s, r[2][1] * s, 0, r[0][2] * s, r[1][2] * s, r[2][2] * s, 0, tx, ty, tz, 1];
}
function noise(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return (s / 4294967296) * 2 - 1;
  };
}
const std = (a: number[]): number => {
  const m = a.reduce((x, y) => x + y, 0) / a.length;
  return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length);
};

describe('MatrixFilter', () => {
  it('reduces rotation and translation jitter at rest', () => {
    const f = new MatrixFilter();
    const rnd = noise(3);
    const out = new Float32Array(16);
    const e = createEuler();
    const inYaw: number[] = [], outYaw: number[] = [], inX: number[] = [], outX: number[] = [];
    for (let i = 0; i < 300; i++) {
      const m = mat(0.3 + rnd() * 0.04, 1, rnd() * 0.4);
      f.filter(m, i * 33, out);
      if (i < 30) continue;
      eulerFromMatrix(m, e);
      inYaw.push(e.yaw);
      inX.push(m[12]);
      eulerFromMatrix(out, e);
      outYaw.push(e.yaw);
      outX.push(out[12]);
    }
    expect(std(outYaw)).toBeLessThan(std(inYaw) * 0.5);
    expect(std(outX)).toBeLessThan(std(inX) * 0.5);
  });

  it('keeps the lag under fast motion bounded', () => {
    const f = new MatrixFilter();
    const out = new Float32Array(16);
    const e = createEuler();
    let lag = 0;
    for (let i = 0; i < 90; i++) {
      const yaw = i * 0.03; // 0.9 rad/s sweep
      f.filter(mat(yaw), i * 33, out);
      eulerFromMatrix(out, e);
      if (i > 30) lag = Math.max(lag, yaw - e.yaw);
    }
    expect(lag).toBeGreaterThan(0);
    expect(lag).toBeLessThan(0.15);
  });

  it('never flips the quaternion sign and passes through a 180 degree roll', () => {
    const f = new MatrixFilter();
    const out = new Float32Array(16);
    let prevW = 1;
    for (let i = 0; i < 200; i++) {
      // Roll sweeps through 180 degrees where the raw quaternion sign can flip.
      f.filter(mat(0, 1, 0, 0, -40, 2.8 + i * 0.003), i * 33, out);
      const q = f.quaternion;
      if (i > 0) {
        const dot = q[3] * prevW;
        expect(Math.abs(q[3] - prevW)).toBeLessThan(0.2);
        expect(dot).toBeGreaterThan(-1);
      }
      prevW = q[3];
      expect(Math.hypot(q[0], q[1], q[2], q[3])).toBeCloseTo(1, 5);
    }
  });

  it('keeps scale and rejects a degenerate matrix', () => {
    const f = new MatrixFilter();
    const out = new Float32Array(16);
    expect(f.filter(mat(0.1, 1.5), 0, out)).toBe(true);
    expect(Math.hypot(out[0], out[1], out[2])).toBeCloseTo(1.5, 4);
    out.fill(7);
    expect(f.filter(new Array(16).fill(0), 33, out)).toBe(false);
    expect(out[0]).toBe(7);
  });
});
