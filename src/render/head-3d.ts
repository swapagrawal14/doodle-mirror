import type { ItemState } from '../lens/accessories';
import { TESSELATION_TRIANGLES } from '../lens/face-mesh-data';
import {
  OCCLUDER_VERTEX_COUNT,
  anchorDepth,
  axesFromEuler,
  axesFromMatrix,
  createAxes,
  isHead3d,
  occluderVertices,
  quadCorners,
  ringTriangles,
} from '../lens/head-3d-math';
import type { Landmark } from '../tracking/types';
import type { Sprite } from './costumes';

/*
 * Head accessories with a real depth test (WebGL2). Own canvas and context, composited by the caller with drawImage in
 * the same task as `render`. Two passes per frame:
 *   1. the face mesh (468 landmarks, z from landmark z) plus the cranium ring, depth only (colorMask false);
 *   2. each head sprite as a textured quad placed by the filtered face matrix, depth test LEQUAL, no depth write, so the
 *      parts that lie behind the head are discarded.
 * The maths (clip mapping, quad corners, depth comparison) lives in lens/head-3d-math.ts and is unit tested; the GLSL
 * below mirrors it. Nothing here was run on a GPU in the sandbox.
 */

const DEPTH_VERT = `#version 300 es
in vec3 a_pos;
uniform vec3 u_size; // width, height, depth range in lens px
void main() {
  gl_Position = vec4(a_pos.x / u_size.x * 2.0 - 1.0, 1.0 - a_pos.y / u_size.y * 2.0, clamp(a_pos.z / u_size.z, -1.0, 1.0), 1.0);
}`;
const DEPTH_FRAG = `#version 300 es
precision mediump float;
out vec4 o;
void main() { o = vec4(0.0); }`;
const SPRITE_VERT = `#version 300 es
in vec3 a_pos;
in vec2 a_uv;
uniform vec3 u_size;
out vec2 v_uv;
void main() {
  v_uv = a_uv;
  gl_Position = vec4(a_pos.x / u_size.x * 2.0 - 1.0, 1.0 - a_pos.y / u_size.y * 2.0, clamp(a_pos.z / u_size.z, -1.0, 1.0), 1.0);
}`;
const SPRITE_FRAG = `#version 300 es
precision mediump float;
in vec2 v_uv;
uniform sampler2D u_tex;
uniform float u_alpha;
out vec4 o;
void main() { o = texture(u_tex, v_uv) * u_alpha; } // the texture is premultiplied`;

interface Prog {
  prog: WebGLProgram;
  size: WebGLUniformLocation | null;
  tex: WebGLUniformLocation | null;
  alpha: WebGLUniformLocation | null;
}

/** Sprite quad vertex data: 4 corners, x y z u v each. UVs never change, only positions. */
const QUAD_UV = [0, 0, 1, 0, 0, 1, 1, 1];

export class Head3D {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private depthP: Prog | null = null;
  private spriteP: Prog | null = null;
  private meshBuf: WebGLBuffer | null = null;
  private idxBuf: WebGLBuffer | null = null;
  private quadBuf: WebGLBuffer | null = null;
  private depthVao: WebGLVertexArrayObject | null = null;
  private spriteVao: WebGLVertexArrayObject | null = null;
  private readonly textures = new Map<Sprite, WebGLTexture>();
  private readonly indices: Uint16Array;
  private readonly verts = new Float32Array(OCCLUDER_VERTEX_COUNT * 3);
  private readonly quad = new Float32Array(20);
  private readonly axes = createAxes();
  private readonly corners = new Float32Array(12);
  private lostFlag = false;
  private disposed = false;

