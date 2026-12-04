import { CONFIG } from '../config';
import type { EyeState, Manifest, Rect, SkinId, Viseme } from '../assets/manifest';
import { buildArmMesh, deformArm, type ArmMesh } from '../rig/mesh';
import type { RigManifest } from '../rig/manifest';
import type { RigPose } from '../rig/solver';
import type { FaceAssets, RigSkinAssets } from './asset-store';
import { computeLayout, type CharacterLayout } from './layout';

const TWO_PI = Math.PI * 2;

const VERTEX_SRC = `
attribute vec2 a_pos;
attribute vec2 a_uv;
uniform vec4 u_m0; // a, b, c, d of the rig px to stage px transform
uniform vec4 u_m1; // e, f, stage width, stage height
varying vec2 v_uv;
void main() {
  vec2 s = vec2(u_m0.x * a_pos.x + u_m0.z * a_pos.y + u_m1.x, u_m0.y * a_pos.x + u_m0.w * a_pos.y + u_m1.y);
  gl_Position = vec4(s.x / u_m1.z * 2.0 - 1.0, 1.0 - s.y / u_m1.w * 2.0, 0.0, 1.0);
  v_uv = a_uv;
}`;

const FRAGMENT_SRC = `
precision mediump float;
uniform sampler2D u_tex;
varying vec2 v_uv;
void main() { gl_FragColor = texture2D(u_tex, v_uv); }`;

interface Layer {
  texture: WebGLTexture;
  posBuf: WebGLBuffer;
  uvBuf: WebGLBuffer;
  idxBuf: WebGLBuffer;
  indexCount: number;
  positions: Float32Array;
  /** Present for arms, which are re-skinned every frame. */
  mesh: ArmMesh | null;
  side: 'L' | 'R' | null;
}

interface SkinRig {
  bitmaps: RigSkinAssets;
  /** armL, armR, sleeveL, sleeveR (rig.json drawOrder after body). */
  layers: Layer[];
}

export interface RigFace {
  eyeLeft: EyeState;
  eyeRight: EyeState;
  mouth: Viseme;
  mouthScaleY: number;
}

/**
 * Live rig renderer. The body and face are drawn on the 2D stage; the skinned arms and sleeves are drawn
 * with WebGL into an offscreen canvas of the same size and composited on top, so the recorder still
 * captures the 2D stage canvas. Meshes and textures are built once per skin.
 */
export class RigRenderer {
  /** 1 = full secondary motion, lower for reduced motion. */
  motionScale = 1;
  readonly face: RigFace = { eyeLeft: 'open', eyeRight: 'open', mouth: 'smile', mouthScaleY: 1 };

  private readonly layout: CharacterLayout;
  private readonly glCanvas: HTMLCanvasElement;
  private readonly gl: WebGLRenderingContext;
  private program: WebGLProgram | null = null;
  private uM0: WebGLUniformLocation | null = null;
  private uM1: WebGLUniformLocation | null = null;
  private aPos = 0;
  private aUv = 0;
  private readonly skinRigs = new Map<SkinId, SkinRig>();
  private active: SkinRig | null = null;
  private activeFace: FaceAssets | null = null;
  private skinId: SkinId = 'default';
  private contextLost = false;
  private disposed = false;

  /** Called when the GL context is lost or restored, so the caller can switch to the legacy draw and back. */
  onContextChange: (() => void) | null = null;

