import { CONFIG } from '../config';
import { faceRegions } from '../lens/face-regions';
import { landmarksToClip, meshUvs, paintTriangles, FACE_VERTEX_COUNT } from '../lens/face-mesh';
import type { Landmark } from '../tracking/types';
import { LutFader } from '../lens/color-lut';
import { GLSL_VIDEO_U, coverUv, defaultLensParams, featherHalfWidth, inkWidthCanvasPx, maskHalf, needsBasePass, passSize, REGION_FLOATS, wobbleFrame, wobbleSeed, type LensParams } from './lens-math';

/**
 * Which layer `render` draws.
 * - `composite`: person doodle over the haunted background.
 * - `background`: the haunted background only (opaque).
 * - `person`: the doodled person only, with the feathered mask as alpha (transparent elsewhere).
 */
export type LensLayer = 'composite' | 'background' | 'person';

/*
 * Layering for accessories (FEAT-004). A costume piece cannot be drawn "between" things after the shader has
 * flattened them, and the doodle pass must not shade the accessories. So the lens renders separate layers
 * into one WebGL canvas and the caller composites them on a 2D output canvas:
 *
 *   lens.prepare(video)                       // runs the heavy doodle passes once per camera frame
 *   lens.render('background'); ctx.drawImage(lens.canvas, ...)
 *   lens.render('person');     ctx.drawImage(lens.canvas, ...)
 *   ... the vampire collar goes over the person, then the person is redrawn through the face oval clip ...
 *   ... everything else on top: fangs, hood, hair clips ...
 *
 * `render` is cheap (one full screen pass over cached textures). The WebGL drawing buffer is not preserved,
 * so `drawImage(lens.canvas)` must run in the same task as the `render` call that fills it. Accessories are
 * flat art that already looks like the doodle, so they are never run through the shader.
 */

const VERT = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5; // GL convention: v = 0 at the bottom. Image uploads are flipped to match.
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

/** GLSL float literal of a number. */
function glf(n: number): string {
  return Number.isInteger(n) ? n.toFixed(1) : String(n);
}

const C = CONFIG;
const INK_RGB = `vec3(${C.LENS_INK_COLOR.map(glf).join(', ')})`;

// Pass 1: mirrored camera frame -> small edge preserving bilateral (centre + 8 taps, range weight on luma).
// It removes sensor noise and keeps edges, so the cel bands and the ink stay clean in bad light.
export const BASE_FRAG = `#version 300 es
precision highp float;
uniform sampler2D u_video;
uniform vec2 u_texel; // 1 / pass size
uniform float u_radius; // tap spacing in texels (smoothRadius)
uniform float u_mirror; // 1 = selfie mirror (front camera), 0 = as the camera sees it
in vec2 v_uv;
out vec4 o;

// Mirrors videoSampleU(u, mirror) in lens-math.ts. The background image is never flipped (backgroundSampleU).
${GLSL_VIDEO_U}
vec3 cam(vec2 uv) { return texture(u_video, vec2(videoU(uv.x, u_mirror), uv.y)).rgb; }

void main() {
  vec3 c = cam(v_uv);
  float lc = dot(c, vec3(0.299, 0.587, 0.114));
  vec3 sum = c;
  float wsum = 1.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      if (i == 0 && j == 0) continue;
      vec3 s = cam(v_uv + vec2(float(i), float(j)) * u_texel * u_radius);
      float d = dot(s, vec3(0.299, 0.587, 0.114)) - lc;
      float w = exp(-d * d * 60.0);
      sum += s * w;
      wsum += w;
    }
  }
  o = vec4(sum / wsum, 1.0);
}`;

