import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FACE_INK_POINTS, FACE_STROKES, FaceInk, strokePoints, strokeWidthMul } from '../../src/lens/face-ink';
import type { Landmark } from '../../src/tracking/types';

function face(dx = 0): Landmark[] {
  const lm: Landmark[] = [];
  for (let i = 0; i < 478; i++) lm.push({ x: 0.2 + (i % 40) * 0.01 + dx, y: 0.2 + Math.floor(i / 40) * 0.03, z: 0, visibility: 1 });
  return lm;
}

describe('face ink strokes', () => {
  it('cover jaw, eyes, eyebrows, nose and lips', () => {
    const ids = FACE_STROKES.map((s) => s.id);
    for (const id of ['jaw', 'eyeRight', 'eyeLeft', 'browRight', 'browLeft', 'noseBridge', 'lipUpper', 'lipLower']) expect(ids).toContain(id);
    const kinds = new Set(FACE_STROKES.map((s) => s.kind));
    for (const k of ['jaw', 'eye', 'brow', 'nose', 'lip']) expect(kinds.has(k as never)).toBe(true);
  });
  it('uses valid mesh indices and at least two points per stroke', () => {
    for (const s of FACE_STROKES) {
      expect(s.indices.length).toBeGreaterThanOrEqual(2);
      for (const i of s.indices) {
        expect(Number.isInteger(i)).toBe(true);
        expect(i).toBeGreaterThanOrEqual(0);
        expect(i).toBeLessThan(478);
      }
    }
  });
  it('follows the landmarks and scales with the canvas size', () => {
    const lm = face();
    const a = new Float32Array(FACE_INK_POINTS * 2);
    const b = new Float32Array(FACE_INK_POINTS * 2);
    expect(strokePoints(lm, 100, 50, a)).toBe(true);
    expect(strokePoints(lm, 200, 150, b)).toBe(true);
    const first = FACE_STROKES[0].indices[0];
    expect(a[0]).toBeCloseTo(lm[first].x * 100);
    expect(a[1]).toBeCloseTo(lm[first].y * 50);
    for (let i = 0; i < a.length; i += 2) {
      expect(b[i]).toBeCloseTo(a[i] * 2, 3);
      expect(b[i + 1]).toBeCloseTo(a[i + 1] * 3, 3);
    }
    const moved = new Float32Array(FACE_INK_POINTS * 2);
    strokePoints(face(0.1), 100, 50, moved);
    expect(moved[0]).toBeCloseTo(a[0] + 10, 3);
  });
  it('rejects a short landmark list', () => {
    expect(strokePoints(face().slice(0, 100), 10, 10, new Float32Array(FACE_INK_POINTS * 2))).toBe(false);
  });
});

describe('FaceInk', () => {
  it('wobble is deterministic inside a boil frame and changes between frames', () => {
    const lm = face();
    const a = new FaceInk();
    const b = new FaceInk();
    a.update(lm, 400, 300, 10, 3);
    b.update(lm, 400, 300, 120, 3); // same boil frame (0 to 249 ms)
    expect(Array.from(b.points.slice(0, 20))).toEqual(Array.from(a.points.slice(0, 20)));
    b.update(lm, 400, 300, 260, 3); // next boil frame
    expect(Array.from(b.points.slice(0, 20))).not.toEqual(Array.from(a.points.slice(0, 20)));
    const c = new FaceInk();
    c.update(lm, 400, 300, 10, 0);
    const base = new Float32Array(FACE_INK_POINTS * 2);
    strokePoints(lm, 400, 300, base);
    expect(Array.from(c.points.slice(0, 20))).toEqual(Array.from(base.slice(0, 20)));
  });
  it('keeps one output buffer, resets on face loss and starts on the landmarks again', () => {
    const ink = new FaceInk();
    const buf = ink.points;
    expect(ink.update(face(), 100, 100, 0, 0)).toBe(true);
    expect(ink.active).toBe(true);
    expect(ink.update(null, 100, 100, 33, 0)).toBe(false);
    expect(ink.active).toBe(false);
    expect(ink.points).toBe(buf);
    ink.update(face(0.3), 100, 100, 2000, 0);
    const raw = new Float32Array(FACE_INK_POINTS * 2);
    strokePoints(face(0.3), 100, 100, raw);
    expect(ink.points[0]).toBeCloseTo(raw[0], 3);
  });
  it('smooths landmark jitter at rest', () => {
    const ink = new FaceInk();
    let sumIn = 0;
    let sumOut = 0;
    let seed = 1;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
    for (let f = 0; f < 120; f++) {
      const lm = face();
      const j = rnd();
      for (const p of lm) p.x += (j * 1) / 400;
      ink.update(lm, 400, 300, f * 33, 0);
      if (f > 20) {
        sumIn += j * j;
        const exp = lm[FACE_STROKES[0].indices[0]].x * 400 - j;
        sumOut += (ink.points[0] - exp) ** 2;
      }
    }
    expect(sumOut).toBeLessThan(sumIn);
  });

  it('does not feed the filters between detections (fresh=false keeps the smoothed points)', () => {
    const ink = new FaceInk();
    ink.update(face(), 100, 100, 0, 0);
    ink.update(face(0.05), 100, 100, 33, 0, true);
    const settled = Array.from(ink.points);
    // Many render frames on the same detection: the points must not drift.
    for (let t = 50; t < 400; t += 16) ink.update(face(0.05), 100, 100, t, 0, false);
    expect(Array.from(ink.points)).toEqual(settled);
  });
});

describe('face ink eyes', () => {
  it('draws eyes as thin outlines: open-ring stroke, no fill, narrower than the other strokes', () => {
    const eyes = FACE_STROKES.filter((x) => x.kind === 'eye');
    expect(eyes).toHaveLength(2);
    for (const e of eyes) expect(e.indices.length).toBeGreaterThan(8);
    expect(strokeWidthMul('eye')).toBeLessThan(strokeWidthMul('brow'));
  });

  it('the draw code never fills a path', () => {
    const src = readFileSync(resolve(__dirname, '../../src/render/face-ink-draw.ts'), 'utf8');
    expect(src).not.toMatch(/\.fill\(|fillStyle|fillRect|\bclip\(/);
  });
});
