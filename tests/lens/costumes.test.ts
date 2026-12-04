import { readFileSync } from 'node:fs';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { itemsForSkin, parseLensManifest } from '../../src/lens/costumes';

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
