import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Manifest } from '../../src/assets/manifest';
import type { RigManifest } from '../../src/rig/manifest';
import type { RigSkinAssets } from '../../src/render/asset-store';
import { RigRenderer } from '../../src/render/rig';

/** Minimal WebGL stand-in that counts live objects. */
function fakeGl(opts: { failTexImage?: boolean } = {}) {
  const live = new Set<object>();
  const create = () => {
    const o = {};
    live.add(o);
    return o;
  };
  const del = (o: object) => void live.delete(o);
  let loseCalls = 0;
  const gl = new Proxy(
    {
      createProgram: create,
      createShader: create,
      createTexture: create,
      createBuffer: create,
      deleteProgram: del,
      deleteShader: del,
      deleteTexture: del,
      deleteBuffer: del,
      getProgramParameter: () => true,
      getShaderParameter: () => true,
      getUniformLocation: () => ({}),
      getAttribLocation: () => 0,
      getExtension: () => ({ loseContext: () => void loseCalls++ }),
      texImage2D: () => {
        if (opts.failTexImage) throw new Error('upload failed');
      },
    } as Record<string, unknown>,
    { get: (t, k: string) => (k in t ? t[k] : typeof k === 'string' && /^[A-Z_0-9]+$/.test(k) ? 1 : () => undefined) },
  );
  return { gl, live, lose: () => loseCalls };
}

function install(fake: ReturnType<typeof fakeGl> | null) {
  const canvas = Object.assign(new EventTarget(), {
    width: 0,
    height: 0,
    getContext: () => (fake ? fake.gl : null),
  });
  vi.stubGlobal('document', { createElement: () => canvas });
  return canvas;
}

const arm = {
  file: 'a.png',
  origin: [10, 10],
  size: [20, 100],
  shoulder: [10, 5],
  elbow: [10, 50],
  wrist: [10, 95],
  handTip: [10, 99],
  sleeve: { file: 's.png', origin: [5, 5] },
};
const rigManifest = { version: 1, canvas: { w: 100, h: 200 }, drawOrder: [], skins: { default: { body: 'b', arms: { L: arm, R: arm } } } } as unknown as RigManifest;
const manifest = { canvas: { w: 100, h: 200, floorY: 190 } } as unknown as Manifest;
const bmp = { width: 4, height: 4 } as ImageBitmap;
const bitmaps = { body: bmp, arms: { L: { arm: bmp, sleeve: bmp }, R: { arm: bmp, sleeve: bmp } } } as RigSkinAssets;

afterEach(() => vi.unstubAllGlobals());

describe('RigRenderer lifecycle', () => {
  it('throws when WebGL is unavailable', () => {
    install(null);
    expect(() => new RigRenderer(manifest, rigManifest)).toThrow(/WebGL/);
  });

  it('releases GL objects when a skin upload fails midway', () => {
    const fake = fakeGl({ failTexImage: true });
    install(fake);
    const r = new RigRenderer(manifest, rigManifest);
    const before = fake.live.size;
    expect(() => r.prepareSkin('default', bitmaps)).toThrow('upload failed');
    expect(fake.live.size).toBe(before);
  });

  it('dispose frees everything and releases the context', () => {
    const fake = fakeGl();
    install(fake);
    const r = new RigRenderer(manifest, rigManifest);
    r.prepareSkin('default', bitmaps);
    r.dispose();
    r.dispose();
    expect(fake.live.size).toBe(0);
    expect(fake.lose()).toBe(1);
  });

  it('flags context loss, notifies, and rebuilds the skin on restore', () => {
    const fake = fakeGl();
    const canvas = install(fake);
    const r = new RigRenderer(manifest, rigManifest);
    r.prepareSkin('default', bitmaps);
    const notify = vi.fn();
    r.onContextChange = notify;
    const lost = new Event('webglcontextlost', { cancelable: true });
    canvas.dispatchEvent(lost);
    expect(lost.defaultPrevented).toBe(true);
    expect(r.lost).toBe(true);
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(r.lost).toBe(false);
    expect(notify).toHaveBeenCalledTimes(2);
  });
});
