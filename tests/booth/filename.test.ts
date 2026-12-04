import { describe, expect, it } from 'vitest';
import { boothFilename, slug } from '../../src/booth/filename';

describe('booth filename', () => {
  const when = new Date(2026, 9, 31, 20, 5, 9);
  it('builds a photo name', () => {
    expect(boothFilename('photo', 'Witch', when)).toBe('doodle-mirror-booth-witch-20261031-200509.png');
  });
  it('builds a strip name', () => {
    expect(boothFilename('strip', 'Vampire', when)).toBe('doodle-mirror-strip-vampire-20261031-200509.png');
  });
  it('slugs odd costume names', () => {
    expect(slug('  Ghost / Hood!! ')).toBe('ghost-hood');
    expect(slug('???')).toBe('doodle');
  });
});
