import { describe, expect, it } from 'vitest';
import { flagFromSearch, parseFlagValue, persistFlag, resolveFlag, type FlagStorage } from '../../src/util/flags';

function memory(): FlagStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

describe('flags', () => {
  it('parses on and off spellings', () => {
    expect(parseFlagValue('1')).toBe(true);
    expect(parseFlagValue('ON')).toBe(true);
    expect(parseFlagValue('0')).toBe(false);
    expect(parseFlagValue('false')).toBe(false);
    expect(parseFlagValue('maybe')).toBeNull();
    expect(parseFlagValue(null)).toBeNull();
  });
  it('reads from a query string', () => {
    expect(flagFromSearch('?air=1&x=0', 'air')).toBe(true);
    expect(flagFromSearch('?x=0', 'air')).toBeNull();
  });
  it('URL beats storage, storage beats the default', () => {
    const st = memory();
    expect(resolveFlag('air', '', st, false)).toBe(false);
    persistFlag('air', true, st);
    expect(resolveFlag('air', '', st, false)).toBe(true);
    expect(resolveFlag('air', '?air=0', st, false)).toBe(false);
  });
  it('survives broken storage', () => {
    const bad: FlagStorage = {
      getItem: () => {
        throw new Error('no');
      },
      setItem: () => {
        throw new Error('no');
      },
    };
    expect(() => persistFlag('air', true, bad)).not.toThrow();
    expect(resolveFlag('air', '', bad, true)).toBe(true);
    expect(resolveFlag('air', '', null, false)).toBe(false);
  });
});
