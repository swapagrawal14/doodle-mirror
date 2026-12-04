// Pure helpers for the Doodle Lens shader. The GLSL in lens.ts mirrors these, so the maths is testable without WebGL.
import { CONFIG } from '../config';

/** Look settings. The three intensity presets set them (lens/intensity.ts), the debug sliders edit them live. */
export interface LensParams {
  /** Flat tone bands, 3 or 4. */
  bands: number;
  saturation: number;
  /** Ink line width in css px (2 to 4). */
  inkPx: number;
  inkStrength: number;
  /** Wobble displacement of the ink in css px. */
  wobbleAmpPx: number;
  /** Paper grain amplitude 0..1 and vignette strength 0..1 (the paper overlay). */
  grain: number;
  vignette: number;
  /** How much skin shifts toward warm red. */
  skinWarm: number;
  featherPx: number;
  /** Tap spacing in texels of the edge preserving smoothing pass. Lower = less smeary clothes. */
  smoothRadius: number;
  /** 1 for the Clean look (real camera pixels, see cleanColour), 0 for the cartoon looks. */
  clean: number;
}

export function defaultLensParams(): LensParams {
  const p = CONFIG.LENS_INTENSITY_PRESETS[CONFIG.LENS_DEFAULT_LOOK];
  return { ...p, featherPx: CONFIG.LENS_FEATHER_PX };
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function smoothstep(a: number, b: number, x: number): number {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/** Ink line width in canvas pixels for a width in css pixels. */
export function inkWidthCanvasPx(inkPx: number, pxScale: number): number {
  return inkPx * pxScale;
}

/** Tone multiplier of band `index` (clamped) for a `bands` band look. */
export function bandTone(index: number, bands: number, tones: readonly number[] = CONFIG.LENS_BAND_TONES[bands === 4 ? 4 : 3]): number {
  const i = Math.min(bands - 1, Math.max(0, Math.floor(index)));
  return tones[Math.min(tones.length - 1, i)];
}

/**
 * Flat tone for luma `l` (0..1): `bands` equal bands, each one fixed tone. `softL` is the half width of the smoothstep at
 * each band edge in luma units (0 = hard step). The shader sets it from fwidth so edges are about LENS_BAND_EDGE_PX wide.
 */
export function toneBand(l: number, bands: number, tones: readonly number[], softL = 0): number {
  const n = bands === 4 ? 4 : 3;
  let tone = bandTone(0, n, tones);
  for (let k = 1; k < n; k++) {
    const edge = k / n;
    const t = softL > 0 ? smoothstep(edge - softL, edge + softL, l) : l >= edge ? 1 : 0;
    tone += t * (bandTone(k, n, tones) - bandTone(k - 1, n, tones));
  }
  return tone;
}

/** Luma stretch applied before the band split. */
export function bandInput(luma: number): number {
  return clamp01((luma - CONFIG.LENS_LUMA_LO) / (CONFIG.LENS_LUMA_HI - CONFIG.LENS_LUMA_LO));
}

/** Half width in luma units of a band edge that is `edgePx` pixels wide where luma changes by `lumaPerPx` per pixel. */
export function bandSoftHalf(lumaPerPx: number, edgePx: number = CONFIG.LENS_BAND_EDGE_PX): number {
  return Math.max(CONFIG.LENS_BAND_MIN_SOFT, Math.abs(lumaPerPx) * edgePx * 0.5);
}

/** Skin-likeness 0..1 of a colour: warm hue (red to orange), moderate saturation, not too dark. */
export function skinAmount(r: number, g: number, b: number): number {
  if (!(r >= g && r >= b)) return 0;
  const d = r - Math.min(g, b);
  if (d < 1e-4 || r < 1e-4) return 0;
  const sat = d / r;
  const hue = (60 * Math.max(0, g - b)) / d;
  const hueW = 1 - smoothstep(35, 55, hue);
  const satW = smoothstep(0.1, 0.2, sat) * (1 - smoothstep(0.55, 0.75, sat));
  const valW = smoothstep(0.25, 0.4, r);
  return hueW * satW * valW;
}

export function luma(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/** Gain that keeps darks dark: `LENS_DARK_MUL` below `LENS_DARK_LUMA`, 1 above, with a crisp edge. Skin is exempt (`skin` 0..1). */
export function toeGain(l: number, skin = 0): number {
  const dark = 1 - smoothstep(CONFIG.LENS_DARK_LUMA - 0.02, CONFIG.LENS_DARK_LUMA + 0.02, l);
  return 1 - dark * (1 - CONFIG.LENS_DARK_MUL) * (1 - skin);
}

/** Half width of the mask smoothstep, capped so both ends stay inside 0..1 (full coverage at confidence 1, none at 0). */
export function maskHalf(half: number, centre: number = 0.5 + CONFIG.LENS_MASK_ERODE): number {
  return Math.min(half, centre, 1 - centre);
}

/**
 * Mask coverage 0..1 from a segmentation confidence `m`: a smoothstep of half width `half` centred slightly inside the
 * person (0.5 + LENS_MASK_ERODE). Monotonic, 0 at the low end, 1 at the high end, and no outline term. Mirrors maskAt in lens.ts.
 */
export function maskEdge(m: number, half: number, centre: number = 0.5 + CONFIG.LENS_MASK_ERODE): number {
  const h = maskHalf(half, centre);
  return smoothstep(centre - h, centre + h, m);
}

/** Paper grain overlay alpha at grain value `g` (-1..1): light flecks are weaker than dark ones so darks are not lifted. */
export function grainAlpha(g: number, grain: number): number {
  return Math.abs(g) * grain * (g > 0 ? CONFIG.LENS_GRAIN_LIGHT_SCALE : 1);
}

/**
 * Cel colour of a smoothed camera colour: saturate (less on skin), take the pure hue (largest channel 1), then set its
 * value to the flat tone of its luma band. Skin is lifted to LENS_SKIN_MIN_TONE and warmed. Mirrors COMPOSE_FRAG in lens.ts.
 * `softL` is the band edge half width (see toneBand).
 */
export function celColour(
  rgb: readonly [number, number, number],
  preset: Pick<LensParams, 'bands' | 'saturation' | 'skinWarm'>,
  softL = 0,
): [number, number, number] {
  const skin = skinAmount(rgb[0], rgb[1], rgb[2]);
  const sat = preset.saturation + (Math.min(preset.saturation, CONFIG.LENS_SKIN_MAX_SAT) - preset.saturation) * skin;
  // Saturate without clamping the top: the hue is normalised by its largest channel below, so bright colours keep their hue.
  const l0 = luma(rgb[0], rgb[1], rgb[2]);
  const c = [Math.max(0, l0 + (rgb[0] - l0) * sat), Math.max(0, l0 + (rgb[1] - l0) * sat), Math.max(0, l0 + (rgb[2] - l0) * sat)];
  const l = luma(c[0], c[1], c[2]);
  const bands = preset.bands === 4 ? 4 : 3;
  const tones = CONFIG.LENS_BAND_TONES[bands];
  let tone = toneBand(bandInput(l), bands, tones, softL);
  tone += (Math.max(tone, CONFIG.LENS_SKIN_MIN_TONE) - tone) * skin;
  tone *= toeGain(l, skin);
  const mx = Math.max(c[0], c[1], c[2], 1e-3);
  const w = preset.skinWarm * skin;
  return [
    clamp01((c[0] / mx) * tone * (1 + w)),
    clamp01((c[1] / mx) * tone),
    clamp01((c[2] / mx) * tone * (1 - w)),
  ];
}

/** Number of the boil frame at `nowMs`: it steps `hz` times a second and is constant in between. */
export function wobbleFrame(nowMs: number, hz: number = CONFIG.LENS_WOBBLE_HZ): number {
  return Math.floor((nowMs / 1000) * hz);
}

/** Pattern index (0..variants-1) of a boil frame. */
export function wobbleSeed(frame: number, variants: number = CONFIG.LENS_WOBBLE_VARIANTS): number {
  const n = Math.max(1, Math.floor(variants));
  return ((frame % n) + n) % n;
}

function fract(v: number): number {
  return v - Math.floor(v);
}

/** Same hash as the GLSL `hash21` in lens.ts. */
export function hash21(x: number, y: number): number {
  return fract(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453);
}

/** Smooth value noise in 0..1. Same as the GLSL `vnoise`. */
export function valueNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash21(ix, iy);
  const b = hash21(ix + 1, iy);
  const c = hash21(ix, iy + 1);
  const d = hash21(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/**
 * Wobble displacement in px at normalised position (u, v) for a boil pattern `seed`. `aspect` is width / height.
 * Mirrored by `wobble()` in lens.ts. `out` receives dx, dy (no allocation when given).
 */
export function wobbleOffset(
  u: number,
  v: number,
  aspect: number,
  seed: number,
  ampPx: number,
  out: [number, number] = [0, 0],
  freq: number = CONFIG.LENS_WOBBLE_FREQ,
): [number, number] {
  const px = u * aspect * freq + seed * 37.7;
  const py = v * freq + seed * 19.3;
  out[0] = (valueNoise(px, py) - 0.5) * 2 * ampPx;
  out[1] = (valueNoise(px + 5.2, py + 1.3) - 0.5) * 2 * ampPx;
  return out;
}

/** Vignette strength 0..1 at normalised distance `dist` from the centre (corner = 1). */
export function vignetteAmount(dist: number, start: number, end: number, strength: number): number {
  return clamp01(strength) * smoothstep(start, end, dist);
}

/** Paper grain at a pixel: -1..1, fine per pixel noise plus soft fibres of `fibrePx` pixels. Mirrors `grain()` in lens.ts. */
export function grainValue(x: number, y: number, fibrePx: number = CONFIG.LENS_GRAIN_FIBRE_PX, cell = 1): number {
  const fine = hash21(Math.floor(x / cell), Math.floor(y / cell)) * 2 - 1;
  const fibre = valueNoise(x / fibrePx, y / (fibrePx * 3)) * 2 - 1;
  return Math.max(-1, Math.min(1, fine * 0.7 + fibre * 0.5));
}

/** Canvas size: the video aspect, never taller than `maxHeight`, even numbers. */
export function lensSize(videoW: number, videoH: number, maxHeight: number): { w: number; h: number } {
  if (!(videoW > 0) || !(videoH > 0)) return { w: 2, h: 2 };
  const h = Math.max(2, Math.min(videoH, maxHeight));
  const w = Math.max(2, Math.round((videoW * h) / videoH));
  return { w: w - (w % 2), h: h - (h % 2) };
}

/**
 * Lens canvas backing size. It has the video aspect and covers the CSS box at `min(dpr, LENS_DPR_CAP) * resScale`
 * device pixels per CSS pixel. The long side is capped at `LENS_MAX_SIDE`, the short side is never under
 * `LENS_MIN_SHORT_SIDE`, and both are even. `pxScale` is backing pixels per CSS pixel (the ink width multiplier).
 */
export function outputSize(
  videoW: number,
  videoH: number,
  cssW: number,
  cssH: number,
  dpr: number,
  resScale: number,
  /** Extra cap on the long side (the ResGovernor sets it once the frame rate drops). Applied last, so it also beats the short side minimum. */
  maxSide = Infinity,
): { w: number; h: number; pxScale: number } {
  const aspect = videoW > 0 && videoH > 0 ? videoW / videoH : cssW > 0 && cssH > 0 ? cssW / cssH : 1;
  const k = Math.min(Math.max(1, dpr || 1), CONFIG.LENS_DPR_CAP) * (resScale > 0 ? resScale : 1);
  let w = Math.max(2, cssW) * k;
  let h = w / aspect;
  const long = Math.max(w, h);
  if (long > CONFIG.LENS_MAX_SIDE) {
    const f = CONFIG.LENS_MAX_SIDE / long;
    w *= f;
    h *= f;
  }
  const short = Math.min(w, h);
  if (short < CONFIG.LENS_MIN_SHORT_SIDE) {
    const f = CONFIG.LENS_MIN_SHORT_SIDE / short;
    w *= f;
    h *= f;
  }
  if (Math.max(w, h) > maxSide) {
    const f = maxSide / Math.max(w, h);
    w *= f;
    h *= f;
  }
  const ew = Math.max(2, 2 * Math.round(w / 2));
  const eh = Math.max(2, 2 * Math.round(h / 2));
  return { w: ew, h: eh, pxScale: ew / Math.max(1, cssW) };
}

/**
 * Horizontal video texture coordinate for output coordinate `u`. The selfie mirror flips it (the GLSL `cam()` and the
 * mask lookup in lens.ts use the same rule, so the mask always lines up with the picture).
 */
export function videoSampleU(u: number, mirror: boolean): number {
  return mirror ? 1 - u : u;
}

/**
 * GLSL twin of videoSampleU. Both lens passes include this one function for the camera lookup and the mask lookup, so
 * the mask can never be sampled with a different rule than the picture.
 */
export const GLSL_VIDEO_U = `float videoU(float x, float mirror) { return mirror > 0.5 ? 1.0 - x : x; }`;

/** Horizontal coordinate of the background image. It is never flipped, so painted scenery and any text on it read correctly. */
export function backgroundSampleU(u: number): number {
  return u;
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

/**
 * Face regions for the shader: eye right, eye left, mouth, face oval. Each is a rotated ellipse in canvas pixels,
 * 8 floats per region: cx, cy, cos, sin, rx, ry, 0, 0 (two vec4 in GLSL). Built by lens/face-regions.ts.
 */
export const REGION_EYE_R = 0;
export const REGION_EYE_L = 1;
export const REGION_MOUTH = 2;
export const REGION_FACE = 3;
/** Clean look only: brow right, brow left, outer lips. */
export const REGION_BROW_R = 4;
export const REGION_BROW_L = 5;
export const REGION_LIPS = 6;
export const REGION_COUNT = 7;
export const REGION_STRIDE = 8;
export const REGION_FLOATS = REGION_STRIDE * REGION_COUNT;

/** Normalised radius of the point (px, py) in region `region` (1 on the ellipse edge). Mirrors regionRadius in GLSL. */
export function regionRadius(regions: ArrayLike<number>, region: number, px: number, py: number): number {
  const o = region * REGION_STRIDE;
  const dx = px - regions[o];
  const dy = py - regions[o + 1];
  const u = dx * regions[o + 2] + dy * regions[o + 3];
  const v = -dx * regions[o + 3] + dy * regions[o + 2];
  return Math.hypot(u / Math.max(regions[o + 4], 1e-4), v / Math.max(regions[o + 5], 1e-4));
}

/** 1 inside the ellipse, 0 outside, with a soft edge of `feather` (fraction of the radius) around the edge. */
export function regionWeight(regions: ArrayLike<number>, region: number, px: number, py: number, feather: number): number {
  return 1 - smoothstep(1 - feather, 1 + feather, regionRadius(regions, region, px, py));
}

/** 0..1: how much the real camera pixel must be kept (inside either eye or the mouth). No ink, no cel, no smoothing. */
export function preserveWeight(regions: ArrayLike<number>, px: number, py: number, feather: number = CONFIG.LENS_PRESERVE_FEATHER): number {
  return Math.max(
    regionWeight(regions, REGION_EYE_R, px, py, feather),
    regionWeight(regions, REGION_EYE_L, px, py, feather),
    regionWeight(regions, REGION_MOUTH, px, py, feather),
  );
}

/** Cel strength multiplier of the face oval: `LENS_FACE_SMOOTH` inside the face, 1 outside. */
export function faceSmoothScale(regions: ArrayLike<number>, px: number, py: number): number {
  const inside = regionWeight(regions, REGION_FACE, px, py, CONFIG.LENS_FACE_FEATHER);
  return 1 + (CONFIG.LENS_FACE_SMOOTH - 1) * inside;
}

/** Final smoothing scale at a pixel: 0 on eyes and mouth, `faceSmoothScale` elsewhere. Mirrors the shader's cel mix. */
export function smoothingScale(regions: ArrayLike<number>, px: number, py: number): number {
  return (1 - preserveWeight(regions, px, py)) * faceSmoothScale(regions, px, py);
}

/**
 * Clean look: how much a pixel is smoothed, 0..1. The face oval weight minus the eyes, brows and lips (which stay
 * sharp), times `CONFIG.CLEAN_SKIN_SMOOTH`. 0 outside the face. Mirrors cleanSmooth in the shader.
 */
export function skinSmoothWeight(regions: ArrayLike<number>, px: number, py: number): number {
  const f = CONFIG.CLEAN_PRESERVE_FEATHER;
  const inside = regionWeight(regions, REGION_FACE, px, py, CONFIG.LENS_FACE_FEATHER);
  const keep = Math.max(
    regionWeight(regions, REGION_EYE_R, px, py, f),
    regionWeight(regions, REGION_EYE_L, px, py, f),
    regionWeight(regions, REGION_BROW_R, px, py, f),
    regionWeight(regions, REGION_BROW_L, px, py, f),
    regionWeight(regions, REGION_LIPS, px, py, f),
    regionWeight(regions, REGION_MOUTH, px, py, f),
  );
  return inside * (1 - keep) * CONFIG.CLEAN_SKIN_SMOOTH;
}

/** Clean look vignette multiplier (1 = untouched) at `d` (0 centre, 1 corner) for strength `v`. Mirrors the shader. */
export function cleanVignette(d: number, v: number = CONFIG.CLEAN_VIGNETTE): number {
  return 1 - v * smoothstep(CONFIG.CLEAN_VIGNETTE_START, CONFIG.CLEAN_VIGNETTE_END, d);
}

/** Clean look bloom: mean over the ring taps of how far each luma is above the threshold, times the strength. */
export function bloomAmount(tapLumas: ArrayLike<number>, threshold: number = CONFIG.CLEAN_BLOOM_THRESHOLD, strength: number = CONFIG.CLEAN_BLOOM): number {
  if (tapLumas.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < tapLumas.length; i++) sum += Math.max(0, tapLumas[i] - threshold) / (1 - threshold);
  return (sum / tapLumas.length) * strength;
}

/** The bilateral base pass is needed unless the Clean look has no face: Clean reads the base only inside the face oval. */
export function needsBasePass(clean: boolean, hasFace: boolean): boolean {
  return !clean || hasFace;
}
