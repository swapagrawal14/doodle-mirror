import { describe, expect, it } from 'vitest';
import { INTENSITY_KEY, parseIntensity, persistIntensity, presetFor, resolveIntensity } from '../../src/lens/intensity';

function store(initial: Record<string, string> = {}) {
  const m = new Map(Object.entries(initial));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

describe('intensity', () => {
  it('parses the three names, any case, and rejects the rest', () => {
    expect(parseIntensity('Low')).toBe('low');
    expect(parseIntensity(' medium ')).toBe('medium');
    expect(parseIntensity('STRONG')).toBe('strong');
    expect(parseIntensity('max')).toBeNull();
    expect(parseIntensity(null)).toBeNull();
  });
  it('defaults to strong', () => {
    expect(resolveIntensity('', null)).toBe('strong');
    expect(resolveIntensity('?look=bogus', store())).toBe('strong');
  });
  it('?look= wins over the stored choice, which wins over the default', () => {
    const s = store({ [INTENSITY_KEY]: 'low' });
    expect(resolveIntensity('', s)).toBe('low');
    expect(resolveIntensity('?look=medium', s)).toBe('medium');
  });
  it('persists the choice under doodle-mirror.lens.look and survives broken storage', () => {
    const s = store();
    persistIntensity('medium', s);
    expect(s.m.get('doodle-mirror.lens.look')).toBe('medium');
    const broken = {
      getItem: () => {
        throw new Error('no');
      },
      setItem: () => {
        throw new Error('no');
      },
    };
    expect(() => persistIntensity('low', broken)).not.toThrow();
    expect(resolveIntensity('', broken)).toBe('strong');
  });
  it('presetFor returns a fresh copy', () => {
    const a = presetFor('strong');
    a.inkPx = 99;
    expect(presetFor('strong').inkPx).not.toBe(99);
  });
});
