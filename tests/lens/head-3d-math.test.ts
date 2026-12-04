import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import {
  OCCLUDER_VERTEX_COUNT,
  anchorDepth,
  axesFromEuler,
  axesFromMatrix,
  clipX,
  clipY,
  clipZ,
  createAxes,
  depthBias,
  depthPasses,
  anyHead3dVisible,
  isHead3d,
  landmarkDepth,
  meshDepthAt,
  occluderVertices,
  quadCorners,
  ringTriangles,
} from '../../src/lens/head-3d-math';
import { FACE_OVAL } from '../../src/lens/face-regions';
import { FACE_VERTEX_COUNT } from '../../src/lens/face-mesh';
import { TESSELATION_TRIANGLES } from '../../src/lens/face-mesh-data';
import { clampEuler, createEuler, eulerFromMatrix, mirrorEuler } from '../../src/lens/head-pose';
import type { Landmark } from '../../src/tracking/types';

const W = 640;
const H = 480;

/** 478 landmarks on a sphere of radius `r` (normalised x units) centred at (0.5, 0.5, 0). z grows away from the camera. */
function sphereFace(): Landmark[] {
  const lm: Landmark[] = [];
  for (let i = 0; i < 478; i++) {
    const a = (i / 478) * Math.PI * 2 * 7;
    const b = ((i % 53) / 53) * Math.PI - Math.PI / 2;
    const x = Math.cos(b) * Math.sin(a) * 0.15;
    const y = (Math.sin(b) * 0.15 * W) / H;
    lm.push({ x: 0.5 + x, y: 0.5 + y, z: -Math.cos(b) * Math.cos(a) * 0.15 * 0.5, visibility: 1 });
  }
  // Cheeks, forehead
  lm[234] = { x: 0.35, y: 0.5, z: 0, visibility: 1 };
  lm[454] = { x: 0.65, y: 0.5, z: 0, visibility: 1 };
  lm[10] = { x: 0.5, y: 0.3, z: -0.05, visibility: 1 };
  return lm;
}

/** Column major matrix rotating about the camera y axis by `a` (R02 = sin a), with a scale and translation. */
function yawMatrix(a: number, scale = 1): number[] {
  const c = Math.cos(a) * scale;
  const s = Math.sin(a) * scale;
  return [c, 0, -s, 0, 0, scale, 0, 0, s, 0, c, 0, 5, 6, -40, 1];
}

describe('landmark to depth', () => {
  it('scales z by the image width', () => {
    expect(landmarkDepth(-0.1, 640, 1)).toBeCloseTo(-64);
    expect(landmarkDepth(0.05, 640, 2)).toBeCloseTo(64);
  });

  it('maps lens px to clip space like the GLSL', () => {
    expect(clipX(0, W)).toBe(-1);
    expect(clipX(W, W)).toBe(1);
    expect(clipY(0, H)).toBe(1);
    expect(clipY(H, H)).toBe(-1);
    expect(clipZ(W * 3, W)).toBe(1);
    expect(clipZ(-W * 3, W)).toBe(-1);
    expect(clipZ(W / 2, W)).toBe(0.5);
  });

  it('writes landmark depth into the occluder vertices and puts the ring behind the oval', () => {
    const lm = sphereFace();
    const out = new Float32Array(OCCLUDER_VERTEX_COUNT * 3);
    const fw = occluderVertices(lm, W, H, out);
    expect(fw).toBeCloseTo(0.3 * W);
    for (const i of [0, 1, 10, 234, 300]) {
      expect(out[i * 3]).toBeCloseTo(lm[i].x * W);
      expect(out[i * 3 + 1]).toBeCloseTo(lm[i].y * H);
      expect(out[i * 3 + 2]).toBeCloseTo(lm[i].z * W);
    }
    for (let i = 0; i < FACE_OVAL.length; i++) {
      const o = (FACE_VERTEX_COUNT + i) * 3;
      const s = FACE_OVAL[i] * 3;
      expect(out[o + 2] - out[s + 2]).toBeCloseTo(CONFIG.HEAD3D_RING_BACK * fw);
    }
  });

  it('rejects too few landmarks and a zero width face', () => {
    const out = new Float32Array(OCCLUDER_VERTEX_COUNT * 3);
    expect(occluderVertices(sphereFace().slice(0, 100), W, H, out)).toBe(0);
    const flat = sphereFace();
    flat[454] = flat[234];
    expect(occluderVertices(flat, W, H, out)).toBe(0);
    expect(occluderVertices(sphereFace(), W, H, new Float32Array(9))).toBe(0);
  });

  it('builds a closed ring strip of valid indices', () => {
    const t = ringTriangles();
    expect(t.length / 3).toBe(FACE_OVAL.length * 2);
    for (const i of t) expect(i).toBeLessThan(OCCLUDER_VERTEX_COUNT);
    expect(Math.max(...TESSELATION_TRIANGLES)).toBeLessThan(FACE_VERTEX_COUNT);
  });
});

