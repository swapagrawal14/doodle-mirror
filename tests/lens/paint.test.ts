import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PAINT_IDS, PAINT_LABELS, clampOpacity, isPaintId, paintFile, parsePaintParam } from '../../src/lens/paint';

const assets = resolve(import.meta.dirname, '../../assets');

describe('paint ids', () => {
  it('lists the paints, keeping the original five first', () => {
    expect([...PAINT_IDS]).toEqual(['skeleton', 'vampire', 'ghost', 'pumpkin', 'sugar-skull', 'witch', 'devil']);
    for (const id of PAINT_IDS) expect(PAINT_LABELS[id]).toBeTruthy();
  });

  it('recognises ids only', () => {
    expect(isPaintId('ghost')).toBe(true);
    expect(isPaintId('clown')).toBe(false);
    expect(isPaintId(3)).toBe(false);
  });

  it('parses ?paint= values', () => {
    expect(parsePaintParam('?paint=pumpkin')).toBe('pumpkin');
    expect(parsePaintParam('?paint=1')).toBeNull();
    expect(parsePaintParam('')).toBeNull();
  });
});

describe('paint assets', () => {
  it('has a PNG per id, listed in paint.json', () => {
    const manifest = JSON.parse(readFileSync(resolve(assets, 'lens/paint/paint.json'), 'utf8')) as {
      paints: Record<string, { file: string; size: number[] }>;
    };
    expect(Object.keys(manifest.paints).sort()).toEqual([...PAINT_IDS].sort());
    for (const id of PAINT_IDS) {
      expect(paintFile(id)).toBe(manifest.paints[id].file);
      expect(existsSync(resolve(assets, paintFile(id)))).toBe(true);
    }
  });
});

describe('clampOpacity', () => {
  it('clamps to 0..1 and ignores non-finite input', () => {
    expect(clampOpacity(-1, 0.5)).toBe(0);
    expect(clampOpacity(2, 0.5)).toBe(1);
    expect(clampOpacity(0.3, 0.5)).toBe(0.3);
    expect(clampOpacity(NaN, 0.5)).toBe(0.5);
  });
});
