import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { COSTUME_LUTS, LutFader, NEUTRAL_LUT, applyLut, lutId, selectLut } from '../../src/lens/color-lut';
import { faceRegions } from '../../src/lens/face-regions';
import { REGION_FLOATS, bloomAmount, cleanVignette, skinSmoothWeight } from '../../src/render/lens-math';

const grey: [number, number, number] = [0.5, 0.5, 0.5];
const full = 1;

describe('selectLut and applyLut', () => {
  it('vampire is cool red: red up, blue slightly up, green down', () => {
    const [r, g, b] = applyLut(grey, selectLut('vampire'), full);
    expect(r).toBeGreaterThan(0.5);
    expect(g).toBeLessThan(0.5);
    expect(r - Math.max(g, b)).toBeGreaterThan(0.05);
    expect(b).toBeGreaterThan(g);
  });
  it('ghost is cool blue', () => {
    const [r, g, b] = applyLut(grey, selectLut('ghost'), full);
    expect(b).toBeGreaterThan(0.55);
    expect(b).toBeGreaterThan(g);
    expect(g).toBeGreaterThan(r);
  });
  it('witch is purple: red and blue above green', () => {
    const [r, g, b] = applyLut(grey, selectLut('witch'), full);
    expect(r).toBeGreaterThan(g);
    expect(b).toBeGreaterThan(g);
    expect(b).toBeGreaterThan(r);
  });
  it('pumpkin is warm orange: red > green > blue', () => {
    const [r, g, b] = applyLut(grey, selectLut('pumpkin'), full);
    expect(r).toBeGreaterThan(g);
    expect(g).toBeGreaterThan(b);
    expect(r - b).toBeGreaterThan(0.1);
  });
  it('unknown, missing and prototype names are neutral and leave colours alone', () => {
    for (const id of ['default', 'skeleton', 'nope', '', null, undefined, 'toString', '__proto__']) expect(selectLut(id)).toBe(NEUTRAL_LUT);
    expect(applyLut([0.2, 0.5, 0.9], NEUTRAL_LUT, full)).toEqual([0.2, 0.5, 0.9]);
  });
  it('strength 0 is untouched, and the result stays in 0..1', () => {
    expect(applyLut([0.3, 0.4, 0.5], selectLut('ghost'), 0)).toEqual([0.3, 0.4, 0.5]);
    for (const id of Object.keys(COSTUME_LUTS)) {
      for (const c of [[0, 0, 0], [1, 1, 1], [1, 0, 1]] as [number, number, number][]) {
        for (const v of applyLut(c, COSTUME_LUTS[id], full)) {
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThanOrEqual(1);
        }
      }
    }
  });
  it('the default strength is a partial grade', () => {
    const half = applyLut(grey, selectLut('pumpkin'));
    const fullG = applyLut(grey, selectLut('pumpkin'), 1);
    expect(half[0]).toBeGreaterThan(0.5);
    expect(half[0]).toBeLessThan(fullG[0]);
  });
});

describe('LutFader', () => {
  const out = { lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1] };
  it('cross fades over the switch time and settles on the target', () => {
    const f = new LutFader();
    f.set('pumpkin', 1000);
    f.update(1000, out);
    expect(out.gain[0]).toBeCloseTo(1, 6);
    f.update(1000 + CONFIG.SWITCH_FADE_MS / 2, out);
    expect(out.gain[0]).toBeGreaterThan(1);
    expect(out.gain[0]).toBeLessThan(COSTUME_LUTS.pumpkin.gain[0]);
    f.update(1000 + CONFIG.SWITCH_FADE_MS, out);
    expect(out.gain[0]).toBeCloseTo(COSTUME_LUTS.pumpkin.gain[0], 6);
  });
  it('starts a new fade from the current blend', () => {
    const f = new LutFader();
    f.set('pumpkin', 0);
    f.set('ghost', CONFIG.SWITCH_FADE_MS / 2);
    f.update(CONFIG.SWITCH_FADE_MS / 2, out);
    expect(out.gain[0]).toBeGreaterThan(1);
  });
});

