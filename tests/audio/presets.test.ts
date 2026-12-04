import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { VOICE_IDS, delayRises, parseVoice, presetFor, sawtoothRate, semitonesToRatio, voiceFromSearch } from '../../src/audio/presets';

describe('voice presets', () => {
  it('parses voice params', () => {
    expect(parseVoice('Vampire')).toBe('vampire');
    expect(parseVoice(' ghost ')).toBe('ghost');
    expect(parseVoice('off')).toBe('off');
    expect(parseVoice('robot')).toBeNull();
    expect(parseVoice(null)).toBeNull();
    expect(voiceFromSearch('?voice=monster&x=1')).toBe('monster');
    expect(voiceFromSearch('')).toBeNull();
  });
  it('has Off as null and a preset for each other voice', () => {
    expect(presetFor('off')).toBeNull();
    for (const id of VOICE_IDS.filter((v) => v !== 'off')) expect(presetFor(id)).not.toBeNull();
  });
  it('matches the brief: vampire down + reverb, ghost up + echo, monster deep + distortion', () => {
    const v = presetFor('vampire')!;
    const g = presetFor('ghost')!;
    const m = presetFor('monster')!;
    expect(v.pitchSemitones).toBeLessThan(0);
    expect(v.reverb).not.toBeNull();
    expect(v.echo).toBeNull();
    expect(g.pitchSemitones).toBeGreaterThan(0);
    expect(g.echo).not.toBeNull();
    expect(g.reverb).toBeNull();
    expect(m.pitchSemitones).toBeLessThan(v.pitchSemitones);
    expect(m.distortion).not.toBeNull();
  });
  it('keeps echo feedback stable', () => {
    expect(presetFor('ghost')!.echo!.feedback).toBeLessThan(1);
  });
});

describe('pitch math', () => {
  it('converts semitones to ratios', () => {
    expect(semitonesToRatio(0)).toBe(1);
    expect(semitonesToRatio(12)).toBeCloseTo(2, 10);
    expect(semitonesToRatio(-12)).toBeCloseTo(0.5, 10);
  });
  it('sets the sawtooth rate from the ratio', () => {
    expect(sawtoothRate(1, 0.1)).toBe(0);
    expect(sawtoothRate(0.5, 0.1)).toBeCloseTo(5, 10);
    expect(sawtoothRate(2, 0.1)).toBeCloseTo(10, 10);
  });
  it('rises for pitch down and falls for pitch up', () => {
    expect(delayRises(0.7)).toBe(true);
    expect(delayRises(1.3)).toBe(false);
  });
  it('uses a window that fits the configured delay', () => {
    expect(CONFIG.VOICE_WINDOW_S).toBeGreaterThan(0);
  });
});
