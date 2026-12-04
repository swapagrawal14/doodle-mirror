import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { FACE_OVAL, faceRegions } from '../../src/lens/face-regions';
import { INNER_LIPS_HOLE, LEFT_EYE_HOLE, RIGHT_EYE_HOLE } from '../../src/lens/face-mesh';
import type { Landmark } from '../../src/tracking/types';
import {
  REGION_FLOATS,
  needsBasePass,
  faceSmoothScale,
  preserveWeight,
  smoothingScale,
  bandSoftHalf,
  bandTone,
  boostSaturation,
  celColour,
  coverUv,
  defaultLensParams,
  grainAlpha,
  luma,
  maskEdge,
  toeGain,
  featherHalfWidth,
  grainValue,
  inkAmount,
  inkWidthCanvasPx,
  lensSize,
  outputSize,
  passSize,
  quantise,
  skinAmount,
  toneBand,
  vignetteAmount,
  wobbleFrame,
  wobbleOffset,
  wobbleSeed,
} from '../../src/render/lens-math';

describe('lensSize', () => {
  it('caps the height at 720 and keeps the aspect', () => {
    expect(lensSize(1920, 1080, 720)).toEqual({ w: 1280, h: 720 });
    expect(lensSize(1080, 1920, 720)).toEqual({ w: 404, h: 720 });
  });
  it('does not upscale', () => {
    expect(lensSize(640, 480, 720)).toEqual({ w: 640, h: 480 });
  });
  it('survives a zero sized video', () => {
    expect(lensSize(0, 0, 720)).toEqual({ w: 2, h: 2 });
  });
});

describe('passSize', () => {
  it('downscales and clamps the scale', () => {
    expect(passSize(1280, 720, 0.5)).toEqual({ w: 640, h: 360 });
    expect(passSize(1280, 720, 2)).toEqual({ w: 1280, h: 720 });
    expect(passSize(1280, 720, 0)).toEqual({ w: 320, h: 180 });
  });
});

describe('quantise', () => {
  it('gives 6 distinct levels per channel', () => {
    const seen = new Set<number>();
    for (let i = 0; i <= 100; i++) seen.add(quantise(i / 100, 6));
    expect(seen.size).toBe(6);
    expect(quantise(0, 6)).toBe(0);
    expect(quantise(1, 6)).toBe(1);
  });
  it('clamps out of range input', () => {
    expect(quantise(-1, 6)).toBe(0);
    expect(quantise(2, 6)).toBe(1);
  });
});

describe('boostSaturation', () => {
  it('leaves grey unchanged and spreads colour', () => {
    expect(boostSaturation([0.5, 0.5, 0.5], 1.5)).toEqual([0.5, 0.5, 0.5]);
    const [r, , b] = boostSaturation([0.6, 0.4, 0.3], 1.5);
    expect(r - b).toBeGreaterThan(0.3);
  });
  it('clamps to 0..1', () => {
    for (const c of boostSaturation([1, 0, 0], 3)) expect(c).toBeGreaterThanOrEqual(0);
  });
});

describe('inkAmount', () => {
  it('is near zero on flat areas and near one on strong lines', () => {
    expect(inkAmount(0, 0.3)).toBeLessThan(0.05);
    expect(inkAmount(0.3, 0.3)).toBeGreaterThan(0.3);
    expect(inkAmount(0.6, 0.3)).toBeGreaterThan(0.95);
  });
  it('a higher threshold gives fewer lines', () => {
    expect(inkAmount(0.1, 0.6)).toBeLessThan(inkAmount(0.1, 0.1));
  });
});

describe('featherHalfWidth', () => {
  it('is 0 px wide at the minimum and grows with the feather', () => {
    expect(featherHalfWidth(0, 720, 256)).toBe(0.01);
    expect(featherHalfWidth(4, 720, 256)).toBeGreaterThan(featherHalfWidth(2, 720, 256));
  });
  it('matches a 2 px feather at 720p: half a mask texel is ~1.4 px', () => {
    expect(featherHalfWidth(2, 720, 256)).toBeCloseTo(0.5 * 2 / (720 / 256), 5);
  });
  it('never exceeds 0.49', () => {
    expect(featherHalfWidth(1000, 720, 256)).toBe(0.49);
  });
});