describe('clean look maths', () => {
  const W = 1000;
  const H = 1000;
  // A symmetric synthetic face on a 478 landmark list; every landmark defaults to the face centre.
  const lm = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 1 }));
  const put = (idx: number[], cx: number, cy: number, rx: number, ry: number): void => {
    idx.forEach((i, k) => {
      const a = (k / idx.length) * Math.PI * 2;
      lm[i] = { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry, z: 0, visibility: 1 };
    });
  };
  const regions = new Float32Array(REGION_FLOATS);
  put([10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109], 0.5, 0.5, 0.3, 0.4);
  lm[234] = { x: 0.2, y: 0.5, z: 0, visibility: 1 };
  lm[454] = { x: 0.8, y: 0.5, z: 0, visibility: 1 };
  put([33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246], 0.38, 0.4, 0.04, 0.02);
  lm[33] = { x: 0.34, y: 0.4, z: 0, visibility: 1 };
  lm[133] = { x: 0.42, y: 0.4, z: 0, visibility: 1 };
  put([362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384, 398], 0.62, 0.4, 0.04, 0.02);
  lm[362] = { x: 0.58, y: 0.4, z: 0, visibility: 1 };
  lm[263] = { x: 0.66, y: 0.4, z: 0, visibility: 1 };
  put([70, 63, 105, 66, 107, 55, 65, 52, 53, 46], 0.38, 0.33, 0.05, 0.01);
  lm[46] = { x: 0.33, y: 0.33, z: 0, visibility: 1 };
  lm[107] = { x: 0.43, y: 0.33, z: 0, visibility: 1 };
  put([300, 293, 334, 296, 336, 285, 295, 282, 283, 276], 0.62, 0.33, 0.05, 0.01);
  lm[276] = { x: 0.67, y: 0.33, z: 0, visibility: 1 };
  lm[336] = { x: 0.57, y: 0.33, z: 0, visibility: 1 };
  put([61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185], 0.5, 0.66, 0.06, 0.02);
  lm[61] = { x: 0.44, y: 0.66, z: 0, visibility: 1 };
  lm[291] = { x: 0.56, y: 0.66, z: 0, visibility: 1 };
  put([78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191], 0.5, 0.66, 0.04, 0.01);
  lm[78] = { x: 0.46, y: 0.66, z: 0, visibility: 1 };
  lm[308] = { x: 0.54, y: 0.66, z: 0, visibility: 1 };
  expect(faceRegions(lm, W, H, regions)).toBe(true);

  it('skin smoothing is 0 inside both eyes, both brows and the lips', () => {
    for (const [x, y] of [[0.38, 0.4], [0.62, 0.4], [0.38, 0.33], [0.62, 0.33], [0.5, 0.66], [0.47, 0.66]]) {
      expect(skinSmoothWeight(regions, x * W, y * H), `${x},${y}`).toBe(0);
    }
  });
  it('skin smoothing is positive on the cheeks and forehead, and 0 outside the face', () => {
    expect(skinSmoothWeight(regions, 0.3 * W, 0.55 * H)).toBeGreaterThan(0);
    expect(skinSmoothWeight(regions, 0.7 * W, 0.55 * H)).toBeGreaterThan(0);
    expect(skinSmoothWeight(regions, 0.5 * W, 0.2 * H)).toBeGreaterThan(0);
    expect(skinSmoothWeight(regions, 0.3 * W, 0.55 * H)).toBeLessThanOrEqual(CONFIG.CLEAN_SKIN_SMOOTH);
    expect(skinSmoothWeight(regions, 0.02 * W, 0.02 * H)).toBe(0);
  });
  it('vignette is slight: 1 in the middle, darker but not black in the corner', () => {
    expect(cleanVignette(0)).toBe(1);
    expect(cleanVignette(1)).toBeLessThan(1);
    expect(cleanVignette(1)).toBeGreaterThan(0.7);
    expect(cleanVignette(0.9)).toBeLessThanOrEqual(cleanVignette(0.6));
  });
  it('bloom is 0 below the threshold and grows with brightness', () => {
    expect(bloomAmount([0.2, 0.5, 0.69, 0.3])).toBe(0);
    expect(bloomAmount([])).toBe(0);
    expect(bloomAmount([1, 1, 1, 1, 1, 1, 1, 1])).toBeCloseTo(CONFIG.CLEAN_BLOOM, 6);
    expect(bloomAmount([0.9, 0.9])).toBeGreaterThan(bloomAmount([0.8, 0.8]));
  });
});

describe('lutId', () => {
  it('names the grade or neutral', () => {
    expect(lutId('vampire')).toBe('vampire');
    expect(lutId('default')).toBe('neutral');
    expect(lutId(null)).toBe('neutral');
  });
});
