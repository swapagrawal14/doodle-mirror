import { describe, expect, it } from 'vitest';
import type { AccessoryKind } from '../../src/lens/accessories';
import { brimSide, createSteps, planDraw, type PlanOut } from '../../src/lens/occlusion';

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
