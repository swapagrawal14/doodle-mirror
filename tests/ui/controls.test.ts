import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Manifest } from '../../src/assets/manifest';
import { skinForKey, skinsInOrder } from '../../src/ui/controls';

const manifest = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../assets/manifest.json'), 'utf8')) as Manifest;

describe('skin shortcuts', () => {
  const skins = skinsInOrder(manifest);
  it('lists the manifest skins in order', () => {
    expect(skins).toEqual(['default', 'vampire', 'ghost']);
  });
  it('maps keys 1 to 3 to skins and ignores others', () => {
    expect(skinForKey('1', skins)).toBe('default');
    expect(skinForKey('2', skins)).toBe('vampire');
    expect(skinForKey('3', skins)).toBe('ghost');
    expect(skinForKey('4', skins)).toBeNull();
    expect(skinForKey('0', skins)).toBeNull();
    expect(skinForKey('a', skins)).toBeNull();
  });
});