// Pass 2 (full output size): cel bands, warm skin, thick wobbling ink, then composite with the background by layer.
// Paper grain and vignette are NOT here: they are the cached paper overlay (PAPER_FRAG).
export const COMPOSE_FRAG = `#version 300 es
precision highp float;
uniform sampler2D u_base;
uniform sampler2D u_mask;
uniform sampler2D u_bg;
uniform sampler2D u_video; // raw camera frame, kept untouched inside the eyes and mouth
uniform vec4 u_reg[14]; // face regions: eye R, eye L, mouth, face oval, brow R, brow L, outer lips (see REGION_* in lens-math.ts)
uniform float u_bloom; // 0 skips the bloom taps (low power)
uniform float u_clean; // 1 = Clean look: real camera pixels, no bands, no ink
uniform vec3 u_lutLift;
uniform vec3 u_lutGamma;
uniform vec3 u_lutGain;
uniform int u_hasFace;
uniform vec4 u_bgFit; // scale xy, offset zw
uniform vec2 u_size;  // output size in pixels
uniform float u_bands; // 3 or 4
uniform vec4 u_tones; // flat tone per band, dark to light (unused entries repeat the last)
uniform float u_saturation;
uniform float u_inkStrength;
uniform float u_inkRadius; // half the ink width, in output pixels
uniform float u_wobbleAmp; // output pixels
uniform float u_wobbleSeed; // boil pattern, changes a few times a second
uniform float u_skinWarm;
uniform float u_feather; // half width of the mask smoothstep
uniform int u_hasMask;
uniform int u_hasBg;
uniform int u_layer; // 0 composite, 1 background, 2 person
uniform float u_mirror; // same as the base pass: the mask comes from the unmirrored frame
uniform float u_pxScale; // backing pixels per css pixel
in vec2 v_uv;
out vec4 o;

const vec3 INK = ${INK_RGB};
const vec3 LUMA_W = vec3(0.299, 0.587, 0.114);

float hash21(vec2 p) { return fract(sin(p.x * 12.9898 + p.y * 78.233) * 43758.5453); }

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y;
}

// Mirrors wobbleOffset in lens-math.ts. Result in output pixels.
vec2 wobble(vec2 uv) {
  float aspect = u_size.x / u_size.y;
  vec2 p = vec2(uv.x * aspect * ${glf(C.LENS_WOBBLE_FREQ)} + u_wobbleSeed * 37.7, uv.y * ${glf(C.LENS_WOBBLE_FREQ)} + u_wobbleSeed * 19.3);
  return vec2(vnoise(p) - 0.5, vnoise(p + vec2(5.2, 1.3)) - 0.5) * 2.0 * u_wobbleAmp;
}

// The mask comes from the unmirrored frame: same videoU rule as cam() in the base pass.
${GLSL_VIDEO_U}
float maskAt(vec2 uv) {
  float m = texture(u_mask, vec2(videoU(uv.x, u_mirror), uv.y)).r;
  return smoothstep(${glf(0.5 + C.LENS_MASK_ERODE)} - u_feather, ${glf(0.5 + C.LENS_MASK_ERODE)} + u_feather, m);
}

// Mirrors regionWeight in lens-math.ts. px is the position in canvas pixels, y down.
float regionWeight(int k, vec2 px, float feather) {
  vec4 a = u_reg[2 * k];
  vec4 b = u_reg[2 * k + 1];
  vec2 d = px - a.xy;
  float u = d.x * a.z + d.y * a.w;
  float v = -d.x * a.w + d.y * a.z;
  float rad = length(vec2(u / max(b.x, 0.0001), v / max(b.y, 0.0001)));
  return 1.0 - smoothstep(1.0 - feather, 1.0 + feather, rad);
}

float lumaAt(vec2 uv) { return dot(texture(u_base, uv).rgb, LUMA_W); }

// Mirrors skinAmount in lens-math.ts.
float skinAmount(vec3 c) {
  if (!(c.r >= c.g && c.r >= c.b)) return 0.0;
  float d = c.r - min(c.g, c.b);
  if (d < 0.0001 || c.r < 0.0001) return 0.0;
  float sat = d / c.r;
  float hue = 60.0 * max(0.0, c.g - c.b) / d;
  float hueW = 1.0 - smoothstep(35.0, 55.0, hue);
  float satW = smoothstep(0.1, 0.2, sat) * (1.0 - smoothstep(0.55, 0.75, sat));
  float valW = smoothstep(0.25, 0.4, c.r);
  return hueW * satW * valW;
}

// Mirrors toneBand in lens-math.ts: flat bands with crisp edges (about ${glf(C.LENS_BAND_EDGE_PX)} output px wide).
float toneBand(float l, float soft) {
  int n = u_bands > 3.5 ? 4 : 3;
  float tone = u_tones.x;
  for (int k = 1; k < 4; k++) {
    if (k >= n) break;
    float e = float(k) / float(n);
    tone += smoothstep(e - soft, e + soft, l) * (u_tones[k] - u_tones[k - 1]);
  }
  return tone;
}

// Mirrors celColour in lens-math.ts.
vec3 celColour(vec3 base) {
  float skin = skinAmount(base);
  float sat = mix(u_saturation, min(u_saturation, ${glf(C.LENS_SKIN_MAX_SAT)}), skin);
  float l0 = dot(base, LUMA_W);
  vec3 c = max(vec3(l0) + (base - vec3(l0)) * sat, vec3(0.0));
  float l = dot(c, LUMA_W);
  float li = clamp((l - ${glf(C.LENS_LUMA_LO)}) / ${glf(C.LENS_LUMA_HI - C.LENS_LUMA_LO)}, 0.0, 1.0);
  float soft = max(fwidth(li) * ${glf(C.LENS_BAND_EDGE_PX * 0.5)}, ${glf(C.LENS_BAND_MIN_SOFT)});
  float tone = toneBand(li, soft);
  tone += (max(tone, ${glf(C.LENS_SKIN_MIN_TONE)}) - tone) * skin;
  float dark = 1.0 - smoothstep(${glf(C.LENS_DARK_LUMA - 0.02)}, ${glf(C.LENS_DARK_LUMA + 0.02)}, l);
  tone *= 1.0 - dark * ${glf(1 - C.LENS_DARK_MUL)} * (1.0 - skin); // toeGain
  float mx = max(max(c.r, max(c.g, c.b)), 0.001);
  float w = u_skinWarm * skin;
  return clamp((c / mx) * tone * vec3(1.0 + w, 1.0, 1.0 - w), 0.0, 1.0);
}

// Mirrors skinSmoothWeight in lens-math.ts: face oval minus eyes, brows and lips.
float cleanSmooth(vec2 px) {
  float f = ${glf(C.CLEAN_PRESERVE_FEATHER)};
  float keep = max(max(regionWeight(0, px, f), regionWeight(1, px, f)), max(max(regionWeight(4, px, f), regionWeight(5, px, f)), max(regionWeight(6, px, f), regionWeight(2, px, f))));
  return regionWeight(3, px, ${glf(C.LENS_FACE_FEATHER)}) * (1.0 - keep) * ${glf(C.CLEAN_SKIN_SMOOTH)};
}

// Mirrors applyLut in color-lut.ts.
vec3 grade(vec3 c) {
  vec3 g = pow(clamp(c * u_lutGain + u_lutLift, 0.0, 1.0), 1.0 / u_lutGamma);
  return mix(c, g, ${glf(C.CLEAN_LUT_STRENGTH)});
}

vec3 camAt(vec2 uv) { return texture(u_video, vec2(videoU(uv.x, u_mirror), uv.y)).rgb; }

// Clean look: raw camera pixels, light skin smoothing on the face, costume grade, bloom (8 taps, mirrors bloomAmount) and vignette (mirrors cleanVignette).
vec3 cleanColour(vec2 uv) {
  vec3 col = camAt(uv);
  if (u_hasFace == 1) {
    vec2 px = vec2(uv.x * u_size.x, (1.0 - uv.y) * u_size.y);
    col = mix(col, texture(u_base, uv).rgb, cleanSmooth(px));
  }
  col = grade(col);
  vec2 r = vec2(${glf(C.CLEAN_BLOOM_RADIUS_PX)}) * u_pxScale / u_size;
  float b = 0.0;
  for (int i = 0; i < 8; i++) {
    if (u_bloom < 0.5) break;
    float ang = float(i) * 0.7853982;
    b += max(0.0, dot(camAt(uv + vec2(cos(ang), sin(ang)) * r), LUMA_W) - ${glf(C.CLEAN_BLOOM_THRESHOLD)}) / ${glf(1 - C.CLEAN_BLOOM_THRESHOLD)};
  }
  col += (vec3(1.0) - col) * (b / 8.0) * ${glf(C.CLEAN_BLOOM)};
  float d = length((uv - 0.5) * 2.0) * 0.70710678;
  col *= 1.0 - ${glf(C.CLEAN_VIGNETTE)} * smoothstep(${glf(C.CLEAN_VIGNETTE_START)}, ${glf(C.CLEAN_VIGNETTE_END)}, d);
  return clamp(col, 0.0, 1.0);
}

void main() {
  vec3 bg = u_hasBg == 1 ? texture(u_bg, v_uv * u_bgFit.xy + u_bgFit.zw).rgb : vec3(0.1, 0.07, 0.15);
  if (u_layer == 1) { o = vec4(bg, 1.0); return; }

  float a = 1.0;
  if (u_hasMask == 1) a = maskAt(v_uv);

  if (u_clean > 0.5) {
    vec3 cc = cleanColour(v_uv);
    if (u_layer == 2) { o = vec4(cc * a, a); return; } // premultiplied
    // Layer 0 is always the real room in Clean. The mask only clips body items (layer 2), so the picture does not
    // change with whether the costume happens to need the segmenter.
    o = vec4(cc, 1.0);
    return;
  }

  // Ink: luma edges of the smoothed frame and the person silhouette, sampled on a ring of radius u_inkRadius
  // around a wobbled position. The line is about 2 * u_inkRadius = the ink width wide.
  vec2 uvw = v_uv + wobble(v_uv) / u_size;
  vec2 r = vec2(u_inkRadius) / u_size;
  float l00 = lumaAt(uvw + vec2(-r.x, -r.y));
  float l10 = lumaAt(uvw + vec2(0.0, -r.y));
  float l20 = lumaAt(uvw + vec2(r.x, -r.y));
  float l01 = lumaAt(uvw + vec2(-r.x, 0.0));
  float l21 = lumaAt(uvw + vec2(r.x, 0.0));
  float l02 = lumaAt(uvw + vec2(-r.x, r.y));
  float l12 = lumaAt(uvw + vec2(0.0, r.y));
  float l22 = lumaAt(uvw + vec2(r.x, r.y));
  float gx = (l20 + 2.0 * l21 + l22) - (l00 + 2.0 * l01 + l02);
  float gy = (l02 + 2.0 * l12 + l22) - (l00 + 2.0 * l10 + l20);
  float inkL = smoothstep(${glf(C.LENS_INK_EDGE_LO)}, ${glf(C.LENS_INK_EDGE_HI)}, length(vec2(gx, gy)) * 0.25) * u_inkStrength;
  float inkS = 0.0;
  if (u_hasMask == 1) {
    float m0 = maskAt(uvw);
    float s = 0.0;
    s = max(s, abs(maskAt(uvw + vec2(-r.x, -r.y)) - m0));
    s = max(s, abs(maskAt(uvw + vec2(0.0, -r.y)) - m0));
    s = max(s, abs(maskAt(uvw + vec2(r.x, -r.y)) - m0));
    s = max(s, abs(maskAt(uvw + vec2(-r.x, 0.0)) - m0));
    s = max(s, abs(maskAt(uvw + vec2(r.x, 0.0)) - m0));
    s = max(s, abs(maskAt(uvw + vec2(-r.x, r.y)) - m0));
    s = max(s, abs(maskAt(uvw + vec2(0.0, r.y)) - m0));
    s = max(s, abs(maskAt(uvw + vec2(r.x, r.y)) - m0));
    inkS = smoothstep(0.15, 0.5, s) * u_inkStrength;
  }

  vec3 cel = celColour(texture(u_base, v_uv).rgb);
  // Face: the cel look is weaker inside the face oval (skin keeps texture) and absent inside the eyes and mouth, which
  // show the raw camera pixels: no bands, no smoothing, no ink. Mirrors smoothingScale in lens-math.ts.
  float keep = 0.0;
  if (u_hasFace == 1) {
    vec2 px = vec2(v_uv.x * u_size.x, (1.0 - v_uv.y) * u_size.y);
    keep = max(regionWeight(0, px, ${glf(C.LENS_PRESERVE_FEATHER)}), max(regionWeight(1, px, ${glf(C.LENS_PRESERVE_FEATHER)}), regionWeight(2, px, ${glf(C.LENS_PRESERVE_FEATHER)})));
    float inFace = regionWeight(3, px, ${glf(C.LENS_FACE_FEATHER)});
    vec3 rawCam = texture(u_video, vec2(videoU(v_uv.x, u_mirror), v_uv.y)).rgb;
    float scale = (1.0 - keep) * (1.0 + (${glf(C.LENS_FACE_SMOOTH)} - 1.0) * inFace);
    cel = mix(rawCam, cel, scale);
  }
  // Outside the cut-out the person colour is ink, so the outline never shows the real room behind it.
  cel = mix(INK, cel, max(a, keep)); // eyes and mouth never turn to ink when the mask misses them
  float inkMul = 1.0 - keep;
  vec3 col = mix(cel, INK, max(inkL, inkS) * inkMul);
  float a2 = max(a, inkS);
  if (u_layer == 2) { o = vec4(col * a2, a2); return; } // premultiplied
  o = vec4(mix(bg, col, a2), 1.0);
}`;