  /** Throws when WebGL is unavailable; callers fall back to the legacy pose mode. Nothing leaks on failure. */
  constructor(
    private readonly manifest: Manifest,
    private readonly rig: RigManifest,
  ) {
    this.layout = computeLayout(manifest.canvas);
    this.glCanvas = document.createElement('canvas');
    this.glCanvas.width = CONFIG.STAGE_W;
    this.glCanvas.height = CONFIG.STAGE_H;
    const gl = this.glCanvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!gl) throw new Error('WebGL is not available in this browser');
    this.gl = gl;
    try {
      this.initGl();
    } catch (err) {
      this.dispose();
      throw err;
    }
    this.glCanvas.addEventListener('webglcontextlost', this.handleLost);
    this.glCanvas.addEventListener('webglcontextrestored', this.handleRestored);
  }

  /** True while the browser has taken the GL context away. `draw` does nothing until it is restored. */
  get lost(): boolean {
    return this.contextLost;
  }

  private readonly handleLost = (e: Event): void => {
    e.preventDefault(); // required, otherwise the browser never fires `webglcontextrestored`
    this.contextLost = true;
    this.onContextChange?.();
  };

  private readonly handleRestored = (): void => {
    try {
      this.initGl();
      // GL objects died with the old context. Rebuild every prepared skin from the retained bitmaps.
      for (const [id, entry] of this.skinRigs) entry.layers = this.buildLayers(id, entry.bitmaps);
      this.contextLost = false;
    } catch (err) {
      console.warn('Could not rebuild the rig after a WebGL context loss, staying in the legacy mode', err);
    }
    this.onContextChange?.();
  };

  /** Releases every GL object and the context itself. Safe to call more than once. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.glCanvas.removeEventListener('webglcontextlost', this.handleLost);
    this.glCanvas.removeEventListener('webglcontextrestored', this.handleRestored);
    if (!this.contextLost) {
      for (const entry of this.skinRigs.values()) this.deleteLayers(entry.layers);
      if (this.program) this.gl.deleteProgram(this.program);
    }
    this.skinRigs.clear();
    this.active = null;
    this.program = null;
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  private initGl(): void {
    const gl = this.gl;
    const program = gl.createProgram();
    if (!program) throw new Error('Could not create a WebGL program');
    this.program = program;
    const vs = compile(gl, gl.VERTEX_SHADER, VERTEX_SRC);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SRC);
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Could not link the rig shader');
    const m0 = gl.getUniformLocation(program, 'u_m0');
    const m1 = gl.getUniformLocation(program, 'u_m1');
    if (!m0 || !m1) throw new Error('Rig shader uniforms are missing');
    this.uM0 = m0;
    this.uM1 = m1;
    this.aPos = gl.getAttribLocation(program, 'a_pos');
    this.aUv = gl.getAttribLocation(program, 'a_uv');
    gl.useProgram(program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.viewport(0, 0, CONFIG.STAGE_W, CONFIG.STAGE_H);
    gl.clearColor(0, 0, 0, 0);
  }

  /**
   * Builds the meshes and uploads textures for a skin. Call once per skin, before `setSkin`. The bitmaps are
   * kept for the life of the renderer because a restored GL context needs them uploaded again.
   */
  prepareSkin(id: SkinId, bitmaps: RigSkinAssets): void {
    if (this.skinRigs.has(id) || this.contextLost) return;
    this.skinRigs.set(id, { bitmaps, layers: this.buildLayers(id, bitmaps) });
  }

  /** Allocates GL objects for one skin. If anything throws, what was allocated so far is released. */
  private buildLayers(id: SkinId, bitmaps: RigSkinAssets): Layer[] {
    const skin = this.rig.skins[id];
    const layers: Layer[] = [];
    try {
      for (const side of ['L', 'R'] as const) {
        const arm = skin.arms[side];
        const mesh = buildArmMesh(arm, CONFIG.RIG_MESH_COLS, CONFIG.RIG_MESH_ROWS, CONFIG.ELBOW_BLEND_PX);
        layers.push(this.makeLayer(bitmaps.arms[side].arm, mesh, side));
      }
      for (const side of ['L', 'R'] as const) {
        const arm = skin.arms[side];
        const [ox, oy] = arm.sleeve.origin;
        const img = bitmaps.arms[side].sleeve;
        const mesh = buildArmMesh({ ...arm, origin: [ox, oy], size: [img.width, img.height] }, 1, 1, CONFIG.ELBOW_BLEND_PX);
        layers.push(this.makeLayer(img, mesh, null));
      }
    } catch (err) {
      this.deleteLayers(layers);
      throw err;
    }
    return layers;
  }

  private deleteLayers(layers: Layer[]): void {
    const gl = this.gl;
    for (const l of layers) {
      gl.deleteTexture(l.texture);
      gl.deleteBuffer(l.posBuf);
      gl.deleteBuffer(l.uvBuf);
      gl.deleteBuffer(l.idxBuf);
    }
  }

  /** Switches skin. `faceAssets` holds the face patches of that skin. */
  setSkin(id: SkinId, faceAssets: FaceAssets): void {
    const next = this.skinRigs.get(id);
    if (!next) throw new Error(`Rig skin "${id}" was not prepared`);
    this.active = next;
    this.activeFace = faceAssets;
    this.skinId = id;
  }

  draw(ctx: CanvasRenderingContext2D, pose: RigPose, nowMs: number): void {
    const rig = this.active;
    const faceAssets = this.activeFace;
    if (!rig || !faceAssets || this.contextLost) return;
    const { scale, centreX, floorLineY } = this.layout;
    const c = this.manifest.canvas;
    const t = nowMs / 1000;
    const m = this.motionScale;
    const breath = 1 + CONFIG.BREATH_AMPLITUDE * m * Math.sin((TWO_PI * t) / CONFIG.BREATH_PERIOD_S);
    const sway = CONFIG.SWAY_PX * m * Math.sin((TWO_PI * t) / CONFIG.SWAY_PERIOD_S);
    // Rig px -> stage px: pivot at the feet, lean about the feet, then scale.
    const cos = Math.cos(pose.lean);
    const sin = Math.sin(pose.lean);
    const sx = scale;
    const sy = scale * breath;
    const a = cos * sx;
    const b = sin * sx;
    const cc = -sin * sy;
    const d = cos * sy;
    const tx = centreX + sway;
    const ty = floorLineY + pose.bob * m;
    const e = tx - a * (c.w / 2) - cc * c.floorY;
    const f = ty - b * (c.w / 2) - d * c.floorY;

    ctx.save();
    ctx.setTransform(a, b, cc, d, e, f);
    ctx.drawImage(rig.bitmaps.body, 0, 0);
    this.drawFace(ctx, faceAssets);
    ctx.restore();

    this.drawArms(rig, pose, a, b, cc, d, e, f);
    ctx.drawImage(this.glCanvas, 0, 0);
  }

  private drawArms(rig: SkinRig, pose: RigPose, a: number, b: number, c: number, d: number, e: number, f: number): void {
    const gl = this.gl;
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform4f(this.uM0, a, b, c, d);
    gl.uniform4f(this.uM1, e, f, CONFIG.STAGE_W, CONFIG.STAGE_H);
    for (const layer of rig.layers) {
      if (layer.mesh && layer.side) {
        const ang = pose[layer.side];
        deformArm(layer.mesh, ang.upper, ang.fore, layer.positions);
        gl.bindBuffer(gl.ARRAY_BUFFER, layer.posBuf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, layer.positions);
      } else {
        gl.bindBuffer(gl.ARRAY_BUFFER, layer.posBuf);
      }
      gl.enableVertexAttribArray(this.aPos);
      gl.vertexAttribPointer(this.aPos, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, layer.uvBuf);
      gl.enableVertexAttribArray(this.aUv);
      gl.vertexAttribPointer(this.aUv, 2, gl.FLOAT, false, 0, 0);
      gl.bindTexture(gl.TEXTURE_2D, layer.texture);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, layer.idxBuf);
      gl.drawElements(gl.TRIANGLES, layer.indexCount, gl.UNSIGNED_SHORT, 0);
    }
  }

  /** Face patches in rig image coordinates, anchored to the idle head so they move with the body. */
  private drawFace(ctx: CanvasRenderingContext2D, assets: FaceAssets): void {
    const skin = this.manifest.skins[this.skinId];
    const head = skin.poses.idle.head;
    const k = head.size / skin.face.refSize;
    const { eyeLeft, eyeRight, mouth, mouthScaleY } = this.face;
    const half = (state: EyeState, side: 0 | 1): void => {
      const img = assets.eyes[state];
      const r: Rect = skin.face.eyes[state].rect;
      const hw = img.width / 2;
      ctx.drawImage(img, side * hw, 0, hw, img.height, head.x + (r.x + (side * r.w) / 2) * k, head.y + r.y * k, (r.w / 2) * k, r.h * k);
    };
    half(eyeLeft, 0);
    half(eyeRight, 1);
    const r = skin.face.mouths[mouth].rect;
    const h = r.h * mouthScaleY;
    ctx.drawImage(assets.mouths[mouth], head.x + r.x * k, head.y + (r.y + (r.h - h) / 2) * k, r.w * k, h * k);
  }

  private makeLayer(image: ImageBitmap, mesh: ArmMesh, side: 'L' | 'R' | null): Layer {
    const gl = this.gl;
    const texture = gl.createTexture();
    const posBuf = gl.createBuffer();
    const uvBuf = gl.createBuffer();
    const idxBuf = gl.createBuffer();
    try {
      if (!texture || !posBuf || !uvBuf || !idxBuf) throw new Error('Could not allocate WebGL resources');
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const positions = new Float32Array(mesh.rest);
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
      gl.bufferData(gl.ARRAY_BUFFER, positions, side ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.uv, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
      return { texture, posBuf, uvBuf, idxBuf, indexCount: mesh.indices.length, positions, mesh: side ? mesh : null, side };
    } catch (err) {
      if (texture) gl.deleteTexture(texture);
      if (posBuf) gl.deleteBuffer(posBuf);
      if (uvBuf) gl.deleteBuffer(uvBuf);
      if (idxBuf) gl.deleteBuffer(idxBuf);
      throw err;
    }
  }
}

function compile(gl: WebGLRenderingContext, type: number, src: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Could not create a shader');
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(`Shader compile failed: ${gl.getShaderInfoLog(shader) ?? ''}`);
  }
  return shader;
}