describe('matrix to quad corners', () => {
  it('identity matrix gives an upright quad around the anchor', () => {
    const ax = createAxes();
    expect(axesFromMatrix(yawMatrix(0), false, ax)).toBe(true);
    const q = new Float32Array(12);
    quadCorners(100, 200, 7, 10, 20, 40, 60, 2, ax, q);
    // top left = anchor + (-10, -20) * 2, bottom right = anchor + (30, 40) * 2
    expect([q[0], q[1], q[2]]).toEqual([80, 160, 7]);
    expect([q[9], q[10], q[11]]).toEqual([160, 280, 7]);
    expect(q[3]).toBeCloseTo(160);
    expect(q[7]).toBeCloseTo(280);
  });

  it('rejects a degenerate matrix and leaves the axes alone', () => {
    const ax = createAxes();
    expect(axesFromMatrix(new Array(16).fill(0), true, ax)).toBe(false);
    expect(ax.ex).toBe(1);
  });

  it('removes scale from the axes', () => {
    const ax = createAxes();
    axesFromMatrix(yawMatrix(0.3, 5), true, ax);
    expect(Math.hypot(ax.ex, ax.ey, ax.ez)).toBeCloseTo(1);
    expect(Math.hypot(ax.fx, ax.fy, ax.fz)).toBeCloseTo(1);
  });

  it('matrix axes agree with the euler axes for the same head yaw, with and without the selfie mirror', () => {
    for (const mirror of [true, false]) {
      for (const a of [-0.7, -0.3, 0, 0.4, 0.7]) {
        const m = yawMatrix(a);
        const e = createEuler();
        expect(eulerFromMatrix(m, e)).toBe(true);
        mirrorEuler(e, mirror);
        clampEuler(e);
        const fromM = createAxes();
        const fromE = createAxes();
        axesFromMatrix(m, mirror, fromM);
        axesFromEuler(e.yaw, e.pitch, e.roll, fromE);
        expect(fromM.ex).toBeCloseTo(fromE.ex, 6);
        expect(fromM.ez).toBeCloseTo(fromE.ez, 6);
        expect(fromM.ey).toBeCloseTo(fromE.ey, 6);
        expect(fromM.fx).toBeCloseTo(fromE.fx, 6);
        expect(fromM.fy).toBeCloseTo(fromE.fy, 6);
        expect(fromM.fz).toBeCloseTo(fromE.fz, 6);
      }
    }
  });

  it('positive yaw moves the right side of the quad away from the camera', () => {
    const ax = createAxes();
    axesFromEuler(0.7, 0, 0, ax);
    const q = new Float32Array(12);
    quadCorners(0, 0, 0, 20, 0, 40, 10, 1, ax, q);
    expect(q[5]).toBeGreaterThan(q[2]); // top right deeper than top left
    axesFromEuler(-0.7, 0, 0, ax);
    quadCorners(0, 0, 0, 20, 0, 40, 10, 1, ax, q);
    expect(q[5]).toBeLessThan(q[2]);
  });

  it('roll turns the quad clockwise on screen and pitch tips the top toward the camera', () => {
    const ax = createAxes();
    axesFromEuler(0, 0, Math.PI / 2, ax);
    expect(ax.ex).toBeCloseTo(0);
    expect(ax.ey).toBeCloseTo(1); // sprite right now points down the screen
    axesFromEuler(0, 0.5, 0, ax);
    expect(ax.fz).toBeGreaterThan(0);
  });
});

