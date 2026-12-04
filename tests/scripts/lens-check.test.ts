import { describe, expect, it } from 'vitest';
import { checkLens, pngSizeFromBuffer } from '../../scripts/lib/lens-check.mjs';

const sizes: Record<string, [number, number]> = { 'lens/a.png': [100, 50], 'lens/paint/ghost.png': [10, 10] };
const io = { pngSize: (f: string) => sizes[f] ?? null, paintFile: (p: string) => `lens/paint/${p}.png` };
const good = {
  items: {
    a: { file: 'lens/a.png', size: [100, 50], anchor: [50, 0] },
    oval: { file: 'lens/a.png', size: [100, 50], faceOval: { cx: 50, cy: 25, w: 40, h: 40 } },
  },
  skins: { ghost: ['a'] },
  paints: { ghost: 'ghost' },
};

describe('checkLens', () => {
  it('accepts a consistent lens.json', () => {
    expect(checkLens(good, io)).toEqual([]);
  });
  it('reports a missing file', () => {
    const l = { ...good, items: { a: { ...good.items.a, file: 'lens/none.png' } } };
    expect(checkLens(l, io)[0]).toMatch(/missing/);
  });
  it('reports a size that differs from the PNG header', () => {
    const l = { ...good, items: { a: { ...good.items.a, size: [99, 50] } } };
    expect(checkLens(l, io).join()).toMatch(/does not match/);
  });
  it('reports an anchor outside the image', () => {
    const l = { ...good, items: { a: { ...good.items.a, anchor: [101, 0] } } };
    expect(checkLens(l, io).join()).toMatch(/anchor/);
  });
  it('reports a face oval outside the image', () => {
    const l = { ...good, items: { oval: { ...good.items.oval, faceOval: { cx: 50, cy: 25, w: 40, h: 80 } } } };
    expect(checkLens(l, io).join()).toMatch(/faceOval/);
  });
  it('reports skins that reference undefined items', () => {
    expect(checkLens({ ...good, skins: { ghost: ['nope'] } }, io).join()).toMatch(/undefined item "nope"/);
  });
  it('reports a missing paint file', () => {
    expect(checkLens({ ...good, paints: { ghost: 'zzz' } }, io).join()).toMatch(/no PNG/);
  });
});

describe('pngSizeFromBuffer', () => {
  it('reads the IHDR size and rejects non PNG data', () => {
    const b = Buffer.alloc(24);
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].forEach((v, i) => b.writeUInt8(v, i));
    b.writeUInt32BE(320, 16);
    b.writeUInt32BE(200, 20);
    expect(pngSizeFromBuffer(b)).toEqual([320, 200]);
    expect(pngSizeFromBuffer(Buffer.alloc(24))).toBeNull();
  });
});
