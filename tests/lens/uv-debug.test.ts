import { describe, expect, it } from 'vitest';
import { UV_DEBUG_LABELS, parseUvDebug, uvGridLines, uvToPixel } from '../../src/lens/uv-debug';
import { CANONICAL_UV } from '../../src/lens/face-mesh-data';

describe('parseUvDebug', () => {
  it('is on only for ?uvdebug=1 style values', () => {
    expect(parseUvDebug('?uvdebug=1')).toBe(true);
    expect(parseUvDebug('?uvdebug=on')).toBe(true);
    expect(parseUvDebug('?uvdebug=0')).toBe(false);
    expect(parseUvDebug('')).toBe(false);
    expect(parseUvDebug('?paint=1')).toBe(false);
  });
});

describe('uvGridLines', () => {
  it('has a line every 0.1 from 0 to 1', () => {
    const l = uvGridLines();
    expect(l).toHaveLength(11);
    expect(l[0]).toBe(0);
    expect(l[5]).toBe(0.5);
    expect(l[10]).toBe(1);
  });
  it('maps a UV to pixels', () => {
    expect(uvToPixel(0.5, 0.25, 512)).toEqual([256, 128]);
  });
  it('labels landmarks that exist', () => {
    for (const id of UV_DEBUG_LABELS) expect(CANONICAL_UV[id * 2 + 1]).toBeGreaterThan(0);
    expect(UV_DEBUG_LABELS).toEqual(expect.arrayContaining([1, 10, 33, 152, 234, 263, 454]));
  });
});
