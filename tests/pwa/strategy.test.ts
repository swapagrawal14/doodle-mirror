import { describe, expect, it } from 'vitest';
import { shouldPrecacheArt, staticCacheName, isStaticPath, cacheName, isCacheable, isLazyFile, precacheLists, relativePath, staleCaches, strategyFor } from '../../src/pwa/strategy';

const ORIGIN = 'https://x.github.io';
const BASE = '/doodle-mirror/';

describe('service worker strategy', () => {
  it('names and cleans caches', () => {
    const cur = cacheName('doodle-mirror-', 'abc');
    expect(cur).toBe('doodle-mirror-abc');
    expect(staleCaches(['doodle-mirror-old', cur, 'other-app'], 'doodle-mirror-', cur)).toEqual(['doodle-mirror-old']);
  });

  it('resolves paths under the base only', () => {
    expect(relativePath(`${ORIGIN}${BASE}models/a.tflite`, ORIGIN, BASE)).toBe('models/a.tflite');
    expect(relativePath(`${ORIGIN}${BASE}`, ORIGIN, BASE)).toBe('');
    expect(relativePath(`${ORIGIN}/other/x`, ORIGIN, BASE)).toBeNull();
    expect(relativePath(`https://evil.example${BASE}x`, ORIGIN, BASE)).toBeNull();
  });

  it('picks a strategy per URL', () => {
    const s = (p: string, nav = false): string => strategyFor(`${ORIGIN}${BASE}${p}`, ORIGIN, BASE, nav);
    expect(s('')).toBe('network-first');
    expect(s('', true)).toBe('network-first');
    expect(s('index.html')).toBe('network-first');
    expect(s('models/pose.task')).toBe('cache-first');
    expect(s('wasm/vision_wasm_internal.wasm')).toBe('cache-first');
    expect(s('assets/lens/fangs.png')).toBe('cache-first');
    expect(s('bundle/index-abc.js')).toBe('cache-first');
    expect(s('icons/icon-192.png')).toBe('cache-first');
    expect(s('sw.js')).toBe('network-only');
    expect(strategyFor('https://cdn.example/x.js', ORIGIN, BASE)).toBe('network-only');
  });

  it('caches only complete same origin responses', () => {
    expect(isCacheable(200, 'basic')).toBe(true);
    expect(isCacheable(206, 'basic')).toBe(false);
    expect(isCacheable(200, 'opaque')).toBe(false);
    expect(isCacheable(404, 'basic')).toBe(false);
  });

  it('models and wasm are lazy and never precached', () => {
    expect(isLazyFile('models/a.tflite')).toBe(true);
    expect(isLazyFile('wasm/a.wasm')).toBe(true);
    expect(isLazyFile('assets/a.png')).toBe(false);
    const { essentials, art } = precacheLists(
      ['index.html', 'sw.js', 'manifest.webmanifest', 'bundle/a.js', 'bundle/a.css', 'icons/icon-192.png', 'models/m.tflite', 'wasm/w.wasm',
        'assets/manifest.json', 'assets/lens/lens.json', 'assets/bg/haunted.png', 'assets/lens/fangs.png', 'assets/rig/preview.jpg'],
      BASE,
    );
    expect(essentials).toContain(BASE);
    expect(essentials).toContain(`${BASE}bundle/a.js`);
    expect(essentials).toContain(`${BASE}assets/bg/haunted.png`);
    expect(essentials).toContain(`${BASE}assets/lens/lens.json`);
    expect(essentials.some((u) => u.includes('models/') || u.includes('wasm/') || u.endsWith('sw.js'))).toBe(false);
    expect(art).toEqual([`${BASE}assets/lens/fangs.png`, `${BASE}assets/rig/preview.jpg`]);
  });
});

describe('service worker cache layout and precache gating', () => {
  it('keeps the static cache across deploys', () => {
    const cur = cacheName('doodle-mirror-', 'abc');
    const st = staticCacheName('doodle-mirror-');
    expect(st).toBe('doodle-mirror-static');
    expect(staleCaches(['doodle-mirror-old', st, cur], 'doodle-mirror-', cur, [st])).toEqual(['doodle-mirror-old']);
  });
  it('sends only models and wasm to the static cache', () => {
    expect(isStaticPath('models/pose.task')).toBe(true);
    expect(isStaticPath('wasm/a.wasm')).toBe(true);
    expect(isStaticPath('assets/lens/fangs.png')).toBe(false);
  });
  it('precaches art only online, off data saver and on a fast link', () => {
    expect(shouldPrecacheArt(true)).toBe(true);
    expect(shouldPrecacheArt(true, { effectiveType: '4g' })).toBe(true);
    expect(shouldPrecacheArt(false)).toBe(false);
    expect(shouldPrecacheArt(true, { saveData: true })).toBe(false);
    expect(shouldPrecacheArt(true, { effectiveType: '2g' })).toBe(false);
  });
});
