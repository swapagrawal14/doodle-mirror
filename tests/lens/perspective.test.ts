import { describe, expect, it } from 'vitest';
import { createProjected, createSlices, projectPoint, sliceTransforms } from '../../src/lens/perspective';

const F = 3;
const N = 10;

describe('projectPoint', () => {
  it('is the identity at zero angles', () => {
    const o = createProjected();
    projectPoint(0.7, -0.4, 0, 0, F, o);
    expect(o.x).toBeCloseTo(0.7, 9);
    expect(o.y).toBeCloseTo(-0.4, 9);
    expect(o.s).toBeCloseTo(1, 9);
  });
  it('positive yaw pushes the right side away (smaller) and the left side near (larger)', () => {
    const r = createProjected();
    const l = createProjected();
    projectPoint(1, 0, 0.5, 0, F, r);
    projectPoint(-1, 0, 0.5, 0, F, l);
    expect(r.s).toBeLessThan(1);
    expect(l.s).toBeGreaterThan(1);
    expect(Math.abs(r.x)).toBeLessThan(Math.abs(l.x));
  });
  it('yaw sign is symmetric', () => {
    const a = createProjected();
    const b = createProjected();
    projectPoint(0.8, 0.3, 0.4, 0, F, a);
    projectPoint(-0.8, 0.3, -0.4, 0, F, b);
    expect(b.x).toBeCloseTo(-a.x, 9);
    expect(b.y).toBeCloseTo(a.y, 9);
    expect(b.s).toBeCloseTo(a.s, 9);
  });
  it('positive pitch brings the top nearer than the bottom', () => {
    const t = createProjected();
    const b = createProjected();
    projectPoint(0, -1, 0, 0.5, F, t);
    projectPoint(0, 1, 0, 0.5, F, b);
    expect(t.s).toBeGreaterThan(b.s);
  });
});

type Slice = ReturnType<typeof createSlices>[number];
const mapA = (sl: Slice, fx: number, fy: number): [number, number] => [sl.a * fx + sl.c * fy + sl.e, sl.b * fx + sl.d * fy + sl.f];
const mapB = (sl: Slice, fx: number, fy: number): [number, number] => [sl.a2 * fx + sl.c2 * fy + sl.e2, sl.b2 * fx + sl.d2 * fy + sl.f2];

describe('sliceTransforms', () => {
  it('zero angles give slices that tile the full item', () => {
    const sl = createSlices(N);
    sliceTransforms(0, 0, 0.5, 0.5, 1, sl, F);
    let sum = 0;
    for (const s of sl) sum += s.sw;
    expect(sum).toBeCloseTo(1, 9);
    expect(sl[0].sx).toBe(0);
    for (const s of sl) {
      expect(s.a).toBeCloseTo(2, 9); // full width maps to 2 half widths
      expect(s.b).toBeCloseTo(0, 9);
      expect(s.c).toBeCloseTo(0, 9);
      expect(s.d).toBeCloseTo(2, 9);
      expect(s.a2).toBeCloseTo(2, 9);
      expect(s.d2).toBeCloseTo(2, 9);
    }
    const [x, y] = mapA(sl[0], 0, 0);
    expect(x).toBeCloseTo(-1, 9);
    expect(y).toBeCloseTo(-1, 9);
    const [x2, y2] = mapB(sl[N - 1], 1, 1);
    expect(x2).toBeCloseTo(1, 9);
    expect(y2).toBeCloseTo(1, 9);
  });
  it('yaw makes the far side shorter than the near side', () => {
    const sl = createSlices(N);
    sliceTransforms(0.6, 0, 0.5, 0.5, 1, sl, F);
    const height = (s: Slice): number => Math.hypot(s.c, s.d);
    expect(height(sl[N - 1])).toBeLessThan(height(sl[0]));
  });
  it('mirrored yaw gives mirrored slices', () => {
    const a = createSlices(N);
    const b = createSlices(N);
    sliceTransforms(0.5, 0, 0.5, 0.5, 1, a, F);
    sliceTransforms(-0.5, 0, 0.5, 0.5, 1, b, F);
    // Top left of slice i under +yaw is the mirror of the top right of slice N - 1 - i under -yaw.
    for (let i = 0; i < N; i++) {
      const [ax, ay] = mapA(a[i], a[i].sx, 0);
      const [bx, by] = mapA(b[N - 1 - i], b[N - 1 - i].sx + b[N - 1 - i].sw, 0);
      expect(bx).toBeCloseTo(-ax, 9);
      expect(by).toBeCloseTo(ay, 9);
    }
  });
  it('neighbouring slices share their corners exactly (no gaps or steps)', () => {
    const sl = createSlices(N);
    sliceTransforms(0.7, -0.4, 0.5, 0.6, 1.3, sl, F);
    for (let i = 0; i < N - 1; i++) {
      const f = sl[i].sx + sl[i].sw;
      // Top right corner: triangle A of slice i, triangle B of slice i, triangle A of slice i + 1.
      const [x0, y0] = mapA(sl[i], f, 0);
      const [x1, y1] = mapA(sl[i + 1], f, 0);
      const [x2, y2] = mapB(sl[i], f, 0);
      expect(x1).toBeCloseTo(x0, 9);
      expect(y1).toBeCloseTo(y0, 9);
      expect(x2).toBeCloseTo(x0, 9);
      expect(y2).toBeCloseTo(y0, 9);
      // Bottom right corner of slice i equals the bottom left of slice i + 1 (triangle B of i, triangle A of i + 1).
      const [bx0, by0] = mapB(sl[i], f, 1);
      const [bx1, by1] = mapA(sl[i + 1], f, 1);
      expect(bx1).toBeCloseTo(bx0, 9);
      expect(by1).toBeCloseTo(by0, 9);
    }
  });
});