describe('coverUv', () => {
  it('crops the sides of a wide texture', () => {
    const c = coverUv(2000, 1000, 500, 1000);
    expect(c.sx).toBeCloseTo(0.25);
    expect(c.ox).toBeCloseTo(0.375);
    expect(c.sy).toBe(1);
  });
  it('crops top and bottom of a tall texture', () => {
    const c = coverUv(1000, 2000, 1000, 500);
    expect(c.sy).toBeCloseTo(0.25);
    expect(c.oy).toBeCloseTo(0.375);
  });
});

describe('defaultLensParams', () => {
  it('comes from CONFIG', () => {
    expect(defaultLensParams().bands).toBe(4);
    expect(defaultLensParams().clean).toBe(1);
    expect(defaultLensParams().inkStrength).toBe(0);
  });
});

describe('outputSize', () => {
  it('caps dpr at 2', () => {
    const a = outputSize(1280, 720, 500, 281, 2, 1);
    const b = outputSize(1280, 720, 500, 281, 3, 1);
    expect(b).toEqual(a);
    expect(a.w).toBe(1000);
    expect(a.pxScale).toBe(2);
  });
  it('caps the long side at maxSide even when the short side minimum would raise it', () => {
    const o = outputSize(1280, 720, 1000, 562, 2, 0.875, 720);
    expect(Math.max(o.w, o.h)).toBeLessThanOrEqual(720);
    expect(o.w / o.h).toBeCloseTo(16 / 9, 1);
    const p = outputSize(720, 1280, 400, 711, 2, 0.875, 720);
    expect(Math.max(p.w, p.h)).toBeLessThanOrEqual(720);
  });
  it('leaves the size alone when maxSide is not reached', () => {
    expect(outputSize(640, 480, 300, 225, 2, 1, 720)).toEqual(outputSize(640, 480, 300, 225, 2, 1, 2000));
  });
  it('caps the long side at 1280', () => {
    const o = outputSize(1280, 720, 1000, 562, 2, 1);
    expect(Math.max(o.w, o.h)).toBeLessThanOrEqual(1280);
    expect(o.w / o.h).toBeCloseTo(16 / 9, 1);
  });
  it('gives even sizes', () => {
    for (const [cw, dpr, s] of [[333, 2.625, 0.875], [401, 1.5, 0.75], [277, 3, 1]] as const) {
      const o = outputSize(1280, 720, cw, Math.round((cw * 9) / 16), dpr, s);
      expect(o.w % 2).toBe(0);
      expect(o.h % 2).toBe(0);
    }
  });
  it('never returns a short side under 480', () => {
    const o = outputSize(1280, 720, 200, 112, 1, 0.75);
    expect(Math.min(o.w, o.h)).toBeGreaterThanOrEqual(480);
    const p = outputSize(720, 1280, 100, 178, 1, 0.75);
    expect(Math.min(p.w, p.h)).toBeGreaterThanOrEqual(480);
  });
  it('keeps the video aspect in portrait', () => {
    const o = outputSize(720, 1280, 360, 640, 2, 1);
    expect(o.w / o.h).toBeCloseTo(9 / 16, 2);
    expect(o.h).toBeLessThanOrEqual(1280);
  });
  it('shrinks with the resolution scale', () => {
    const full = outputSize(1280, 720, 640, 360, 2, 1);
    const low = outputSize(1280, 720, 640, 360, 2, 0.75);
    expect(low.w).toBeLessThan(full.w);
  });
  it('survives an unknown video size', () => {
    const o = outputSize(0, 0, 300, 400, 1, 1);
    expect(o.w).toBeGreaterThan(0);
  });
});

