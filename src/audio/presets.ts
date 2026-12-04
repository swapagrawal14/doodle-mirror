import { CONFIG } from '../config';

/** Pure voice preset tables and pitch math. No DOM, no Web Audio. */

export type VoiceId = 'off' | 'vampire' | 'ghost' | 'monster';
export const VOICE_IDS: readonly VoiceId[] = ['off', 'vampire', 'ghost', 'monster'];

export interface VoicePreset {
  pitchSemitones: number;
  reverb: { seconds: number; decay: number; wet: number } | null;
  echo: { delayS: number; feedback: number; wet: number } | null;
  distortion: { drive: number; trim: number } | null;
}

/** Parses "?voice=ghost" style values. Unknown or missing gives null. */
export function parseVoice(raw: string | null | undefined): VoiceId | null {
  if (raw === null || raw === undefined) return null;
  const v = raw.trim().toLowerCase();
  return (VOICE_IDS as readonly string[]).includes(v) ? (v as VoiceId) : null;
}

export function voiceFromSearch(search: string): VoiceId | null {
  return parseVoice(new URLSearchParams(search).get('voice'));
}

/** The preset for a voice, or null for Off. */
export function presetFor(id: VoiceId): VoicePreset | null {
  return id === 'off' ? null : CONFIG.VOICE_PRESETS[id];
}

/** Playback rate ratio for a pitch change in semitones (12 per octave). */
export function semitonesToRatio(semitones: number): number {
  return Math.pow(2, semitones / 12);
}

/**
 * Cycles per second of the delay sawtooth that shifts pitch by `ratio`. A delay that moves at speed s
 * (seconds of delay per second) changes pitch by 1 - s, and a ramp of height `windowS` at rate f moves at
 * f * windowS, so f = |1 - ratio| / windowS.
 */
export function sawtoothRate(ratio: number, windowS: number): number {
  return Math.abs(1 - ratio) / windowS;
}

/** True when the delay must grow over each cycle (pitch down), false when it shrinks (pitch up). */
export function delayRises(ratio: number): boolean {
  return ratio < 1;
}
