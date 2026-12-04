import type { VoiceId } from './presets';

/** Pure decisions about when audio may be heard or recorded. No DOM. */

/**
 * Monitoring the changed voice through the speakers would feed back into the mic, so it is only allowed
 * with a non-Off voice, the user's explicit headphones confirmation and the voice panel on.
 */
export function previewAllowed(s: { voice: VoiceId; headphones: boolean; panelOn: boolean }): boolean {
  return s.panelOn && s.headphones && s.voice !== 'off';
}

/** The recorder routes the mic through the Web Audio graph only when something changes it. Otherwise it keeps the raw mic path. */
export function recordingNeedsGraph(s: { voice: VoiceId; panelOn: boolean; sfx: boolean }): boolean {
  return (s.panelOn && s.voice !== 'off') || s.sfx;
}

/** Sound effects play only when enabled and an AudioContext made after a user gesture is running. */
export function sfxAllowed(s: { sfx: boolean; contextState: AudioContextState | null }): boolean {
  return s.sfx && s.contextState === 'running';
}
