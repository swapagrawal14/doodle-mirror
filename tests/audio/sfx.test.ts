import { describe, expect, it } from 'vitest';
import { SFX_NOTES, envelopeGain, noteFrequency, sfxDuration, type SfxId } from '../../src/audio/sfx-tables';

const IDS: SfxId[] = ['poof', 'bats', 'sparkle'];

describe('sfx tables', () => {
  it('defines poof, bats and sparkle with valid notes', () => {
    for (const id of IDS) {
      expect(SFX_NOTES[id].length).toBeGreaterThan(0);
      for (const n of SFX_NOTES[id]) {
        expect(n.dur).toBeGreaterThan(0);
        expect(n.start).toBeGreaterThanOrEqual(0);
        expect(n.gain).toBeGreaterThan(0);
        expect(n.gain).toBeLessThanOrEqual(1);
        expect(n.f0).toBeGreaterThan(0);
        expect(n.f1).toBeGreaterThan(0);
      }
      expect(sfxDuration(id)).toBeLessThan(1);
    }
  });
  it('uses noise for poof, chirps for bats and a rising arpeggio for sparkle', () => {
    expect(SFX_NOTES.poof[0].kind).toBe('noise');
    expect(SFX_NOTES.poof[0].f1).toBeLessThan(SFX_NOTES.poof[0].f0);
    expect(SFX_NOTES.bats).toHaveLength(3);
    for (const n of SFX_NOTES.bats) expect(n.f1).toBeGreaterThan(n.f0);
    const fs = SFX_NOTES.sparkle.map((n) => n.f0);
    expect([...fs].sort((a, b) => a - b)).toEqual(fs);
    expect(SFX_NOTES.sparkle).toHaveLength(5);
  });
  it('computes the duration from the last note', () => {
    expect(sfxDuration('poof')).toBeCloseTo(0.35, 10);
    expect(sfxDuration('sparkle')).toBeCloseTo(0.24 + 0.18, 10);
  });
});

describe('envelopeGain', () => {
  it('ramps up, peaks at 1 and decays to 0', () => {
    expect(envelopeGain(0, 1, 0.1)).toBe(0);
    expect(envelopeGain(0.05, 1, 0.1)).toBeCloseTo(0.5, 10);
    expect(envelopeGain(0.1, 1, 0.1)).toBeCloseTo(1, 10);
    expect(envelopeGain(0.55, 1, 0.1)).toBeCloseTo(0.25, 10);
    expect(envelopeGain(1, 1, 0.1)).toBe(0);
  });
  it('is silent outside the note and tolerates a long attack', () => {
    expect(envelopeGain(-0.1, 1, 0.1)).toBe(0);
    expect(envelopeGain(2, 1, 0.1)).toBe(0);
    expect(envelopeGain(0.25, 0.5, 5)).toBeCloseTo(1, 10);
  });
});

describe('noteFrequency', () => {
  it('slides linearly and clamps', () => {
    const n = { kind: 'tone' as const, start: 0, dur: 1, f0: 100, f1: 200, gain: 1 };
    expect(noteFrequency(n, 0)).toBe(100);
    expect(noteFrequency(n, 0.5)).toBe(150);
    expect(noteFrequency(n, 5)).toBe(200);
  });
});