// Paper overlay, drawn once per size and look into a cached canvas: static grain (pixel noise plus soft fibres) and a
// soft warm vignette, premultiplied. The 2D canvas then draws it over every frame with one drawImage.
const PAPER_FRAG = `#version 300 es
precision highp float;
uniform vec2 u_size;
uniform float u_grain;
uniform float u_vignette;
uniform float u_cell; // grain cell in output pixels
uniform float u_fibre; // fibre noise size in output pixels
in vec2 v_uv;
out vec4 o;

float hash21(vec2 p) { return fract(sin(p.x * 12.9898 + p.y * 78.233) * 43758.5453); }

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y;
}

void main() {
  vec2 px = floor(v_uv * u_size);
  // Mirrors grainValue in lens-math.ts.
  float fine = hash21(floor(px / u_cell)) * 2.0 - 1.0;
  float fibre = vnoise(vec2(px.x / u_fibre, px.y / (u_fibre * 3.0))) * 2.0 - 1.0;
  float g = clamp(fine * 0.7 + fibre * 0.5, -1.0, 1.0);
  float dist = length((v_uv - 0.5) * 2.0) / 1.41421356;
  float av = u_vignette * smoothstep(${glf(C.LENS_VIGNETTE_START)}, ${glf(C.LENS_VIGNETTE_END)}, dist);
  vec4 vig = vec4(vec3(${C.LENS_VIGNETTE_COLOR.map(glf).join(', ')}) * av, av);
  float ga = abs(g) * u_grain * (g > 0.0 ? ${glf(C.LENS_GRAIN_LIGHT_SCALE)} : 1.0); // grainAlpha
  vec3 gc = g > 0.0 ? vec3(${C.LENS_GRAIN_LIGHT.map(glf).join(', ')}) : vec3(${C.LENS_GRAIN_DARK.map(glf).join(', ')});
  o = vec4(gc * ga, ga) + vig * (1.0 - ga);
}`;

