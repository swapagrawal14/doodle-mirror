import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PAINT_IDS } from '../../src/lens/paint';
import {
  EXTRA_COSTUMES,
  coreItemIds,
  costumePaint,
  extraItemIds,
  isExtraCostume,
  itemsForSkin,
  parseLensManifest,
  puppetSkinFor,
} from '../../src/lens/costumes';

const root = resolve(import.meta.dirname, '../../assets');
const raw: unknown = JSON.parse(readFileSync(resolve(root, 'lens/lens.json'), 'utf8'));

describe('lens.json', () => {
  it('validates and lists the per-skin items', () => {
    const m = parseLensManifest(raw);
    expect(itemsForSkin(m, 'default').map((i) => i.id)).toEqual(['clip_tulip']);
    expect(itemsForSkin(m, 'vampire').map((i) => i.id)).toEqual(['vampire_collar', 'fangs', 'clip_bat']);
    expect(itemsForSkin(m, 'ghost').map((i) => i.id)).toEqual(['ghost_hood', 'clip_ghost']);
  });

  it('points at image files that exist, with the hood anchored on its face oval centre', () => {
    const m = parseLensManifest(raw);
    for (const item of Object.values(m.items)) expect(existsSync(resolve(root, item.file))).toBe(true);
    expect(m.items.ghost_hood.anchor).toEqual([255.4, 144.1]);
    expect(m.items.fangs.anchor).toEqual([256, 0]);
  });

  it('rejects bad data', () => {
    expect(() => parseLensManifest(null)).toThrow();
    expect(() => parseLensManifest({ items: {}, skins: {} })).toThrow(/skin default/);
    const bad = JSON.parse(JSON.stringify(raw)) as { items: Record<string, { file: string }>; skins: Record<string, string[]> };
    bad.skins.vampire.push('nope');
    expect(() => parseLensManifest(bad)).toThrow(/unknown item/);
    const bad2 = JSON.parse(JSON.stringify(raw)) as { items: Record<string, { file: string }> };
    bad2.items.fangs.file = '../secret.png';
    expect(() => parseLensManifest(bad2)).toThrow(/relative/);
    const bad3 = JSON.parse(JSON.stringify(raw)) as { items: Record<string, { faceOval?: unknown }> };
    bad3.items.ghost_hood.faceOval = { cx: 1, cy: 1, w: 0, h: 5 };
    expect(() => parseLensManifest(bad3)).toThrow(/faceOval/);
  });
});

/** Reads a PNG's width and height from its IHDR chunk. */
function pngSize(file: string): [number, number] {
  const b = readFileSync(file);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

describe('extra costumes in lens.json', () => {
  const m = parseLensManifest(raw);

  it('defines the five costumes with the briefed pieces', () => {
    expect(EXTRA_COSTUMES.map((c) => c.id)).toEqual(['witch', 'pumpkin', 'skeleton', 'mummy', 'devil']);
    expect(itemsForSkin(m, 'witch').map((i) => i.id)).toEqual(['witch_hat', 'clip_broom']);
    expect(itemsForSkin(m, 'pumpkin').map((i) => i.id)).toEqual(['pumpkin_face', 'pumpkin_stem']);
    expect(itemsForSkin(m, 'skeleton').map((i) => i.id)).toEqual(['skeleton_ribcage']);
    expect(itemsForSkin(m, 'mummy').map((i) => i.id)).toEqual(['mummy_wrap', 'mummy_bandage']);
    expect(itemsForSkin(m, 'devil').map((i) => i.id)).toEqual(['devil_horns', 'clip_tail']);
  });

  it('has every file, with the declared size and the anchor inside the image', () => {
    for (const item of Object.values(m.items)) {
      const file = resolve(root, item.file);
      expect(existsSync(file)).toBe(true);
      expect(pngSize(file)).toEqual([item.width, item.height]);
      expect(item.anchor[0]).toBeGreaterThanOrEqual(0);
      expect(item.anchor[0]).toBeLessThanOrEqual(item.width);
      expect(item.anchor[1]).toBeGreaterThanOrEqual(0);
      expect(item.anchor[1]).toBeLessThanOrEqual(item.height);
    }
  });

  it('keeps the wrap face oval inside its image', () => {
    const o = m.items.mummy_wrap.faceOval!;
    expect(o.cx - o.w / 2).toBeGreaterThan(0);
    expect(o.cx + o.w / 2).toBeLessThan(m.items.mummy_wrap.width);
    expect(o.cy - o.h / 2).toBeGreaterThan(0);
    expect(o.cy + o.h / 2).toBeLessThan(m.items.mummy_wrap.height);
  });

  it('defines every item a skin uses, and uses every item', () => {
    const used = new Set(Object.values(m.skins).flat());
    for (const id of used) expect(m.items[id]).toBeDefined();
    for (const id of Object.keys(m.items)) expect(used.has(id)).toBe(true);
  });

  it('selects paints that exist, for the right costumes', () => {
    expect(costumePaint(m, 'witch')).toBe('witch');
    expect(costumePaint(m, 'devil')).toBe('devil');
    expect(costumePaint(m, 'pumpkin')).toBe('pumpkin');
    expect(costumePaint(m, 'skeleton')).toBe('skeleton');
    expect(costumePaint(m, 'mummy')).toBeNull();
    for (const id of ['default', 'vampire', 'ghost']) expect(costumePaint(m, id)).toBeNull();
    for (const p of Object.values(m.paints)) expect(PAINT_IDS).toContain(p);
  });

  it('splits core items from extra items for lazy loading', () => {
    expect(coreItemIds(m).sort()).toEqual(['clip_bat', 'clip_ghost', 'clip_tulip', 'fangs', 'ghost_hood', 'vampire_collar']);
    expect(extraItemIds(m).sort()).toEqual(['clip_broom', 'clip_tail', 'devil_horns', 'mummy_bandage', 'mummy_wrap', 'pumpkin_face', 'pumpkin_stem', 'skeleton_ribcage', 'witch_hat']);
  });

  it('shows the default puppet skin for lens only costumes', () => {
    expect(isExtraCostume('witch')).toBe(true);
    expect(isExtraCostume('ghost')).toBe(false);
    for (const c of EXTRA_COSTUMES) expect(puppetSkinFor(c.id)).toBe('default');
    expect(puppetSkinFor('vampire')).toBe('vampire');
    expect(puppetSkinFor('ghost')).toBe('ghost');
  });

  it('rejects bad paints, widths and anchors', () => {
    const clone = (): { items: Record<string, Record<string, unknown>>; paints: Record<string, string> } => JSON.parse(JSON.stringify(raw));
    const a = clone();
    a.paints.witch = 'clown';
    expect(() => parseLensManifest(a)).toThrow(/unknown paint/);
    const b = clone();
    b.paints.nobody = 'witch';
    expect(() => parseLensManifest(b)).toThrow(/unknown costume/);
    const c = clone();
    c.items.witch_hat.widthPerFace = 0;
    expect(() => parseLensManifest(c)).toThrow(/widthPerFace/);
    const d = clone();
    d.items.witch_hat.anchor = [9999, 0];
    expect(() => parseLensManifest(d)).toThrow(/outside/);
  });
});