describe('cel look maths', () => {
  const tones4 = CONFIG.LENS_BAND_TONES[4];
  const tones3 = CONFIG.LENS_BAND_TONES[3];
  it('toneBand is flat inside a band and steps at the edges', () => {
    expect(toneBand(0.1, 4, tones4)).toBe(tones4[0]);
    expect(toneBand(0.3, 4, tones4)).toBe(tones4[1]);
    expect(toneBand(0.6, 4, tones4)).toBe(tones4[2]);
    expect(toneBand(0.9, 4, tones4)).toBe(tones4[3]);
    expect(toneBand(0.5, 3, tones3)).toBe(tones3[1]);
  });
  it('a soft edge blends over the requested width only', () => {
    const soft = bandSoftHalf(1 / 100, 1.5); // luma changes 0.01 per px
    expect(soft).toBeCloseTo(0.0075);
    expect(toneBand(0.25 - soft * 1.01, 4, tones4)).toBe(tones4[0]);
    expect(toneBand(0.25 + soft * 1.01, 4, tones4)).toBe(tones4[1]);
    const mid = toneBand(0.25, 4, tones4, soft);
    expect(mid).toBeGreaterThan(tones4[0]);
    expect(mid).toBeLessThan(tones4[1]);
  });
  it('bandTone clamps its index', () => {
    expect(bandTone(-3, 3)).toBe(CONFIG.LENS_BAND_TONES[3][0]);
    expect(bandTone(9, 3)).toBe(CONFIG.LENS_BAND_TONES[3][2]);
  });
  it('skinAmount likes warm skin colours and rejects blue, grey and green', () => {
    expect(skinAmount(0.9, 0.7, 0.55)).toBeGreaterThan(0.8);
    expect(skinAmount(0.3, 0.5, 0.9)).toBe(0);
    expect(skinAmount(0.5, 0.5, 0.5)).toBe(0);
    expect(skinAmount(0.2, 0.9, 0.3)).toBe(0);
  });
  it('celColour lifts skin to the floor tone and warms it', () => {
    const preset = { bands: 3, saturation: 1.55, skinWarm: 0.09 };
    const shadowSkin = celColour([0.4, 0.28, 0.22], preset);
    const peak = Math.max(...shadowSkin);
    expect(peak).toBeGreaterThanOrEqual(CONFIG.LENS_SKIN_MIN_TONE - 1e-6);
    expect(shadowSkin[0]).toBeGreaterThan(shadowSkin[2]);
  });
  it('celColour keeps near black dark and gives flat colour per band', () => {
    const preset = { bands: 4, saturation: 1.4, skinWarm: 0.07 };
    const black = celColour([0.03, 0.03, 0.04], preset);
    expect(Math.max(...black)).toBeLessThan(0.5);
    const a = celColour([0.2, 0.5, 0.9], preset);
    const b = celColour([0.21, 0.52, 0.93], preset);
    for (let i = 0; i < 3; i++) expect(Math.abs(a[i] - b[i])).toBeLessThan(0.05);
  });
  it('near black stays under 20% luminance and keeps its hue on every look', () => {
    for (const look of ['low', 'medium', 'strong'] as const) {
      const preset = CONFIG.LENS_INTENSITY_PRESETS[look];
      for (const px of [[12, 12, 16], [0, 0, 0], [20, 18, 24], [30, 24, 20]]) {
        const rgb: [number, number, number] = [px[0] / 255, px[1] / 255, px[2] / 255];
        const out = celColour(rgb, preset);
        expect(luma(out[0], out[1], out[2])).toBeLessThan(0.2);
      }
      const out = celColour([12 / 255, 12 / 255, 16 / 255], preset);
      expect(out[2]).toBeGreaterThanOrEqual(out[0]);
      expect(out[0]).toBeCloseTo(out[1], 5);
      // Not a blue streak: blue is at most the input ratio times the saturation boost.
      expect(out[2] / Math.max(out[0], 1e-6)).toBeLessThan(1.6);
    }
  });
  it('hue is preserved in mid tones (channel order and ratio)', () => {
    const preset = CONFIG.LENS_INTENSITY_PRESETS.medium;
    const out = celColour([0.5, 0.3, 0.2], preset);
    expect(out[0]).toBeGreaterThan(out[1]);
    expect(out[1]).toBeGreaterThan(out[2]);
  });
  it('toeGain darkens darks only, and never for skin', () => {
    expect(toeGain(0)).toBeCloseTo(CONFIG.LENS_DARK_MUL, 8);
    expect(toeGain(0.5)).toBe(1);
    expect(toeGain(0, 1)).toBe(1);
  });
  it('maskEdge is monotonic, 0 and 1 at the ends, with no outline term', () => {
    const half = featherHalfWidth(3, 720, 256);
    expect(maskEdge(0, half)).toBe(0);
    expect(maskEdge(1, half)).toBe(1);
    let prev = 0;
    for (let i = 0; i <= 200; i++) {
      const v = maskEdge(i / 200, half);
      expect(v).toBeGreaterThanOrEqual(prev);
      expect(v).toBeLessThanOrEqual(1);
      prev = v;
    }
    // The cut sits just inside the person: 0.5 confidence is still mostly transparent.
    expect(maskEdge(0.5, half)).toBeLessThan(0.5);
  });
  it('feather is 2 to 4 px by default and in the debug slider', () => {
    expect(CONFIG.LENS_FEATHER_PX).toBeGreaterThanOrEqual(2);
    expect(CONFIG.LENS_FEATHER_PX).toBeLessThanOrEqual(4);
    expect(defaultLensParams().featherPx).toBe(CONFIG.LENS_FEATHER_PX);
  });
  it('grainAlpha makes light flecks weaker than dark ones', () => {
    expect(grainAlpha(0.8, 0.14)).toBeLessThan(grainAlpha(-0.8, 0.14));
    expect(grainAlpha(0, 0.14)).toBe(0);
  });
  it('wobbleFrame steps hz times a second and wobbleSeed cycles', () => {
    expect(wobbleFrame(0, 4)).toBe(0);
    expect(wobbleFrame(249, 4)).toBe(0);
    expect(wobbleFrame(250, 4)).toBe(1);
    expect(wobbleFrame(1000, 4)).toBe(4);
    expect(wobbleSeed(0, 3)).toBe(0);
    expect(wobbleSeed(4, 3)).toBe(1);
    expect(wobbleSeed(-1, 3)).toBe(2);
  });
  it('wobbleOffset is deterministic, bounded by the amplitude and differs between seeds', () => {
    const a = wobbleOffset(0.3, 0.4, 0.75, 1, 1.5);
    const b = wobbleOffset(0.3, 0.4, 0.75, 1, 1.5);
    expect(a).toEqual(b);
    const c = wobbleOffset(0.3, 0.4, 0.75, 2, 1.5);
    expect(c).not.toEqual(a);
    for (let i = 0; i < 50; i++) {
      const o = wobbleOffset(i / 50, (i * 7) % 50 / 50, 0.75, i % 3, 1.5);
      expect(Math.abs(o[0])).toBeLessThanOrEqual(1.5);
      expect(Math.abs(o[1])).toBeLessThanOrEqual(1.5);
    }
  });
  it('vignetteAmount is 0 in the middle and grows to the strength at the corner', () => {
    expect(vignetteAmount(0, 0.45, 1, 0.4)).toBe(0);
    expect(vignetteAmount(1, 0.45, 1, 0.4)).toBeCloseTo(0.4);
    expect(vignetteAmount(0.7, 0.45, 1, 0.4)).toBeGreaterThan(0);
    expect(vignetteAmount(0.7, 0.45, 1, 0.4)).toBeLessThan(0.4);
  });
  it('grainValue stays in -1..1 and has real spread', () => {
    let min = 1;
    let max = -1;
    for (let y = 0; y < 40; y++) {
      for (let x = 0; x < 40; x++) {
        const g = grainValue(x, y);
        min = Math.min(min, g);
        max = Math.max(max, g);
      }
    }
    expect(min).toBeGreaterThanOrEqual(-1);
    expect(max).toBeLessThanOrEqual(1);
    expect(max - min).toBeGreaterThan(1.2);
  });
  it('inkWidthCanvasPx scales css px by pxScale', () => {
    expect(inkWidthCanvasPx(3, 2)).toBe(6);
  });
});