// Face paint: the canonical-UV face mesh textured with the paint PNG. The texture is premultiplied on upload.
const PAINT_VERT = `#version 300 es
in vec2 a_pos;
in vec2 a_uv;
out vec2 v_uv;
void main() {
  v_uv = a_uv;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const PAINT_FRAG = `#version 300 es
precision mediump float;
uniform sampler2D u_paint;
uniform float u_opacity;
in vec2 v_uv;
out vec4 o;
void main() {
  o = texture(u_paint, v_uv) * u_opacity;
}`;

/** GL objects for face paint. Created on first use so the lens costs nothing while the feature is off. */
interface PaintGl {
  prog: Program;
  vao: WebGLVertexArrayObject;
  pos: WebGLBuffer;
  uv: WebGLBuffer;
  idx: WebGLBuffer;
  tex: WebGLTexture;
  count: number;
}

interface Target {
  tex: WebGLTexture;
  fbo: WebGLFramebuffer;
  w: number;
  h: number;
}

type Uniforms = Record<string, WebGLUniformLocation | null>;
interface Program {
  prog: WebGLProgram;
  u: Uniforms;
}

/**
 * Doodle Lens renderer (WebGL2). Camera frame -> small bilateral at `passScale` -> cel bands, warm skin and wobbling
 * ink at full lens size, composited over haunted.png through the segmentation mask. The paper grain and vignette
 * overlay is drawn once into a cached canvas (`renderPaper`).
 * The canvas size is set by `setOutputSize` (the caller uses `outputSize`). Throws if WebGL2 is missing.
 */
export class LensRenderer {
  readonly canvas: HTMLCanvasElement;
  /** Strength sliders, edited live by the debug panel. */
  readonly params: LensParams = defaultLensParams();
  /** Fraction of the lens size used by the smoothing and ink passes. The frame governor lowers it on slow devices. */
  passScale: number = CONFIG.LENS_SCALE;
  /** Selfie mirror: true for the front camera and video files, false for the back camera. Also flips the paint UVs. */
  mirror = true;
  /** Called when the GL context is lost or restored. */
  onContextChange: (() => void) | null = null;

  private readonly gl: WebGL2RenderingContext;
  private baseP: Program | null = null;
  private paperP: Program | null = null;
  private composeP: Program | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private quad: WebGLBuffer | null = null;
  private videoTex: WebGLTexture | null = null;
  private maskTex: WebGLTexture | null = null;
  private bgTex: WebGLTexture | null = null;
  private base: Target | null = null;
  private paperCanvas: HTMLCanvasElement | null = null;
  private paperKey = '';
  private readonly tones = new Float32Array(4);
  private readonly regions = new Float32Array(REGION_FLOATS);
  private readonly lut = new LutFader();
  private readonly lutNow = { lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1] };
  private hasFace = false;
  private hasMask = false;
  private maskH = 256;
  private bgImage: HTMLImageElement | null = null;
  private bgW = 1;
  private bgH = 1;
  private contextLost = false;
  private restoreFailed = false;
  private disposed = false;
  private prepared = false;
  /** Backing pixels per css pixel of the canvas, set by the caller with setOutputSize (ink widths scale with it). */
  pxScale = 1;
  /** Clean look bloom taps. Off in low power mode. */
  bloom = true;
  /** True once setOutputSize ran. */
  private sizeSet = false;
  private paintGl: PaintGl | null = null;
  /** The `mirror` value the paint UV buffer was built for. */
  private paintUvMirror = true;
  private paintImage: HTMLImageElement | HTMLCanvasElement | null = null;
  private readonly paintPos = new Float32Array(FACE_VERTEX_COUNT * 2);

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 2;
    this.canvas.height = 2;
    const gl = this.canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!gl) throw new Error('WebGL2 is not available in this browser');
    this.gl = gl;
    try {
      this.initGl();
    } catch (err) {
      this.dispose();
      throw err;
    }
    this.canvas.addEventListener('webglcontextlost', this.handleLost);
    this.canvas.addEventListener('webglcontextrestored', this.handleRestored);
  }

  get lost(): boolean {
    return this.contextLost;
  }

  /** True when a context restore was attempted and the rebuild threw. The lens will not come back. */
  get failed(): boolean {
    return this.restoreFailed;
  }

  /** Loads assets/bg/haunted.png (BASE_URL aware). Until it resolves a dark purple fill is used. */
  async loadBackground(): Promise<void> {
    const img = new Image();
    img.src = `${import.meta.env.BASE_URL}assets/bg/haunted.png`;
    await img.decode();
    if (this.disposed) return;
    this.bgImage = img;
    if (!this.contextLost) this.uploadBackground();
  }

  /**
   * Sets the face regions (eyes, mouth, face oval) that keep real camera pixels and reduce smoothing. Pass null when there
   * is no face. `landmarks` are the normalised, mirrored face landmarks. Allocation free.
   */
  setFace(landmarks: readonly Landmark[] | null): void {
    this.hasFace = landmarks !== null && faceRegions(landmarks, this.canvas.width, this.canvas.height, this.regions);
  }

  /** Sets the costume whose colour grade the Clean look uses. The grade cross fades over the costume switch time. */
  setCostume(costumeId: string, nowMs: number): void {
    this.lut.set(costumeId, nowMs);
  }

  /** Uploads a new person mask (R8, row 0 = top, unmirrored camera frame). Pass null to show the whole frame. */
  setMask(mask: Uint8Array | null, width: number, height: number): void {
    if (!mask || width < 1 || height < 1 || this.contextLost) {
      this.hasMask = false;
      return;
    }
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.maskTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, width, height, 0, gl.RED, gl.UNSIGNED_BYTE, mask);
    this.maskH = height;
    this.hasMask = true;
  }

  /**
   * Sets the canvas backing size (see outputSize in lens-math.ts). `prepare` never resizes the canvas itself. Until this is
   * called, `prepare` uses the video size.
   */
  setOutputSize(w: number, h: number): void {
    const cw = Math.max(2, Math.round(w));
    const ch = Math.max(2, Math.round(h));
    this.sizeSet = true;
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
    }
  }

  /** Runs the bilateral base pass for the current camera frame. Call once per frame before `render`. */
  prepare(video: HTMLVideoElement): void {
    if (this.contextLost || this.disposed) return;
    if (video.readyState < 2 || video.videoWidth === 0) return;
    const gl = this.gl;
    if (!this.sizeSet) this.setOutputSize(video.videoWidth - (video.videoWidth % 2), video.videoHeight - (video.videoHeight % 2));
    const size = { w: this.canvas.width, h: this.canvas.height };
    const ps = passSize(size.w, size.h, this.passScale);
    if (!this.base || this.base.w !== ps.w || this.base.h !== ps.h) {
      this.freeTargets();
      this.base = this.makeTarget(ps.w, ps.h);
    }
    const base = this.base;
    const baseP = this.baseP;
    if (!baseP) return;

    gl.bindTexture(gl.TEXTURE_2D, this.videoTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
    // Clean reads the bilateral base only inside the face oval, so with no face the pass is skipped.
    if (!needsBasePass(this.params.clean > 0.5, this.hasFace)) {
      this.prepared = true;
      return;
    }

    gl.bindVertexArray(this.vao);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, base.fbo);
    gl.viewport(0, 0, base.w, base.h);
    gl.useProgram(baseP.prog);
    this.bind(0, this.videoTex);
    gl.uniform1i(baseP.u.u_video, 0);
    gl.uniform2f(baseP.u.u_texel, 1 / base.w, 1 / base.h);
    gl.uniform1f(baseP.u.u_radius, this.params.smoothRadius);
    gl.uniform1f(baseP.u.u_mirror, this.mirror ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.prepared = true;
  }

  /**
   * Draws one layer into `canvas`. See the layering note at the top of this file. `nowMs` drives the ink boil: the wobble
   * pattern changes `LENS_WOBBLE_HZ` times a second and is constant in between.
   */
  render(layer: LensLayer = 'composite', nowMs = 0): void {
    const c = this.composeP;
    if (this.contextLost || this.disposed || !this.prepared || !c || !this.base) return;
    const gl = this.gl;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const p = this.params;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    gl.useProgram(c.prog);
    gl.bindVertexArray(this.vao);
    this.bind(0, this.base.tex);
    this.bind(1, this.maskTex);
    this.bind(2, this.bgTex);
    this.bind(3, this.videoTex);
    gl.uniform1i(c.u.u_video, 3);
    gl.uniform1i(c.u.u_base, 0);
    gl.uniform1i(c.u.u_mask, 1);
    gl.uniform1i(c.u.u_bg, 2);
    const fit = coverUv(this.bgW, this.bgH, w, h);
    gl.uniform4f(c.u.u_bgFit, fit.sx, fit.sy, fit.ox, fit.oy);
    gl.uniform2f(c.u.u_size, w, h);
    const bands = p.bands >= 3.5 ? 4 : 3;
    const tones = CONFIG.LENS_BAND_TONES[bands];
    for (let i = 0; i < 4; i++) this.tones[i] = tones[Math.min(i, tones.length - 1)];
    gl.uniform1f(c.u.u_bands, bands);
    gl.uniform4f(c.u.u_tones, this.tones[0], this.tones[1], this.tones[2], this.tones[3]);
    gl.uniform1f(c.u.u_saturation, p.saturation);
    gl.uniform1f(c.u.u_inkStrength, p.inkStrength);
    gl.uniform1f(c.u.u_inkRadius, inkWidthCanvasPx(p.inkPx, this.pxScale) * 0.5);
    gl.uniform1f(c.u.u_wobbleAmp, p.wobbleAmpPx * this.pxScale);
    gl.uniform1f(c.u.u_wobbleSeed, wobbleSeed(wobbleFrame(nowMs, CONFIG.LENS_WOBBLE_HZ)));
    gl.uniform1f(c.u.u_skinWarm, p.skinWarm);
    gl.uniform1f(c.u.u_feather, maskHalf(featherHalfWidth(p.featherPx, h, this.maskH)));
    gl.uniform4fv(c.u.u_reg, this.regions);
    gl.uniform1f(c.u.u_clean, p.clean > 0.5 ? 1 : 0);
    gl.uniform1f(c.u.u_bloom, this.bloom ? 1 : 0);
    gl.uniform1f(c.u.u_pxScale, this.pxScale);
    this.lut.update(nowMs, this.lutNow);
    gl.uniform3fv(c.u.u_lutLift, this.lutNow.lift);
    gl.uniform3fv(c.u.u_lutGamma, this.lutNow.gamma);
    gl.uniform3fv(c.u.u_lutGain, this.lutNow.gain);
    gl.uniform1i(c.u.u_hasFace, this.hasFace ? 1 : 0);
    gl.uniform1i(c.u.u_hasMask, this.hasMask ? 1 : 0);
    gl.uniform1i(c.u.u_hasBg, this.bgImage ? 1 : 0);
    gl.uniform1f(c.u.u_mirror, this.mirror ? 1 : 0);
    gl.uniform1i(c.u.u_layer, layer === 'background' ? 1 : layer === 'person' ? 2 : 0);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /**
   * The paper overlay (grain and vignette, premultiplied) at the current canvas size, in a cached 2D canvas. It is
   * redrawn only when the canvas size, grain, vignette or pixel scale change, or after a context restore. Returns null
   * until the lens can draw. This uses the WebGL canvas, so call it before `render` in a frame, never between a
   * `render` and its `drawImage`.
   */
  renderPaper(): HTMLCanvasElement | null {
    const pp = this.paperP;
    if (this.contextLost || this.disposed || !pp || this.params.clean > 0.5) return null; // Clean has no paper
    const w = this.canvas.width;
    const h = this.canvas.height;
    const p = this.params;
    const key = `${w}x${h}:${p.grain}:${p.vignette}:${this.pxScale}`;
    if (this.paperCanvas && this.paperKey === key) return this.paperCanvas;
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    gl.useProgram(pp.prog);
    gl.bindVertexArray(this.vao);
    gl.uniform2f(pp.u.u_size, w, h);
    gl.uniform1f(pp.u.u_grain, p.grain);
    gl.uniform1f(pp.u.u_vignette, p.vignette);
    gl.uniform1f(pp.u.u_cell, Math.max(1, Math.floor(this.pxScale)));
    gl.uniform1f(pp.u.u_fibre, CONFIG.LENS_GRAIN_FIBRE_PX * this.pxScale);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!this.paperCanvas) this.paperCanvas = document.createElement('canvas');
    const pc = this.paperCanvas;
    if (pc.width !== w || pc.height !== h) {
      pc.width = w;
      pc.height = h;
    }
    const ctx = pc.getContext('2d');
    if (!ctx) return null;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(this.canvas, 0, 0);
    this.paperKey = key;
    return pc;
  }

  /** Sets the face paint texture and builds the paint GL objects on first call. Safe to call again to swap paints. */
  setPaint(img: HTMLImageElement | HTMLCanvasElement): void {
    this.paintImage = img;
    if (this.contextLost || this.disposed) return;
    this.initPaint();
    this.uploadPaint();
  }

  /**
   * Draws the face paint alone into `canvas` (transparent elsewhere). `landmarks` are the normalised, mirrored
   * face landmarks. The caller composites it with `paintPasses` (multiply or soft light plus a weaker plain pass)
   * so the skin shows through. Returns false when nothing was drawn. Like `render`, `drawImage(canvas)` must follow in the same task.
   */
  renderPaint(landmarks: readonly Landmark[], opacity: number): boolean {
    const pg = this.paintGl;
    if (this.contextLost || this.disposed || !pg || !this.paintImage || opacity <= 0) return false;
    if (!landmarksToClip(landmarks, this.paintPos)) return false;
    const gl = this.gl;
    if (this.paintUvMirror !== this.mirror) {
      gl.bindBuffer(gl.ARRAY_BUFFER, pg.uv);
      gl.bufferData(gl.ARRAY_BUFFER, meshUvs(this.mirror), gl.STATIC_DRAW);
      this.paintUvMirror = this.mirror;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(pg.prog.prog);
    gl.bindVertexArray(pg.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, pg.pos);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.paintPos);
    this.bind(0, pg.tex);
    gl.uniform1i(pg.prog.u.u_paint, 0);
    gl.uniform1f(pg.prog.u.u_opacity, opacity);
    gl.drawElements(gl.TRIANGLES, pg.count, gl.UNSIGNED_SHORT, 0);
    return true;
  }

  /** Releases every GL object and the context itself. Safe to call more than once. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.canvas.removeEventListener('webglcontextlost', this.handleLost);
    this.canvas.removeEventListener('webglcontextrestored', this.handleRestored);
    if (!this.contextLost) this.freeGl();
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  private readonly handleLost = (e: Event): void => {
    e.preventDefault(); // required, otherwise the browser never fires `webglcontextrestored`
    this.contextLost = true;
    this.prepared = false;
    this.hasMask = false;
    // Every GL object died with the context. Drop the handles so nothing touches them (the images are kept to re-upload).
    this.base = null;
    this.paperKey = '';
    this.paintGl = null;
    this.onContextChange?.();
  };

  private readonly handleRestored = (): void => {
    try {
      // Rebuild everything: programs, buffers, textures, render targets (made on the next prepare) and the paint.
      this.base = null;
      this.paperKey = '';
      this.paintGl = null;
      this.hasMask = false;
      this.prepared = false;
      this.initGl();
      this.contextLost = false;
      if (this.bgImage) this.uploadBackground();
      if (this.paintImage) this.setPaint(this.paintImage);
    } catch (err) {
      this.restoreFailed = true;
      console.warn('Could not rebuild the lens after a WebGL context loss', err);
    }
    this.onContextChange?.();
  };

  private initGl(): void {
    const gl = this.gl;
    this.baseP = this.link(BASE_FRAG, ['u_video', 'u_texel', 'u_radius', 'u_mirror']);
    this.composeP = this.link(COMPOSE_FRAG, [
      'u_base', 'u_mask', 'u_bg', 'u_bgFit', 'u_size', 'u_bands', 'u_tones', 'u_saturation', 'u_inkStrength',
      'u_inkRadius', 'u_wobbleAmp', 'u_wobbleSeed', 'u_skinWarm', 'u_feather', 'u_hasMask', 'u_hasBg', 'u_layer', 'u_mirror',
      'u_video', 'u_reg', 'u_hasFace', 'u_clean', 'u_bloom', 'u_pxScale', 'u_lutLift', 'u_lutGamma', 'u_lutGain',
    ]);
    this.paperP = this.link(PAPER_FRAG, ['u_size', 'u_grain', 'u_vignette', 'u_cell', 'u_fibre']);
    // One oversized triangle covers the screen.
    this.vao = gl.createVertexArray();
    this.quad = gl.createBuffer();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    for (const p of [this.baseP, this.composeP, this.paperP]) {
      const loc = gl.getAttribLocation(p.prog, 'a_pos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    }
    this.videoTex = this.makeTexture();
    this.maskTex = this.makeTexture();
    this.bgTex = this.makeTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.bgTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([26, 18, 38, 255]));
  }

  private initPaint(): void {
    if (this.paintGl) return;
    const gl = this.gl;
    const prog = this.linkWith(PAINT_VERT, PAINT_FRAG, ['u_paint', 'u_opacity']);
    const vao = gl.createVertexArray();
    const pos = gl.createBuffer();
    const uv = gl.createBuffer();
    const idx = gl.createBuffer();
    if (!vao || !pos || !uv || !idx) throw new Error('Could not create the face paint buffers');
    const tris = paintTriangles();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, pos);
    gl.bufferData(gl.ARRAY_BUFFER, this.paintPos.byteLength, gl.DYNAMIC_DRAW);
    const aPos = gl.getAttribLocation(prog.prog, 'a_pos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, uv);
    gl.bufferData(gl.ARRAY_BUFFER, meshUvs(this.mirror), gl.STATIC_DRAW); // flipped when the lens shows a mirrored image
    this.paintUvMirror = this.mirror;
    const aUv = gl.getAttribLocation(prog.prog, 'a_uv');
    gl.enableVertexAttribArray(aUv);
    gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, tris, gl.STATIC_DRAW);
    const tex = this.makeTexture();
    this.paintGl = { prog, vao, pos, uv, idx, tex, count: tris.length };
  }

  private uploadPaint(): void {
    const img = this.paintImage;
    const pg = this.paintGl;
    if (!img || !pg) return;
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, pg.tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); // v runs top to bottom in the UV data
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  }

  private freePaint(): void {
    const pg = this.paintGl;
    if (!pg) return;
    const gl = this.gl;
    gl.deleteProgram(pg.prog.prog);
    gl.deleteBuffer(pg.pos);
    gl.deleteBuffer(pg.uv);
    gl.deleteBuffer(pg.idx);
    gl.deleteVertexArray(pg.vao);
    gl.deleteTexture(pg.tex);
    this.paintGl = null;
  }

  private uploadBackground(): void {
    const img = this.bgImage;
    if (!img) return;
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.bgTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    this.bgW = img.naturalWidth;
    this.bgH = img.naturalHeight;
  }

  private link(fragSrc: string, uniforms: string[]): Program {
    return this.linkWith(VERT, fragSrc, uniforms);
  }

  private linkWith(vertSrc: string, fragSrc: string, uniforms: string[]): Program {
    const gl = this.gl;
    const prog = gl.createProgram();
    if (!prog) throw new Error('Could not create a WebGL program');
    const vs = compile(gl, gl.VERTEX_SHADER, vertSrc);
    const fs = compile(gl, gl.FRAGMENT_SHADER, fragSrc);
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(prog) ?? '';
      gl.deleteProgram(prog);
      throw new Error(`Could not link the lens shader: ${log}`);
    }
    const u: Uniforms = {};
    for (const name of uniforms) u[name] = gl.getUniformLocation(prog, name);
    return { prog, u };
  }

  private makeTexture(): WebGLTexture {
    const gl = this.gl;
    const tex = gl.createTexture();
    if (!tex) throw new Error('Could not create a texture');
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  private makeTarget(w: number, h: number): Target {
    const gl = this.gl;
    const tex = this.makeTexture();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fbo = gl.createFramebuffer();
    if (!fbo) throw new Error('Could not create a framebuffer');
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { tex, fbo, w, h };
  }

  private bind(unit: number, tex: WebGLTexture | null): void {
    this.gl.activeTexture(this.gl.TEXTURE0 + unit);
    this.gl.bindTexture(this.gl.TEXTURE_2D, tex);
  }

  private freeTargets(): void {
    const t = this.base;
    if (t) {
      this.gl.deleteTexture(t.tex);
      this.gl.deleteFramebuffer(t.fbo);
    }
    this.base = null;
  }

  private freeGl(): void {
    const gl = this.gl;
    this.freeTargets();
    this.freePaint();
    for (const t of [this.videoTex, this.maskTex, this.bgTex]) if (t) gl.deleteTexture(t);
    for (const p of [this.baseP, this.composeP, this.paperP]) if (p) gl.deleteProgram(p.prog);
    if (this.quad) gl.deleteBuffer(this.quad);
    if (this.vao) gl.deleteVertexArray(this.vao);
    this.videoTex = this.maskTex = this.bgTex = null;
    this.baseP = this.composeP = this.paperP = null;
    this.quad = null;
    this.vao = null;
  }
}

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Could not create a shader');
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) ?? '';
    gl.deleteShader(shader);
    throw new Error(`Shader compile failed: ${log}`);
  }
  return shader;
}
