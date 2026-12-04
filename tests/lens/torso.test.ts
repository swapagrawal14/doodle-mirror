import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { createFaceMetrics, createPlacement, createTorsoFrame, placeItem, torsoFrame, computeFaceMetrics, LM } from '../../src/lens/accessories';
import { parseLensManifest } from '../../src/lens/costumes';
import { createTrackingResult, type Landmark } from '../../src/tracking/types';
import { switchFade, switchPop } from '../../src/util/switchFade';

const W = 1000;
const H = 1000;
const manifest = parseLensManifest(JSON.parse(readFileSync(resolve(import.meta.dirname, '../../assets/lens/lens.json'), 'utf8')));

function pose(sw: number, hips: boolean, cx = 500, sy = 300, torsoLen = 400): Landmark[] {
  const lm: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 0 }));
  const put = (i: number, x: number, y: number): void => {
    lm[i] = { x: x / W, y: y / H, z: 0, visibility: 1 };
  };
  put(11, cx - sw / 2, sy);
  put(12, cx + sw / 2, sy);
  if (hips) {
    put(23, cx - sw / 3, sy + torsoLen);
    put(24, cx + sw / 3, sy + torsoLen);
  }
  return lm;
}

const faceMetrics = () => {
  const lm = createTrackingResult().face.landmarks;
  const put = (i: number, x: number, y: number): void => {
    lm[i].x = x / W;
    lm[i].y = y / H;
  };
  put(LM.cheekA, 550, 150);
  put(LM.cheekB, 450, 150);
  put(LM.eyeA, 530, 120);
  put(LM.eyeB, 470, 120);
  put(LM.top, 500, 60);
  put(LM.chin, 500, 220);
  put(LM.mouthA, 480, 190);
  put(LM.mouthB, 520, 190);
  put(LM.upperLip, 500, 185);
  const m = createFaceMetrics();
  expect(computeFaceMetrics(lm, W, H, m)).toBe(true);
  return m;
};

describe('skeleton ribcage placement', () => {
  const rib = manifest.items.skeleton_ribcage;
  const place = (sw: number, hips: boolean, len = 400) => {
    const t = createTorsoFrame();
    expect(torsoFrame(pose(sw, hips, 500, 300, len), W, H, t)).toBe(true);
    const out = createPlacement();
    placeItem(rib, faceMetrics(), sw, out, t);
    return { t, out };
  };

  it('scales its width with the shoulder width', () => {
    const a = place(200, true).out;
    const b = place(400, true).out;
    expect(a.width).toBeCloseTo(CONFIG.TORSO_WIDTH_PER_SHOULDER * 200, 6);
    expect(b.width / a.width).toBeCloseTo(2, 6);
  });

  it('spans from the shoulders to the hips', () => {
    const { t, out } = place(250, true, 420);
    expect(t.hips).toBe(true);
    expect(out.x).toBeCloseTo(500, 6);
    expect(out.y).toBeCloseTo(300, 6);
    expect(out.height).toBeCloseTo(420, 6);
    expect(out.rotation).toBeCloseTo(0, 6);
  });

  it('estimates the hips from the shoulders when they are missing', () => {
    const { t, out } = place(200, false);
    expect(t.hips).toBe(false);
    expect(out.height).toBeCloseTo(200 * CONFIG.TORSO_LENGTH_PER_SHOULDER, 6);
    expect(out.rotation).toBeCloseTo(0, 6);
  });

  it('falls back to the face when no shoulders are tracked', () => {
    const out = createPlacement();
    const t = createTorsoFrame();
    expect(torsoFrame(null, W, H, t)).toBe(false);
    placeItem(rib, faceMetrics(), null, out, null);
    expect(out.width).toBeGreaterThan(0);
    expect(out.y).toBeGreaterThan(220);
  });

  it('keeps the ribcage anchor on the shoulder line and the bottom edge on the hip line', () => {
    expect(rib.anchor[1]).toBeLessThan(rib.height * 0.1);
  });
});

describe('pumpkin registration', () => {
  it('is pumpkin_face plus pumpkin_stem with a face oval opening', () => {
    expect(manifest.skins.pumpkin).toEqual(['pumpkin_face', 'pumpkin_stem']);
    expect(manifest.items.pumpkin_face.faceOval).toBeDefined();
    expect(manifest.skins.skeleton).toEqual(['skeleton_ribcage']);
    expect(manifest.items.bone_collar).toBeUndefined();
  });
});

describe('costume switch fade', () => {
  it('goes from 0 to 1, rising, and ends at 1', () => {
    expect(switchFade(0)).toBe(0);
    expect(switchFade(1)).toBe(1);
    expect(switchFade(2)).toBe(1);
    let prev = 0;
    for (let i = 1; i <= 20; i++) {
      const v = switchFade(i / 20);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
  });

  it('pops from the start scale to exactly 1', () => {
    expect(switchPop(0, 0.85)).toBe(0.85);
    expect(switchPop(1, 0.85)).toBe(1);
    expect(switchPop(5, 0.85)).toBe(1);
  });
});
