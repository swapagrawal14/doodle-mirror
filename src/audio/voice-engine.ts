import { CONFIG } from '../config';
import { previewAllowed, recordingNeedsGraph, sfxAllowed } from './gating';
import type { VoiceId } from './presets';
import type { SfxId } from './sfx-tables';
import { buildVoiceChain, playSfx, type Chain } from './voice-graph';

/**
 * Owns the AudioContext, the live voice chain and the sound effects.
 *
 * Graph: mic -> voice chain -> (recording destination) and, only with headphones confirmed, -> speakers.
 * SFX bus -> speakers, and -> recording destination while recording.
 * The context is created only inside a user gesture handler (ensureContext).
 */
export class VoiceEngine {
  voice: VoiceId = 'off';
  panelOn = false;
  headphones = false;
  sfx = false;
  private ctx: AudioContext | null = null;
  private sfxBus: GainNode | null = null;
  private recDest: MediaStreamAudioDestinationNode | null = null;
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private chain: Chain | null = null;
  private recording = false;
  private previewing = false;

  static isSupported(): boolean {
    return typeof AudioContext !== 'undefined';
  }

  /** Call from a click or key handler. Creates the context on first use and resumes it if suspended. */
  ensureContext(): AudioContext | null {
    if (!VoiceEngine.isSupported()) return null;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = CONFIG.SFX_GAIN;
      this.sfxBus.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  /** Whether the recorder should route the mic through this engine. Off means the recorder keeps its raw mic path. */
  wantsRecording(): boolean {
    return recordingNeedsGraph({ voice: this.voice, panelOn: this.panelOn, sfx: this.sfx });
  }

  /** Returns the audio to record (processed mic plus sfx). Falls back to null when no context is available. */
  attachRecording(mic: MediaStream | null): MediaStream | null {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return mic;
    this.stopPreviewMic();
    this.recording = true;
    this.recDest = ctx.createMediaStreamDestination();
    this.sfxBus.connect(this.recDest);
    if (mic) this.useMic(ctx, mic);
    this.route();
    return this.recDest.stream;
  }

  detachRecording(): void {
    this.recording = false;
    if (this.recDest && this.sfxBus) this.sfxBus.disconnect(this.recDest);
    this.recDest?.disconnect();
    this.recDest = null;
    this.dropChain();
    this.micStream?.getTracks().forEach((t) => t.stop());
    this.micStream = null;
    this.update();
  }

  /** Re-evaluates preview after any state change. Opens the mic for monitoring only when allowed. */
  update(): void {
    const want = previewAllowed({ voice: this.voice, headphones: this.headphones, panelOn: this.panelOn });
    if (this.recording) {
      this.route();
      return;
    }
    if (want && !this.previewing) void this.startPreview();
    else if (!want && this.previewing) this.stopPreviewMic();
    else if (want) this.route();
  }

  play(id: SfxId): void {
    if (!this.ctx || !this.sfxBus) return;
    if (!sfxAllowed({ sfx: this.sfx, contextState: this.ctx.state })) return;
    playSfx(this.ctx, id, this.sfxBus);
  }

  private async startPreview(): Promise<void> {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.previewing = true;
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      // State may have changed while the permission prompt was open.
      if (!this.previewing || this.recording) {
        mic.getTracks().forEach((t) => t.stop());
        return;
      }
      this.useMic(ctx, mic);
      this.route();
    } catch (err) {
      console.warn('Voice preview needs the microphone', err);
      this.previewing = false;
    }
  }

  private stopPreviewMic(): void {
    this.previewing = false;
    if (this.recording) return;
    this.dropChain();
    this.micStream?.getTracks().forEach((t) => t.stop());
    this.micStream = null;
  }

  private useMic(ctx: AudioContext, mic: MediaStream): void {
    this.micStream = mic;
    this.micSource = ctx.createMediaStreamSource(mic);
  }

  private dropChain(): void {
    this.chain?.output.disconnect();
    this.chain?.dispose();
    this.chain = null;
    this.micSource?.disconnect();
    this.micSource = null;
  }

  /** Rebuilds the chain for the current voice and connects it to the recording and, if allowed, the speakers. */
  private route(): void {
    const ctx = this.ctx;
    if (!ctx || !this.micStream) return;
    this.chain?.output.disconnect();
    this.chain?.dispose();
    this.micSource?.disconnect();
    this.micSource = ctx.createMediaStreamSource(this.micStream);
    this.chain = buildVoiceChain(ctx, this.micSource, this.panelOn ? this.voice : 'off');
    if (this.recDest) this.chain.output.connect(this.recDest);
    if (previewAllowed({ voice: this.voice, headphones: this.headphones, panelOn: this.panelOn })) this.chain.output.connect(ctx.destination);
  }
}
