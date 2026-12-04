import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { manifestFiles, validateManifest, type Manifest } from '../../src/assets/manifest';

const root = resolve(import.meta.dirname, '../..');
const raw = (): unknown => JSON.parse(readFileSync(resolve(root, 'assets/manifest.json'), 'utf8'));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const clone = (): any => structuredClone(raw());

describe('manifest validator', () => {
  it('accepts the committed manifest and every referenced file exists', () => {
    const result = validateManifest(raw());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    for (const f of manifestFiles(result.manifest as Manifest)) {
      expect(existsSync(resolve(root, 'assets', f)), f).toBe(true);
    }
  });

  it('fails clearly when a pose is missing', () => {
    const m = clone();
    delete m.skins.vampire.poses.dab;
    const r = validateManifest(m);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toContain('skins.vampire.poses.dab is missing');
  });

  it('fails clearly when a mouth patch is missing', () => {
    const m = clone();
    delete m.skins.ghost.face.mouths.laugh;
    const r = validateManifest(m);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toContain('skins.ghost.face.mouths.laugh is missing');
  });

  it('fails clearly when a head anchor is outside the image', () => {
    const m = clone();
    m.skins.default.poses.wave.head.x = 5000;
    const r = validateManifest(m);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors).toContain('skins.default.poses.wave.head anchor is outside the 1024x1536 image');
    }
  });

  it('fails on bad face mode, head size and rect', () => {
    const m = clone();
    m.skins.default.poses.idle.face = 'bogus';
    m.skins.default.poses.point.head.size = 0;
    m.skins.default.face.eyes.open.rect.w = 0;
    const r = validateManifest(m);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors).toContain('skins.default.poses.idle.face must be one of full, eyes-only, mouth-only, none');
      expect(r.errors).toContain('skins.default.poses.point.head.size must be > 0');
      expect(r.errors).toContain('skins.default.face.eyes.open.rect.w must be > 0');
    }
  });

  it('rejects non-objects', () => {
    expect(validateManifest(null)).toEqual({ ok: false, errors: ['manifest must be an object'] });
  });
});

describe('manifest background glow spots', () => {
  it('accepts the committed moon and candles', () => {
    const m = clone();
    expect(m.background.moon.r).toBeGreaterThan(0);
    expect(m.background.candles.length).toBeGreaterThan(0);
  });
  it('rejects a bad moon and a bad candle', () => {
    const m = clone();
    m.background.moon = { x: 1, y: 2 };
    m.background.candles[1] = { x: 1, y: 2, r: 0 };
    const r = validateManifest(m);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors).toContain('background.moon must have numeric x, y and r > 0');
      expect(r.errors).toContain('background.candles[1] must have numeric x, y and r > 0');
    }
  });
});