describe('eye and mouth preserve', () => {
  const W = 640;
  const H = 480;
  // A synthetic face: eyes and mouth rings around known centres, jaw ring around the face centre.
  function synthFace(): Landmark[] {
    const lm: Landmark[] = [];
    for (let i = 0; i < 478; i++) lm.push({ x: 0.5, y: 0.5, z: 0, visibility: 1 });
    const ring = (idx: readonly number[], cx: number, cy: number, rx: number, ry: number): void => {
      idx.forEach((i, k) => {
        const a = (k / idx.length) * Math.PI * 2;
        lm[i] = { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry, z: 0, visibility: 1 };
      });
    };
    ring(FACE_OVAL, 0.5, 0.5, 0.25, 0.35);
    ring(RIGHT_EYE_HOLE, 0.4, 0.4, 0.04, 0.015);
    ring(LEFT_EYE_HOLE, 0.6, 0.4, 0.04, 0.015);
    ring(INNER_LIPS_HOLE, 0.5, 0.65, 0.05, 0.02);
    // Axis points (eye and mouth corners, cheeks).
    lm[33] = { x: 0.36, y: 0.4, z: 0, visibility: 1 };
    lm[133] = { x: 0.44, y: 0.4, z: 0, visibility: 1 };
    lm[362] = { x: 0.56, y: 0.4, z: 0, visibility: 1 };
    lm[263] = { x: 0.64, y: 0.4, z: 0, visibility: 1 };
    lm[78] = { x: 0.45, y: 0.65, z: 0, visibility: 1 };
    lm[308] = { x: 0.55, y: 0.65, z: 0, visibility: 1 };
    lm[234] = { x: 0.25, y: 0.5, z: 0, visibility: 1 };
    lm[454] = { x: 0.75, y: 0.5, z: 0, visibility: 1 };
    return lm;
  }
  const regions = new Float32Array(REGION_FLOATS);
  faceRegions(synthFace(), W, H, regions);

  it('is 1 at both eye centres and the inner mouth, with smoothing 0', () => {
    for (const [x, y] of [[0.4, 0.4], [0.6, 0.4], [0.5, 0.65]]) {
      expect(preserveWeight(regions, x * W, y * H)).toBe(1);
      expect(smoothingScale(regions, x * W, y * H)).toBe(0);
    }
  });

  it('is 0 on the cheek, forehead and outside the face', () => {
    expect(preserveWeight(regions, 0.3 * W, 0.55 * H)).toBe(0);
    expect(preserveWeight(regions, 0.5 * W, 0.2 * H)).toBe(0);
    expect(preserveWeight(regions, 0.05 * W, 0.05 * H)).toBe(0);
  });

  it('reduces smoothing inside the face oval and keeps full smoothing outside', () => {
    expect(faceSmoothScale(regions, 0.4 * W, 0.52 * H)).toBeCloseTo(CONFIG.LENS_FACE_SMOOTH, 5);
    expect(smoothingScale(regions, 0.3 * W, 0.55 * H)).toBeLessThan(1);
    expect(faceSmoothScale(regions, 0.05 * W, 0.05 * H)).toBe(1);
    expect(smoothingScale(regions, 0.05 * W, 0.05 * H)).toBe(1);
  });

  it('fades in across the edge of an eye', () => {
    const inner = preserveWeight(regions, 0.4 * W, 0.4 * H);
    const edge = preserveWeight(regions, 0.4 * W + regions[4] * 1.0, 0.4 * H);
    expect(edge).toBeGreaterThan(0);
    expect(edge).toBeLessThan(inner);
  });

  it('refuses a short landmark list', () => {
    expect(faceRegions([], W, H, new Float32Array(REGION_FLOATS))).toBe(false);
  });
});

describe('needsBasePass', () => {
  it('is skipped only in Clean without a face', () => {
    expect(needsBasePass(true, false)).toBe(false);
    expect(needsBasePass(true, true)).toBe(true);
    expect(needsBasePass(false, false)).toBe(true);
    expect(needsBasePass(false, true)).toBe(true);
  });
});