  /** Throws when WebGL2 is not available or the shaders fail. The caller then keeps the Canvas2D occluder. */
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 2;
    this.canvas.height = 2;
    const gl = this.canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: true });
    if (!gl) throw new Error('WebGL2 is not available for the 3D head pass');
    this.gl = gl;
    // Full tesselation (eye and mouth holes included): this is an occluder, not paint.
    const mesh = Uint16Array.from(TESSELATION_TRIANGLES);
    const ring = ringTriangles();
    this.indices = new Uint16Array(mesh.length + ring.length);
    this.indices.set(mesh, 0);
    this.indices.set(ring, mesh.length);
    for (let i = 0; i < 4; i++) {
      this.quad[i * 5 + 3] = QUAD_UV[i * 2];
      this.quad[i * 5 + 4] = QUAD_UV[i * 2 + 1];
    }
    try {
      this.initGl();
    } catch (err) {
      this.dispose();
      throw err;
    }
    this.canvas.addEventListener('webglcontextlost', this.handleLost);
    this.canvas.addEventListener('webglcontextrestored', this.handleRestored);
  }

  /** True while the pass can draw (the context is alive). The caller falls back to the 2D occluder when false. */
  get usable(): boolean {
    return !this.lostFlag && !this.disposed;
  }

  /**
   * Draws all head kind items of `states` for this face. `shiftX/shiftY` is the bounce offset applied to the kinds for
   * which `shifted(kind)` is true. Returns false when nothing could be drawn (the caller uses the 2D path then).
   * Fills `this.canvas`; composite it in the same task. Allocation free after the first use of each sprite.
   */
  render(
    states: readonly ItemState[],
    sprites: (id: string) => Sprite | undefined,
    lm: readonly Landmark[],
    w: number,
    h: number,
    matrix: ArrayLike<number> | null,
    mirror: boolean,
    shiftX: number,
    shiftY: number,
    shifted: (kind: ItemState['kind']) => boolean,
  ): boolean {
    if (!this.usable) return false;
    const gl = this.gl;
    const dp = this.depthP;
    const sp = this.spriteP;
    if (!dp || !sp) return false;
    const faceWidth = occluderVertices(lm, w, h, this.verts);
    if (faceWidth <= 0) return false;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.colorMask(true, true, true, true);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // Pass 1: the head, depth only.
    gl.useProgram(dp.prog);
    gl.uniform3f(dp.size, w, h, w);
    gl.bindVertexArray(this.depthVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.meshBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.verts);
    gl.colorMask(false, false, false, false);
    gl.drawElements(gl.TRIANGLES, this.indices.length, gl.UNSIGNED_SHORT, 0);
    gl.colorMask(true, true, true, true);
    // Pass 2: sprites, tested against the head, not writing depth.
    gl.useProgram(sp.prog);
    gl.uniform3f(sp.size, w, h, w);
    gl.uniform1i(sp.tex, 0);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.spriteVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
    for (let i = 0; i < states.length; i++) {
      const s = states[i];
      if (!isHead3d(s.kind) || s.alpha <= 0.01 || !s.primed) continue;
      const sprite = sprites(s.item.id);
      if (!sprite) continue;
      const tex = this.textureFor(sprite);
      if (!tex) continue;
      const p = s.place;
      if (!(matrix !== null && axesFromMatrix(matrix, mirror, this.axes))) axesFromEuler(p.yaw, p.pitch, p.rotation, this.axes);
      const k = (p.width * s.pop) / s.item.width;
      const dx = shifted(s.kind) ? shiftX : 0;
      const dy = shifted(s.kind) ? shiftY : 0;
      quadCorners(
        p.x + dx,
        p.y + dy,
        anchorDepth(lm, w, s.kind, faceWidth),
        s.item.anchor[0] + sprite.pad,
        s.item.anchor[1] + sprite.pad,
        sprite.canvas.width,
        sprite.canvas.height,
        k,
        this.axes,
        this.corners,
      );
      for (let c = 0; c < 4; c++) {
        this.quad[c * 5] = this.corners[c * 3];
        this.quad[c * 5 + 1] = this.corners[c * 3 + 1];
        this.quad[c * 5 + 2] = this.corners[c * 3 + 2];
      }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.quad);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1f(sp.alpha, s.alpha * s.fade);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.bindVertexArray(null);
    return true;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.canvas.removeEventListener('webglcontextlost', this.handleLost);
    this.canvas.removeEventListener('webglcontextrestored', this.handleRestored);
    if (!this.lostFlag) this.freeGl();
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  private textureFor(sprite: Sprite): WebGLTexture | null {
    let t = this.textures.get(sprite);
    if (t) return t;
    const gl = this.gl;
    t = gl.createTexture() ?? undefined;
    if (!t) return null;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sprite.canvas);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.textures.set(sprite, t);
    return t;
  }

  private initGl(): void {
    const gl = this.gl;
    this.depthP = link(gl, DEPTH_VERT, DEPTH_FRAG);
    this.spriteP = link(gl, SPRITE_VERT, SPRITE_FRAG);
    this.meshBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.meshBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.verts.byteLength, gl.DYNAMIC_DRAW);
    this.idxBuf = gl.createBuffer();
    this.depthVao = gl.createVertexArray();
    gl.bindVertexArray(this.depthVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.meshBuf);
    const aPos = gl.getAttribLocation(this.depthP.prog, 'a_pos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 12, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.idxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.indices, gl.STATIC_DRAW);
    this.quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.quad.byteLength, gl.DYNAMIC_DRAW);
    this.spriteVao = gl.createVertexArray();
    gl.bindVertexArray(this.spriteVao);
    const sPos = gl.getAttribLocation(this.spriteP.prog, 'a_pos');
    const sUv = gl.getAttribLocation(this.spriteP.prog, 'a_uv');
    gl.enableVertexAttribArray(sPos);
    gl.vertexAttribPointer(sPos, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(sUv);
    gl.vertexAttribPointer(sUv, 2, gl.FLOAT, false, 20, 12);
    gl.bindVertexArray(null);
  }

  private freeGl(): void {
    const gl = this.gl;
    for (const p of [this.depthP, this.spriteP]) if (p) gl.deleteProgram(p.prog);
    for (const t of this.textures.values()) gl.deleteTexture(t);
    this.textures.clear();
    for (const b of [this.meshBuf, this.idxBuf, this.quadBuf]) if (b) gl.deleteBuffer(b);
    if (this.depthVao) gl.deleteVertexArray(this.depthVao);
    if (this.spriteVao) gl.deleteVertexArray(this.spriteVao);
    this.depthP = this.spriteP = null;
    this.meshBuf = this.idxBuf = this.quadBuf = null;
    this.depthVao = this.spriteVao = null;
  }

  private readonly handleLost = (e: Event): void => {
    e.preventDefault(); // otherwise `webglcontextrestored` never fires
    this.lostFlag = true;
    // GL objects died with the context: drop the handles and the texture cache.
    this.textures.clear();
    this.depthP = this.spriteP = null;
    this.meshBuf = this.idxBuf = this.quadBuf = null;
    this.depthVao = this.spriteVao = null;
  };

  private readonly handleRestored = (): void => {
    try {
      this.initGl();
      this.lostFlag = false;
    } catch {
      this.lostFlag = true; // stays on the Canvas2D occluder
    }
  };
}

function link(gl: WebGL2RenderingContext, vs: string, fs: string): Prog {
  const prog = gl.createProgram();
  if (!prog) throw new Error('Could not create a program');
  const a = compile(gl, gl.VERTEX_SHADER, vs);
  const b = compile(gl, gl.FRAGMENT_SHADER, fs);
  gl.attachShader(prog, a);
  gl.attachShader(prog, b);
  gl.linkProgram(prog);
  gl.deleteShader(a);
  gl.deleteShader(b);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog) ?? '';
    gl.deleteProgram(prog);
    throw new Error(`Program link failed: ${log}`);
  }
  return {
    prog,
    size: gl.getUniformLocation(prog, 'u_size'),
    tex: gl.getUniformLocation(prog, 'u_tex'),
    alpha: gl.getUniformLocation(prog, 'u_alpha'),
  };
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
