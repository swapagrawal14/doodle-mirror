import { describe, expect, it } from 'vitest';
import { eyeStatesFromBlendshapes, mouthShape, type MouthShape } from '../../src/rig/face';
import type { RigArm } from '../../src/rig/manifest';
import { buildArmMesh, deformArm } from '../../src/rig/mesh';

const arm: RigArm = {
  file: 'x.png',
  origin: [266, 594],
  size: [126, 443],
  shoulder: [48.5, 19],
  elbow: [61, 158],
  wrist: [44.5, 297],
  handTip: [57.3, 437],
  sleeve: { file: 's.png', origin: [241, 521] },
};

describe('arm mesh', () => {
  const mesh = buildArmMesh(arm, 10, 40, 80);

  it('has the expected vertex and triangle counts', () => {
    expect(mesh.vertexCount).toBe(11 * 41);
    expect(mesh.indices.length).toBe(10 * 40 * 2 * 3);
    expect(Math.max(...mesh.indices)).toBe(mesh.vertexCount - 1);
  });

  it('weights follow a smoothstep: 0 above the band, 0.5 at the elbow, 1 below', () => {
    const weightAtY = (y: number): number => {
      // Evaluate by rebuilding with the row at exactly y: use the nearest row.
      const row = Math.round((y / arm.size[1]) * mesh.rows);
      return mesh.weight[row * (mesh.cols + 1)];
    };
    expect(weightAtY(0)).toBe(0);
    expect(weightAtY(100)).toBe(0);
    expect(weightAtY(300)).toBe(1);
    expect(weightAtY(arm.size[1])).toBe(1);
    expect(weightAtY(arm.elbow[1])).toBeGreaterThan(0.4);
    expect(weightAtY(arm.elbow[1])).toBeLessThan(0.6);
    // Band edges are 80 px wide.
    const tiny = buildArmMesh(arm, 1, 443, 80);
    expect(tiny.weight[(158 - 40 - 1) * 2]).toBe(0);
    expect(tiny.weight[(158 + 40 + 1) * 2]).toBe(1);
    expect(tiny.weight[158 * 2]).toBeCloseTo(0.5, 6);
  });

  it('weights never decrease down the arm', () => {
    for (let r = 1; r <= mesh.rows; r++) {
      expect(mesh.weight[r * 11]).toBeGreaterThanOrEqual(mesh.weight[(r - 1) * 11]);
    }
  });

  it('derives the rest bone angles from the joints (upper tilts right, forearm tilts left)', () => {
    expect(mesh.restUpper).toBeCloseTo(Math.atan2(12.5, 139), 6);
    expect((mesh.restUpper * 180) / Math.PI).toBeCloseTo(5.1, 1);
    expect(mesh.restFore).toBeCloseTo(Math.atan2(-16.5, 139), 6);
    expect((mesh.restFore * 180) / Math.PI).toBeCloseTo(-6.8, 1);
  });

  it('leaves the art untouched when the tracked angles equal the rest angles', () => {
    const out = new Float32Array(mesh.rest.length);
    deformArm(mesh, mesh.restUpper, mesh.restFore, out);
    for (let i = 0; i < out.length; i++) expect(out[i]).toBeCloseTo(mesh.rest[i], 3);
  });

  it('rotates each bone by tracked minus rest angle, so a tracked angle of zero draws vertical bones', () => {
    const out = new Float32Array(mesh.rest.length);
    deformArm(mesh, 0, 0, out);
    const idx = (r: number, c: number): number => (r * 11 + c) * 2;
    const turn = (r0: number, r1: number): number => {
      const [p, q] = [idx(r0, 0), idx(r1, 10)];
      const before = Math.atan2(mesh.rest[q + 1] - mesh.rest[p + 1], mesh.rest[q] - mesh.rest[p]);
      const after = Math.atan2(out[q + 1] - out[p + 1], out[q] - out[p]);
      return after - before;
    };
    // Rows above the band follow the upper bone, rows below it the forearm bone. Screen y points down, so
    // the rotation seen by atan2 is the negative of the bone angle convention used by deformArm.
    expect(turn(2, 6)).toBeCloseTo(mesh.restUpper, 5);
    expect(turn(32, 38)).toBeCloseTo(mesh.restFore, 5);
  });

  it('rotating the upper arm +90 swings the elbow to the screen right of the shoulder', () => {
    const out = new Float32Array(mesh.rest.length);
    deformArm(mesh, Math.PI / 2, Math.PI / 2, out);
    // Vertex under the elbow row, centre column, now lies right of the shoulder at similar height.
    const [sx, sy] = mesh.shoulder;
    const i = 20 * 11 + 5;
    expect(out[i * 2]).toBeGreaterThan(sx + 50);
    expect(Math.abs(out[i * 2 + 1] - sy)).toBeLessThan(120);
  });

  it('keeps the bend continuous: adjacent rows stay within a bounded distance at the elbow', () => {
    const out = new Float32Array(mesh.rest.length);
    deformArm(mesh, 0, Math.PI * 0.6, out);
    const restStep = arm.size[1] / mesh.rows;
    for (let r = 1; r <= mesh.rows; r++) {
      for (let c = 0; c <= mesh.cols; c++) {
        const a = ((r - 1) * 11 + c) * 2;
        const b = (r * 11 + c) * 2;
        const d = Math.hypot(out[b] - out[a], out[b + 1] - out[a + 1]);
        // Blend of two rotations never tears: row spacing stays within a factor of the rest spacing.
        expect(d).toBeLessThan(restStep * 3);
        expect(d).toBeGreaterThan(0);
      }
    }
  });

  it('is rigid on each side of the blend band', () => {
    const out = new Float32Array(mesh.rest.length);
    deformArm(mesh, mesh.restUpper, Math.PI / 2, out);
    // Above the band the arm does not move; the rows near the hand rotate about the elbow.
    for (let i = 0; i < 11; i++) expect(out[i * 2]).toBeCloseTo(mesh.rest[i * 2], 3);
    const hand = (40 * 11 + 5) * 2;
    expect(out[hand]).toBeGreaterThan(mesh.elbow[0] + 200);
  });
});

