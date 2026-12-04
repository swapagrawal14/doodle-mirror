import { describe, expect, it } from 'vitest';
import type { Landmark } from '../../src/tracking/types';
import type { AccessoryKind } from '../../src/lens/accessories';
import { brimSide, createCranium, createSteps, craniumEllipse, planDraw, type PlanOut } from '../../src/lens/occlusion';

const D = Math.PI / 180;
function plan(kinds: AccessoryKind[], yawDeg: number): string[] {
  const out: PlanOut = { steps: createSteps(kinds.length), count: 0 };
  planDraw(kinds, yawDeg * D, out);
  return out.steps.slice(0, out.count).map((s) => (s.type === 'occluder' ? 'HEAD' : `${kinds[s.index]}:${s.region}`));
}

describe('planDraw', () => {
  const kinds: AccessoryKind[] = ['collar', 'hat', 'clip', 'clipRight', 'fangs'];

  it('at yaw 0 splits the hat around the head and keeps clips in front', () => {
    expect(plan(kinds, 0)).toEqual(['hat:below', 'HEAD', 'hat:above', 'clip:all', 'clipRight:all', 'fangs:all']);
  });

  it('at yaw +60 puts the screen left clip behind the head', () => {
    expect(plan(kinds, 60)).toEqual(['hat:below', 'clip:all', 'HEAD', 'hat:above', 'clipRight:all', 'fangs:all']);
  });

  it('at yaw -60 puts the screen right clip behind the head', () => {
    expect(plan(kinds, -60)).toEqual(['hat:below', 'clipRight:all', 'HEAD', 'hat:above', 'clip:all', 'fangs:all']);
  });

  it('draws every back step before the occluder and every front step after it', () => {
    for (const yaw of [-60, -20, 0, 20, 60]) {
      const out: PlanOut = { steps: createSteps(kinds.length), count: 0 };
      planDraw(kinds, yaw * D, out);
      const at = out.steps.findIndex((s) => s.type === 'occluder');
      out.steps.slice(0, out.count).forEach((s, i) => {
        if (s.type === 'item') expect(s.layer === 'back').toBe(i < at);
      });
    }
  });

  it('is deterministic and skips the collar and torso', () => {
    expect(plan(kinds, 45)).toEqual(plan(kinds, 45));
    expect(plan(['torso', 'collar'], 0)).toEqual(['HEAD']);
  });
});

describe('brimSide', () => {
  it('is positive below the brim line and negative above, also when rolled', () => {
    expect(brimSide(100, 150, 100, 100, 0, 200)).toBeGreaterThan(0);
    expect(brimSide(100, 50, 100, 100, 0, 200)).toBeLessThan(0);
    // Rolled 90 degrees clockwise: down is screen left.
    expect(brimSide(50, 100, 100, 100, Math.PI / 2, 200)).toBeGreaterThan(0);
  });
});

describe('craniumEllipse', () => {
  function face(roll: number): Landmark[] {
    const lm = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 1 }));
    const c = Math.cos(roll);
    const s = Math.sin(roll);
    // Cheeks 0.2 apart on the roll axis, forehead 0.12 along "up" (screen up when roll is 0).
    lm[234] = { x: 0.5 - 0.1 * c, y: 0.5 - 0.1 * s, z: 0, visibility: 1 };
    lm[454] = { x: 0.5 + 0.1 * c, y: 0.5 + 0.1 * s, z: 0, visibility: 1 };
    lm[10] = { x: 0.5 + 0.12 * s, y: 0.5 - 0.12 * c, z: 0, visibility: 1 };
    return lm;
  }

  it('sits above the cheek line and covers the forehead point, so hair behind the head is occluded', () => {
    const e = createCranium();
    expect(craniumEllipse(face(0), 1000, 1000, e)).toBe(true);
    expect(e.cy).toBeLessThan(500);
    expect(e.cx).toBeCloseTo(500);
    expect(e.rx).toBeGreaterThan(100);
    // The forehead point (500, 380) lies inside the ellipse.
    const dx = (500 - e.cx) / e.rx;
    const dy = (380 - e.cy) / e.ry;
    expect(dx * dx + dy * dy).toBeLessThan(1);
    // So does a point above the oval top, where hair sits.
    const hy = (320 - e.cy) / e.ry;
    expect(hy * hy).toBeLessThan(1);
  });

  it('follows the roll of the head', () => {
    const e = createCranium();
    expect(craniumEllipse(face(0.5), 1000, 1000, e)).toBe(true);
    expect(e.rotation).toBeCloseTo(0.5);
    expect(e.cx).toBeGreaterThan(500);
  });

  it('rejects missing landmarks and a zero width face', () => {
    const e = createCranium();
    expect(craniumEllipse([], 100, 100, e)).toBe(false);
    const lm = face(0);
    lm[454] = lm[234];
    expect(craniumEllipse(lm, 100, 100, e)).toBe(false);
  });
});
