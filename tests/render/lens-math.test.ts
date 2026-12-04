import { describe, expect, it } from 'vitest';
import {
  boostSaturation,
  coverUv,
  defaultLensParams,
  featherHalfWidth,
  inkAmount,
  lensSize,
  outputSize,
  passSize,
  quantise,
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
    expect(defaultLensParams().levels).toBe(6);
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
