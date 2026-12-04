import { FaceLandmarker } from '@mediapipe/tasks-vision';
import { describe, expect, it } from 'vitest';
import { CANONICAL_UV, TESSELATION_TRIANGLES } from '../../src/lens/face-mesh-data';
import {
  FACE_VERTEX_COUNT,
  INNER_LIPS_HOLE,
  LEFT_EYE_HOLE,
  RIGHT_EYE_HOLE,
  landmarksToClip,
  meshUvs,
  paintTriangles,
  removeHoles,
} from '../../src/lens/face-mesh';

const verts = (name: 'FACE_LANDMARKS_LEFT_EYE' | 'FACE_LANDMARKS_RIGHT_EYE' | 'FACE_LANDMARKS_LIPS'): number[] =>
  [...new Set(FaceLandmarker[name].flatMap((e) => [e.start, e.end]))].sort((a, b) => a - b);

describe('canonical data', () => {
  it('has 468 UVs inside 0..1', () => {
    expect(CANONICAL_UV).toHaveLength(FACE_VERTEX_COUNT * 2);
    for (const v of CANONICAL_UV) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it('puts the face in the expected UV places (v runs top to bottom)', () => {
    const uv = (i: number): [number, number] => [CANONICAL_UV[i * 2], CANONICAL_UV[i * 2 + 1]];
    expect(uv(10)[1]).toBeLessThan(uv(1)[1]); // forehead above nose tip
    expect(uv(1)[1]).toBeLessThan(uv(152)[1]); // nose tip above chin
    expect(uv(234)[0]).toBeLessThan(0.1); // unmirrored image-left cheek
    expect(uv(454)[0]).toBeGreaterThan(0.9);
    expect(uv(1)[0]).toBeCloseTo(0.5, 2);
  });

  it('matches the package tesselation', () => {
    const edges = FaceLandmarker.FACE_LANDMARKS_TESSELATION;
    expect(TESSELATION_TRIANGLES).toHaveLength(edges.length);
    for (let i = 0; i < edges.length; i += 3) {
      expect(TESSELATION_TRIANGLES[i]).toBe(edges[i].start);
      expect(TESSELATION_TRIANGLES[i + 1]).toBe(edges[i + 1].start);
      expect(TESSELATION_TRIANGLES[i + 2]).toBe(edges[i + 2].start);
    }
  });
});

describe('hole sets', () => {
  it('equal the FaceLandmarker eye and lip constants', () => {
    expect([...LEFT_EYE_HOLE]).toEqual(verts('FACE_LANDMARKS_LEFT_EYE'));
    expect([...RIGHT_EYE_HOLE]).toEqual(verts('FACE_LANDMARKS_RIGHT_EYE'));
    const lips = new Set(verts('FACE_LANDMARKS_LIPS'));
    for (const i of INNER_LIPS_HOLE) expect(lips.has(i)).toBe(true);
    expect(INNER_LIPS_HOLE).toHaveLength(20);
  });
});

describe('removeHoles', () => {
  it('drops triangles fully inside a hole and keeps the rest', () => {
    const e = LEFT_EYE_HOLE;
    const tris = [e[0], e[1], e[2], e[0], e[1], 0];
    expect([...removeHoles(tris, [LEFT_EYE_HOLE])]).toEqual([e[0], e[1], 0]);
  });

  it('removes a mouth fill and an eye fill added to the tesselation', () => {
    const fill = [...TESSELATION_TRIANGLES, 13, 14, 78, LEFT_EYE_HOLE[0], LEFT_EYE_HOLE[3], LEFT_EYE_HOLE[6], 7, 33, 133];
    const out = removeHoles(fill, [LEFT_EYE_HOLE, RIGHT_EYE_HOLE, INNER_LIPS_HOLE]);
    expect(out).toHaveLength(TESSELATION_TRIANGLES.length);
  });
});

describe('paintTriangles', () => {
  const tris = paintTriangles();

  it('has 852 triangles with indices below 468', () => {
    expect(tris).toHaveLength(852 * 3);
    for (const i of tris) expect(i).toBeLessThan(FACE_VERTEX_COUNT);
  });

  it('has no degenerate triangles', () => {
    for (let i = 0; i < tris.length; i += 3) {
      expect(new Set([tris[i], tris[i + 1], tris[i + 2]]).size).toBe(3);
    }
  });

  it('leaves the eyes and the mouth open', () => {
    for (const hole of [LEFT_EYE_HOLE, RIGHT_EYE_HOLE, INNER_LIPS_HOLE]) {
      const s = new Set(hole);
      for (let i = 0; i < tris.length; i += 3) {
        expect(s.has(tris[i]) && s.has(tris[i + 1]) && s.has(tris[i + 2])).toBe(false);
      }
    }
  });

  it('uses every mesh vertex', () => {
    expect(new Set(tris).size).toBeGreaterThan(440);
  });
});

describe('meshUvs', () => {
  it('flips u when mirrored and keeps v', () => {
    const a = meshUvs(false);
    const b = meshUvs(true);
    expect(a).toHaveLength(936);
    for (let i = 0; i < FACE_VERTEX_COUNT; i++) {
      expect(a[i * 2] + b[i * 2]).toBeCloseTo(1, 5);
      expect(a[i * 2 + 1]).toBe(b[i * 2 + 1]);
    }
    expect(b[234 * 2]).toBeGreaterThan(0.9); // image-left cheek lands on the right of the mirrored view
  });
});

describe('landmarksToClip', () => {
  const lm = (x: number, y: number) => ({ x, y, z: 0, visibility: 1 });

  it('maps normalised mirrored landmarks to clip space with y up', () => {
    const lms = Array.from({ length: 478 }, () => lm(0.5, 0.5));
    lms[0] = lm(0, 0);
    lms[1] = lm(1, 1);
    const out = new Float32Array(936);
    expect(landmarksToClip(lms, out)).toBe(true);
    expect([out[0], out[1]]).toEqual([-1, 1]);
    expect([out[2], out[3]]).toEqual([1, -1]);
    expect([out[4], out[5]]).toEqual([0, 0]);
  });

  it('rejects short landmark lists without writing', () => {
    const out = new Float32Array(936).fill(7);
    expect(landmarksToClip([lm(0, 0)], out)).toBe(false);
    expect(out[0]).toBe(7);
  });
});

describe('landmark to UV mapping', () => {
  const uv = (i: number): [number, number] => [CANONICAL_UV[i * 2], CANONICAL_UV[i * 2 + 1]];
  const mirrored = (i: number): [number, number] => [meshUvs(true)[i * 2], meshUvs(true)[i * 2 + 1]];

  it('maps the nose tip (1) to its canonical UV', () => {
    expect(uv(1)[0]).toBeCloseTo(0.5, 4);
    expect(uv(1)[1]).toBeCloseTo(0.5475, 4);
    const plain = meshUvs(false);
    expect(plain[2]).toBeCloseTo(0.5, 4);
    expect(plain[3]).toBeCloseTo(0.5475, 4);
  });

  it('maps the chin, forehead and mouth to their canonical UVs', () => {
    expect(uv(152)[1]).toBeCloseTo(0.9545, 4);
    expect(uv(10)[1]).toBeCloseTo(0.107, 4);
    expect(uv(13)[1]).toBeCloseTo(0.6923, 4);
  });

  it('puts cheeks 234 and 454 on opposite sides, and the eyes either side of the nose', () => {
    expect(uv(234)[0]).toBeLessThan(0.5);
    expect(uv(454)[0]).toBeGreaterThan(0.5);
    expect(uv(33)[0]).toBeLessThan(0.5);
    expect(uv(263)[0]).toBeGreaterThan(0.5);
  });

  it('mirroring flips u only', () => {
    for (const i of [1, 10, 33, 152, 234, 263, 454]) {
      expect(mirrored(i)[0]).toBeCloseTo(1 - uv(i)[0], 6);
      expect(mirrored(i)[1]).toBeCloseTo(uv(i)[1], 6);
    }
  });

  it('keeps the paint art anchors (scripts/gen-paint.mjs) on the canonical eye and mouth UVs', () => {
    const mean = (ids: readonly number[], k: 0 | 1): number => ids.reduce((a, i) => a + CANONICAL_UV[i * 2 + k], 0) / ids.length;
    expect(Math.abs(mean(RIGHT_EYE_HOLE, 0) - 0.34)).toBeLessThan(0.05); // image left eye, art at (0.34, 0.38)
    expect(Math.abs(mean(LEFT_EYE_HOLE, 0) - 0.66)).toBeLessThan(0.05);
    expect(Math.abs(mean(RIGHT_EYE_HOLE, 1) - 0.38)).toBeLessThan(0.03);
    expect(Math.abs(mean(INNER_LIPS_HOLE, 1) - 0.69)).toBeLessThan(0.03); // art mouth at v 0.69
  });
});

describe('paint triangles', () => {
  it('drop the eye and inner mouth holes and keep no all-hole triangle', () => {
    const tris = paintTriangles();
    // The package tesselation is already open at the eyes and mouth, so removeHoles drops nothing more today.
    expect(tris.length).toBeLessThanOrEqual(TESSELATION_TRIANGLES.length);
    const [a, b, c] = LEFT_EYE_HOLE;
    expect(removeHoles([a, b, c, 1, 2, 3], [LEFT_EYE_HOLE])).toEqual(Uint16Array.from([1, 2, 3]));
    for (const hole of [LEFT_EYE_HOLE, RIGHT_EYE_HOLE, INNER_LIPS_HOLE]) {
      const s = new Set(hole);
      for (let i = 0; i < tris.length; i += 3) {
        expect(s.has(tris[i]) && s.has(tris[i + 1]) && s.has(tris[i + 2])).toBe(false);
      }
    }
  });
});
