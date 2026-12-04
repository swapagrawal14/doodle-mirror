import { CONFIG } from '../config';
import { landmarksToClip, meshUvs, paintTriangles, FACE_VERTEX_COUNT } from '../lens/face-mesh';
import type { Landmark } from '../tracking/types';
import { coverUv, defaultLensParams, featherHalfWidth, passSize, type LensParams } from './lens-math';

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

// Pass 1: mirrored camera frame -> Kuwahara filter (edge preserving, flat painted regions).
const SMOOTH_FRAG = `#version 300 es
precision highp float;
uniform sampler2D u_video;
uniform vec2 u_texel; // 1 / pass size
uniform int u_radius;
uniform float u_mirror; // 1 = selfie mirror (front camera), 0 = as the camera sees it
in vec2 v_uv;
out vec4 o;

// Mirrors videoSampleU(u, mirror) in lens-math.ts. The background image is never flipped (backgroundSampleU).
vec3 cam(vec2 uv) { return texture(u_video, vec2(u_mirror > 0.5 ? 1.0 - uv.x : uv.x, uv.y)).rgb; }

void main() {
  if (u_radius < 1) { o = vec4(cam(v_uv), 1.0); return; }
  vec3 mean[4];
  vec3 sq[4];
  for (int k = 0; k < 4; k++) { mean[k] = vec3(0.0); sq[k] = vec3(0.0); }
  float n = float((u_radius + 1) * (u_radius + 1));
  for (int j = 0; j <= 4; j++) {
    if (j > u_radius) break;
    for (int i = 0; i <= 4; i++) {
      if (i > u_radius) break;
      vec2 d = vec2(float(i), float(j)) * u_texel;
      vec3 c0 = cam(v_uv + vec2(-d.x, -d.y));
      vec3 c1 = cam(v_uv + vec2( d.x, -d.y));
      vec3 c2 = cam(v_uv + vec2(-d.x,  d.y));
      vec3 c3 = cam(v_uv + vec2( d.x,  d.y));
      mean[0] += c0; sq[0] += c0 * c0;
      mean[1] += c1; sq[1] += c1 * c1;
      mean[2] += c2; sq[2] += c2 * c2;
      mean[3] += c3; sq[3] += c3 * c3;
    }
  }
  vec3 best = vec3(0.0);
  float bestVar = 1e9;
  for (int k = 0; k < 4; k++) {
    vec3 m = mean[k] / n;
    vec3 v = sq[k] / n - m * m;
    float s = v.r + v.g + v.b;
    if (s < bestVar) { bestVar = s; best = m; }
  }
  o = vec4(best, 1.0);
}`;

// Pass 2: XDoG ink from the smoothed frame. Blurred minus sharp luma is positive on thin dark lines.
const INK_FRAG = `#version 300 es
precision highp float;
uniform sampler2D u_smooth;
uniform vec2 u_texel;
uniform float u_threshold;
uniform float u_gain;
uniform float u_sharpness;
in vec2 v_uv;
out vec4 o;

float luma(vec2 uv) { return dot(texture(u_smooth, uv).rgb, vec3(0.299, 0.587, 0.114)); }

void main() {
  float g1 = 0.0, g2 = 0.0, w1 = 0.0, w2 = 0.0;
  for (int j = -3; j <= 3; j++) {
    for (int i = -3; i <= 3; i++) {
      vec2 p = vec2(float(i), float(j));
      float r2 = dot(p, p);
      float a = exp(-r2 / 2.0);          // sigma 1.0
      float b = exp(-r2 / (2.0 * 2.56)); // sigma 1.6
      float l = luma(v_uv + p * u_texel);
      g1 += l * a; w1 += a;
      g2 += l * b; w2 += b;
    }
  }
  float dog = g2 / w2 - g1 / w1;
  float t = 0.5 * (1.0 + tanh(u_sharpness * (dog * u_gain - u_threshold)));
  o = vec4(clamp((t - 0.05) / 0.95, 0.0, 1.0), 0.0, 0.0, 1.0);
}`;