describe('face mapping', () => {
  const out: MouthShape = { patch: 'M', scaleY: 1 };
  it('scales the A patch continuously with jawOpen', () => {
    const a = { ...mouthShape(0.2, 0, 0, out) };
    const b = { ...mouthShape(0.6, 0, 0, out) };
    const c = { ...mouthShape(1, 0, 0, out) };
    expect(a.patch).toBe('A');
    expect(a.scaleY).toBeLessThan(b.scaleY);
    expect(b.scaleY).toBeLessThan(c.scaleY);
    expect(c.scaleY).toBe(1);
  });
  it('reads closed as M', () => {
    expect(mouthShape(0, 0, 0, out).patch).toBe('M');
  });
  it('switches to O only above the funnel threshold', () => {
    expect(mouthShape(0.3, 0.45, 0, out).patch).toBe('A');
    expect(mouthShape(0.3, 0.46, 0, out).patch).toBe('O');
  });
  it('shows the smile above the smile threshold', () => {
    expect(mouthShape(0.1, 0, 0.45, out).patch).not.toBe('smile');
    expect(mouthShape(0.1, 0, 0.5, out).patch).toBe('smile');
  });
  it('maps eyeBlink blendshapes per eye', () => {
    const states = { left: 'open', right: 'open' } as { left: string; right: string };
    const ok = eyeStatesFromBlendshapes(new Map([['eyeBlinkLeft', 0.9], ['eyeBlinkRight', 0.1]]), states as never);
    expect(ok).toBe(true);
    expect(states).toEqual({ left: 'closed', right: 'open' });
    eyeStatesFromBlendshapes(new Map([['eyeBlinkLeft', 0.4], ['eyeBlinkRight', 0.9]]), states as never);
    expect(states).toEqual({ left: 'half', right: 'closed' });
    expect(eyeStatesFromBlendshapes(new Map(), states as never)).toBe(false);
  });
});