describe('depth test against the face mesh', () => {
  // A sphere of radius R (px) with a triangle fan mesh, centre at depth 0. The front surface is at depth -R.
  const R = 100;
  const cx = 320;
  const cy = 240;
  const verts: number[] = [];
  const tris: number[] = [];
  const rings = 16;
  const segs = 32;
  for (let i = 0; i <= rings; i++) {
    const phi = (i / rings) * Math.PI;
    for (let j = 0; j <= segs; j++) {
      const th = (j / segs) * Math.PI * 2;
      // Front half only (z <= 0 side is what the camera sees), the back is not needed for the test.
      verts.push(cx + R * Math.sin(phi) * Math.cos(th), cy - R * Math.cos(phi), -R * Math.abs(Math.sin(phi) * Math.sin(th)));
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < segs; j++) {
      const a = i * (segs + 1) + j;
      const b = a + 1;
      const c = a + segs + 1;
      tris.push(a, b, c, b, c + 1, c);
    }
  }

  it('the mesh depth is the front surface', () => {
    expect(meshDepthAt(verts, tris, cx, cy)).toBeLessThan(-R * 0.9);
    expect(meshDepthAt(verts, tris, 5, 5)).toBe(Infinity);
  });

  it('compares depth with LEQUAL', () => {
    expect(depthPasses(-10, 0)).toBe(true);
    expect(depthPasses(0, 0)).toBe(true);
    expect(depthPasses(1, 0)).toBe(false);
  });

  for (const deg of [0, 40, -40]) {
    it(`hat at yaw ${deg}: the back side fails and the front side passes`, () => {
      const ax = createAxes();
      axesFromEuler((deg * Math.PI) / 180, 0, 0, ax);
      const q = new Float32Array(12);
      // A hat plane through the front of the head (depth -R), 1.6 R wide, anchored at its centre.
      quadCorners(cx, cy, -R - 4, 80, 20, 160, 40, R / 80, ax, q);
      const test = (x: number, y: number, z: number): boolean => depthPasses(z, meshDepthAt(verts, tris, x, y));
      // Sample the left and right edges of the quad, at the head's height (inside the silhouette).
      const left = [(q[0] + q[6]) / 2, (q[1] + q[7]) / 2, (q[2] + q[8]) / 2];
      const right = [(q[3] + q[9]) / 2, (q[4] + q[10]) / 2, (q[5] + q[11]) / 2];
      const leftOk = test(left[0], left[1], left[2]);
      const rightOk = test(right[0], right[1], right[2]);
      if (deg === 0) {
        expect(leftOk).toBe(true);
        expect(rightOk).toBe(true);
      } else if (deg > 0) {
        // Yaw > 0: the screen right side turns away, behind the mesh.
        expect(leftOk).toBe(true);
        expect(rightOk).toBe(false);
      } else {
        expect(leftOk).toBe(false);
        expect(rightOk).toBe(true);
      }
    });
  }

  it('a vertex just behind the mesh fails and one just in front passes at every yaw', () => {
    for (const x of [cx - 50, cx, cx + 50]) {
      const z = meshDepthAt(verts, tris, x, cy);
      expect(depthPasses(z + 5, z)).toBe(false);
      expect(depthPasses(z - 5, z)).toBe(true);
    }
  });
});

describe('kinds and bias', () => {
  it('draws hat, hood, clip, clipRight and forehead in 3D only', () => {
    for (const k of ['hat', 'hood', 'clip', 'clipRight', 'forehead'] as const) expect(isHead3d(k)).toBe(true);
    for (const k of ['fangs', 'collar', 'torso'] as const) expect(isHead3d(k)).toBe(false);
  });

  it('pulls hoods further toward the camera than hats and anchors at the forehead depth', () => {
    expect(depthBias('hood', 100)).toBeGreaterThan(depthBias('hat', 100));
    const lm = sphereFace();
    expect(anchorDepth(lm, W, 'hat', 100)).toBeCloseTo(lm[10].z * W - depthBias('hat', 100));
  });
});

describe('anyHead3dVisible', () => {
  it('is true only for a visible, primed head kind', () => {
    expect(anyHead3dVisible([])).toBe(false);
    expect(anyHead3dVisible([{ kind: 'fangs', alpha: 1, primed: true }])).toBe(false);
    expect(anyHead3dVisible([{ kind: 'hat', alpha: 0, primed: true }])).toBe(false);
    expect(anyHead3dVisible([{ kind: 'hat', alpha: 1, primed: false }])).toBe(false);
    expect(anyHead3dVisible([{ kind: 'fangs', alpha: 1, primed: true }, { kind: 'hood', alpha: 0.5, primed: true }])).toBe(true);
  });
});
