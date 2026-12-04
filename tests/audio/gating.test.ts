import { describe, expect, it } from 'vitest';
import { previewAllowed, recordingNeedsGraph, sfxAllowed } from '../../src/audio/gating';

describe('previewAllowed', () => {
  it('needs the panel, a voice and the headphones confirmation', () => {
    expect(previewAllowed({ voice: 'ghost', headphones: true, panelOn: true })).toBe(true);
    expect(previewAllowed({ voice: 'ghost', headphones: false, panelOn: true })).toBe(false);
    expect(previewAllowed({ voice: 'off', headphones: true, panelOn: true })).toBe(false);
    expect(previewAllowed({ voice: 'ghost', headphones: true, panelOn: false })).toBe(false);
  });
});

describe('recordingNeedsGraph', () => {
  it('is false with everything off so the raw mic path stays', () => {
    expect(recordingNeedsGraph({ voice: 'off', panelOn: false, sfx: false })).toBe(false);
    expect(recordingNeedsGraph({ voice: 'monster', panelOn: false, sfx: false })).toBe(false);
    expect(recordingNeedsGraph({ voice: 'off', panelOn: true, sfx: false })).toBe(false);
  });
  it('is true for a voice or for sfx', () => {
    expect(recordingNeedsGraph({ voice: 'monster', panelOn: true, sfx: false })).toBe(true);
    expect(recordingNeedsGraph({ voice: 'off', panelOn: false, sfx: true })).toBe(true);
  });
});

describe('sfxAllowed', () => {
  it('needs sfx on and a running context', () => {
    expect(sfxAllowed({ sfx: true, contextState: 'running' })).toBe(true);
    expect(sfxAllowed({ sfx: true, contextState: 'suspended' })).toBe(false);
    expect(sfxAllowed({ sfx: true, contextState: null })).toBe(false);
    expect(sfxAllowed({ sfx: false, contextState: 'running' })).toBe(false);
  });
});
