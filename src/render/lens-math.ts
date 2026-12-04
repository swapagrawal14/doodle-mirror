// Pure helpers for the Doodle Lens shader. The GLSL in lens.ts mirrors these, so the maths is testable without WebGL.
import { CONFIG } from '../config';

/** Strength sliders, shown in the debug panel only. Defaults come from CONFIG. */
export interface LensParams {
  smoothRadius: number;
  levels: number;
  saturation: number;
  inkStrength: number;
  inkThreshold: number;
  grain: number;
  featherPx: number;
}

export function defaultLensParams(): LensParams {
  return {
    smoothRadius: CONFIG.LENS_SMOOTH_RADIUS,
    levels: CONFIG.LENS_LEVELS,
    saturation: CONFIG.LENS_SATURATION,
    inkStrength: CONFIG.LENS_INK_STRENGTH,
    inkThreshold: CONFIG.LENS_INK_THRESHOLD,
    grain: CONFIG.LENS_GRAIN,
    featherPx: CONFIG.LENS_FEATHER_PX,
  };
}

/** Canvas size: the video aspect, never taller than `maxHeight`, even numbers. */
export function lensSize(videoW: number, videoH: number, maxHeight: number): { w: number; h: number } {
  if (!(videoW > 0) || !(videoH > 0)) return { w: 2, h: 2 };
  const h = Math.max(2, Math.min(videoH, maxHeight));
  const w = Math.max(2, Math.round((videoW * h) / videoH));
  return { w: w - (w % 2), h: h - (h % 2) };
}

/** Size of the downscaled smoothing and ink passes. */
export function passSize(w: number, h: number, scale: number): { w: number; h: number } {
  const s = Math.min(1, Math.max(0.25, scale));
  return { w: Math.max(2, Math.round(w * s)), h: Math.max(2, Math.round(h * s)) };
}

/** Quantises 0..1 to `levels` evenly spaced values. */
export function quantise(v: number, levels: number): number {
  const n = Math.max(2, Math.round(levels)) - 1;
  return Math.round(Math.min(1, Math.max(0, v)) * n) / n;
}

/** Scales the distance from the luma grey by `amount` (1 = unchanged). Result is clamped to 0..1. */
export function boostSaturation(rgb: readonly [number, number, number], amount: number): [number, number, number] {
  const luma = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
  const f = (c: number): number => Math.min(1, Math.max(0, luma + (c - luma) * amount));
  return [f(rgb[0]), f(rgb[1]), f(rgb[2])];
}

/**
 * XDoG ink amount (0 = paper, 1 = full pen line). `dog` is blurred minus sharp luma, so thin dark lines
 * are positive and flat areas are zero.
 */
export function inkAmount(dog: number, threshold: number, gain = CONFIG.LENS_INK_GAIN, sharpness = CONFIG.LENS_INK_SHARPNESS): number {
  const t = 0.5 * (1 + Math.tanh(sharpness * (dog * gain - threshold)));
  return Math.min(1, Math.max(0, (t - 0.05) / 0.95));
}

/**
 * Half width, in mask confidence units around 0.5, of the smoothstep that feathers the person edge to
 * `featherPx` output pixels. The segmenter's confidence ramps across about one mask texel at the edge,
 * and one mask texel covers `outputH / maskH` output pixels.
 */
export function featherHalfWidth(featherPx: number, outputH: number, maskH: number): number {
  const texelPx = Math.max(1e-6, outputH / Math.max(1, maskH));
  return Math.min(0.49, Math.max(0.01, (0.5 * Math.max(0, featherPx)) / texelPx));
}

/** Scale and offset that cover-fit a texture into an output: `uv = outUv * scale + offset`. */
export function coverUv(texW: number, texH: number, outW: number, outH: number): { sx: number; sy: number; ox: number; oy: number } {
  const texAspect = texW / texH;
  const outAspect = outW / outH;
  if (texAspect > outAspect) {
    const sx = outAspect / texAspect; // texture is wider: crop the sides
    return { sx, sy: 1, ox: (1 - sx) / 2, oy: 0 };
  }
  const sy = texAspect / outAspect;
  return { sx: 1, sy, ox: 0, oy: (1 - sy) / 2 };
}
