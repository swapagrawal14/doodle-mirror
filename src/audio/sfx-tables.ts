/** Pure sound effect definitions: note tables and envelope math. No DOM, no audio files. */

export type SfxId = 'poof' | 'bats' | 'sparkle';

export interface SfxNote {
  kind: 'tone' | 'noise';
  /** Seconds after the effect starts. */
  start: number;
  dur: number;
  /** Tone start and end frequency (Hz), or the lowpass start and end for noise. */
  f0: number;
  f1: number;
  gain: number;
}

const MAJOR_PENTATONIC_HZ = [1318.5, 1568, 1760, 2093, 2637];

/** Notes for each effect. */
export const SFX_NOTES: Record<SfxId, readonly SfxNote[]> = {
  // A soft noise puff with a falling filter.
  poof: [{ kind: 'noise', start: 0, dur: 0.35, f0: 2400, f1: 200, gain: 0.8 }],
  // Three quick squeaks, each a high chirp up then down.
  bats: [0, 0.09, 0.2].map((start, i) => ({ kind: 'tone' as const, start, dur: 0.07, f0: 3200 + i * 300, f1: 5200 + i * 300, gain: 0.25 })),
  // A rising twinkle arpeggio.
  sparkle: MAJOR_PENTATONIC_HZ.map((f, i) => ({ kind: 'tone' as const, start: i * 0.06, dur: 0.18, f0: f, f1: f, gain: 0.3 })),
};

/** Total length in seconds, with the tail. */
export function sfxDuration(id: SfxId): number {
  return Math.max(...SFX_NOTES[id].map((n) => n.start + n.dur));
}

/** Attack then exponential-feeling decay: linear attack to 1 over `attack` s, then falls to 0 at `dur`. t outside [0, dur] gives 0. */
export function envelopeGain(t: number, dur: number, attack: number): number {
  if (t < 0 || t >= dur) return 0;
  const a = Math.min(attack, dur / 2);
  if (t < a) return t / a;
  const r = (t - a) / (dur - a);
  return (1 - r) * (1 - r);
}

/** Frequency at time t of a note, linear from f0 to f1 over its duration. */
export function noteFrequency(note: SfxNote, t: number): number {
  const r = Math.min(1, Math.max(0, t / note.dur));
  return note.f0 + (note.f1 - note.f0) * r;
}