// Pass 3: quantise, saturate, ink, grain, then composite with the background by layer.
const COMPOSE_FRAG = `#version 300 es
precision highp float;
uniform sampler2D u_smooth;
uniform sampler2D u_ink;
uniform sampler2D u_mask;
uniform sampler2D u_bg;
uniform vec4 u_bgFit; // scale xy, offset zw
uniform vec2 u_size;  // output size in pixels
uniform float u_levels;
uniform float u_saturation;
uniform float u_inkStrength;
uniform float u_grain;
uniform float u_feather; // half width of the mask smoothstep
uniform int u_hasMask;
uniform int u_hasBg;
uniform int u_layer; // 0 composite, 1 background, 2 person
uniform float u_mirror; // same as the smoothing pass: the mask comes from the unmirrored frame
in vec2 v_uv;
out vec4 o;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec3 doodle() {
  vec3 c = texture(u_smooth, v_uv).rgb;
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = clamp(vec3(l) + (c - vec3(l)) * u_saturation, 0.0, 1.0);
  float n = max(u_levels, 2.0) - 1.0;
  c = floor(c * n + 0.5) / n;
  float ink = texture(u_ink, v_uv).r * u_inkStrength;
  c = mix(c, vec3(0.07, 0.06, 0.09), ink);
  // Static paper grain: tied to the pixel, not the frame, so it reads as paper and not as noise.
  c += (hash(floor(v_uv * u_size)) - 0.5) * u_grain;
  return clamp(c, 0.0, 1.0);
}

void main() {
  vec3 bg = u_hasBg == 1 ? texture(u_bg, v_uv * u_bgFit.xy + u_bgFit.zw).rgb : vec3(0.1, 0.07, 0.15);
  float a = 1.0;
  if (u_hasMask == 1) {
    float m = texture(u_mask, vec2(u_mirror > 0.5 ? 1.0 - v_uv.x : v_uv.x, v_uv.y)).r; // mask comes from the unmirrored frame
    a = smoothstep(0.5 - u_feather, 0.5 + u_feather, m);
  }
  if (u_layer == 1) { o = vec4(bg, 1.0); return; }
  vec3 p = doodle();
  if (u_layer == 2) { o = vec4(p * a, a); return; } // premultiplied
  o = vec4(mix(bg, p, a), 1.0);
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
 * Doodle Lens renderer (WebGL2). Camera frame -> Kuwahara smoothing and XDoG ink at `LENS_SCALE` -> quantise,
 * saturate, ink and grain at full lens size, composited over haunted.png through the segmentation mask.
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
  private smoothP: Program | null = null;
  private inkP: Program | null = null;
  private composeP: Program | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private quad: WebGLBuffer | null = null;
  private videoTex: WebGLTexture | null = null;
  private maskTex: WebGLTexture | null = null;
  private bgTex: WebGLTexture | null = null;
  private smooth: Target | null = null;
  private ink: Target | null = null;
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
  /** True once setOutputSize ran. */
  private sizeSet = false;
  private paintGl: PaintGl | null = null;
  /** The `mirror` value the paint UV buffer was built for. */
  private paintUvMirror = true;
  private paintImage: HTMLImageElement | null = null;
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

  /** Runs the smoothing and ink passes for the current camera frame. Call once per frame before `render`. */
  prepare(video: HTMLVideoElement): void {
    if (this.contextLost || this.disposed) return;
    if (video.readyState < 2 || video.videoWidth === 0) return;
    const gl = this.gl;
    if (!this.sizeSet) this.setOutputSize(video.videoWidth - (video.videoWidth % 2), video.videoHeight - (video.videoHeight % 2));
    const size = { w: this.canvas.width, h: this.canvas.height };
    const ps = passSize(size.w, size.h, this.passScale);
    if (!this.smooth || this.smooth.w !== ps.w || this.smooth.h !== ps.h) {
      this.freeTargets();
      this.smooth = this.makeTarget(ps.w, ps.h);
      this.ink = this.makeTarget(ps.w, ps.h);
    }
    const smooth = this.smooth;
    const ink = this.ink;
    const smoothP = this.smoothP;
    const inkP = this.inkP;
    if (!ink || !smoothP || !inkP) return;

    gl.bindTexture(gl.TEXTURE_2D, this.videoTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);

    gl.bindVertexArray(this.vao);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, smooth.fbo);
    gl.viewport(0, 0, smooth.w, smooth.h);
    gl.useProgram(smoothP.prog);
    this.bind(0, this.videoTex);
    gl.uniform1i(smoothP.u.u_video, 0);
    gl.uniform2f(smoothP.u.u_texel, 1 / smooth.w, 1 / smooth.h);
    gl.uniform1f(smoothP.u.u_mirror, this.mirror ? 1 : 0);
    gl.uniform1i(smoothP.u.u_radius, Math.round(Math.min(4, Math.max(0, this.params.smoothRadius))));
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, ink.fbo);
    gl.useProgram(inkP.prog);
    this.bind(0, smooth.tex);
    gl.uniform1i(inkP.u.u_smooth, 0);
    gl.uniform2f(inkP.u.u_texel, 1 / ink.w, 1 / ink.h);
    gl.uniform1f(inkP.u.u_threshold, this.params.inkThreshold);
    gl.uniform1f(inkP.u.u_gain, CONFIG.LENS_INK_GAIN);
    gl.uniform1f(inkP.u.u_sharpness, CONFIG.LENS_INK_SHARPNESS);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.prepared = true;
  }

  /** Draws one layer into `canvas`. See the layering note at the top of this file. */
  render(layer: LensLayer = 'composite'): void {
    const c = this.composeP;
    if (this.contextLost || this.disposed || !this.prepared || !c || !this.smooth || !this.ink) return;
    const gl = this.gl;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const p = this.params;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    gl.useProgram(c.prog);
    gl.bindVertexArray(this.vao);
    this.bind(0, this.smooth.tex);
    this.bind(1, this.ink.tex);
    this.bind(2, this.maskTex);
    this.bind(3, this.bgTex);
    gl.uniform1i(c.u.u_smooth, 0);
    gl.uniform1i(c.u.u_ink, 1);
    gl.uniform1i(c.u.u_mask, 2);
    gl.uniform1i(c.u.u_bg, 3);
    const fit = coverUv(this.bgW, this.bgH, w, h);
    gl.uniform4f(c.u.u_bgFit, fit.sx, fit.sy, fit.ox, fit.oy);
    gl.uniform2f(c.u.u_size, w, h);
    gl.uniform1f(c.u.u_levels, p.levels);
    gl.uniform1f(c.u.u_saturation, p.saturation);
    gl.uniform1f(c.u.u_inkStrength, p.inkStrength);
    gl.uniform1f(c.u.u_grain, p.grain);
    gl.uniform1f(c.u.u_feather, featherHalfWidth(p.featherPx, h, this.maskH));
    gl.uniform1i(c.u.u_hasMask, this.hasMask ? 1 : 0);
    gl.uniform1i(c.u.u_hasBg, this.bgImage ? 1 : 0);
    gl.uniform1f(c.u.u_mirror, this.mirror ? 1 : 0);
    gl.uniform1i(c.u.u_layer, layer === 'background' ? 1 : layer === 'person' ? 2 : 0);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Sets the face paint texture and builds the paint GL objects on first call. Safe to call again to swap paints. */
  setPaint(img: HTMLImageElement): void {
    this.paintImage = img;
    if (this.contextLost || this.disposed) return;
    this.initPaint();
    this.uploadPaint();
  }

  /**
   * Draws the face paint alone into `canvas` (transparent elsewhere). `landmarks` are the normalised, mirrored
   * face landmarks. Returns false when nothing was drawn. Like `render`, `drawImage(canvas)` must follow in the same task.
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
    this.smooth = this.ink = null;
    this.paintGl = null;
    this.onContextChange?.();
  };

  private readonly handleRestored = (): void => {
    try {
      // Rebuild everything: programs, buffers, textures, render targets (made on the next prepare) and the paint.
      this.smooth = this.ink = null;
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
    this.smoothP = this.link(SMOOTH_FRAG, ['u_video', 'u_texel', 'u_radius', 'u_mirror']);
    this.inkP = this.link(INK_FRAG, ['u_smooth', 'u_texel', 'u_threshold', 'u_gain', 'u_sharpness']);
    this.composeP = this.link(COMPOSE_FRAG, [
      'u_smooth', 'u_ink', 'u_mask', 'u_bg', 'u_bgFit', 'u_size', 'u_levels', 'u_saturation',
      'u_inkStrength', 'u_grain', 'u_feather', 'u_hasMask', 'u_hasBg', 'u_layer', 'u_mirror',
    ]);
    // One oversized triangle covers the screen.
    this.vao = gl.createVertexArray();
    this.quad = gl.createBuffer();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    for (const p of [this.smoothP, this.inkP, this.composeP]) {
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
    for (const t of [this.smooth, this.ink]) {
      if (!t) continue;
      this.gl.deleteTexture(t.tex);
      this.gl.deleteFramebuffer(t.fbo);
    }
    this.smooth = this.ink = null;
  }

  private freeGl(): void {
    const gl = this.gl;
    this.freeTargets();
    this.freePaint();
    for (const t of [this.videoTex, this.maskTex, this.bgTex]) if (t) gl.deleteTexture(t);
    for (const p of [this.smoothP, this.inkP, this.composeP]) if (p) gl.deleteProgram(p.prog);
    if (this.quad) gl.deleteBuffer(this.quad);
    if (this.vao) gl.deleteVertexArray(this.vao);
    this.videoTex = this.maskTex = this.bgTex = null;
    this.smoothP = this.inkP = this.composeP = null;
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
