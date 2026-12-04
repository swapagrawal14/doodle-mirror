import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';

describe('booth config', () => {
  it('uses the exact caption with a middle dot', () => {
    expect(CONFIG.BOOTH_CAPTION).toBe('Doodle Mirror \u00b7 Kiroween 2026');
    expect(CONFIG.BOOTH_CAPTION).not.toContain('\u2014');
  });
  it('bursts 4 shots after a 3 second countdown', () => {
    expect(CONFIG.BOOTH_BURST_SHOTS).toBe(4);
    expect(CONFIG.BOOTH_COUNTDOWN_S).toBe(3);
  });
});
