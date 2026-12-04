import { CONFIG } from '../config';
import { crossfadeWindow, distortionCurve, impulseResponse, sawtoothRamp } from './curves';
import { delayRises, presetFor, sawtoothRate, semitonesToRatio, type VoiceId } from './presets';
import { SFX_NOTES, envelopeGain, type SfxId } from './sfx-tables';

/**
 * Web Audio node wiring for the voice changer and sound effects. Needs an AudioContext, so it is not unit
 * tested (no audio device in CI); the numbers it uses come from the tested pure modules.
 *
 * Pitch shifting uses the classic dual delay line technique: two DelayNodes whose delay time sweeps a
 * sawtooth, crossfaded with a sine window half a cycle apart. It needs no AudioWorklet, no Blob URL and no
 * extra file, so it works under any CSP that allows the page itself.
 */

export interface Chain {
  output: AudioNode;
  dispose(): void;
}

function tableBuffer(ctx: BaseAudioContext, data: Float32Array): AudioBuffer {
  const b = ctx.createBuffer(1, data.length, ctx.sampleRate);
  b.copyToChannel(data as Float32Array<ArrayBuffer>, 0);
  return b;
}

function pitchShift(ctx: AudioContext, input: AudioNode, ratio: number, sources: AudioScheduledSourceNode[]): AudioNode {
  const w = CONFIG.VOICE_WINDOW_S;
  const n = CONFIG.VOICE_TABLE_SIZE;
  const ramp = tableBuffer(ctx, sawtoothRamp(n, delayRises(ratio)));
  const win = tableBuffer(ctx, crossfadeWindow(n));
  const cycle = n / ctx.sampleRate;
  const rate = sawtoothRate(ratio, w) * cycle;
  const out = ctx.createGain();
  for (const offset of [0, cycle / 2]) {
    const delay = ctx.createDelay(w + 0.05);
    delay.delayTime.value = 0;
    const depth = ctx.createGain();
    depth.gain.value = w;
    const tap = ctx.createGain();
    tap.gain.value = 0;
    for (const [buf, dest] of [
      [ramp, depth],
      [win, tap.gain],
    ] as const) {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.playbackRate.value = rate;
      src.connect(dest as AudioNode & AudioParam);
      src.start(0, offset);
      sources.push(src);
    }
    depth.connect(delay.delayTime);
    input.connect(delay);
    delay.connect(tap);
    tap.connect(out);
  }
  return out;
}

/** Builds mic -> voice effect. Off gives a plain pass-through gain. */
export function buildVoiceChain(ctx: AudioContext, input: AudioNode, voice: VoiceId): Chain {
  const preset = presetFor(voice);
  const sources: AudioScheduledSourceNode[] = [];
  const out = ctx.createGain();
  if (!preset) {
    input.connect(out);
    return { output: out, dispose: () => input.disconnect(out) };
  }
  let node: AudioNode = input;
  const ratio = semitonesToRatio(preset.pitchSemitones);
  if (ratio !== 1) node = pitchShift(ctx, node, ratio, sources);
  if (preset.distortion) {
    const shaper = ctx.createWaveShaper();
    shaper.curve = distortionCurve(preset.distortion.drive, CONFIG.VOICE_TABLE_SIZE) as Float32Array<ArrayBuffer>;
    shaper.oversample = '4x';
    const trim = ctx.createGain();
    trim.gain.value = preset.distortion.trim;
    node.connect(shaper);
    shaper.connect(trim);
    node = trim;
  }
  node.connect(out);
  if (preset.reverb) {
    const conv = ctx.createConvolver();
    const ir = impulseResponse(ctx.sampleRate, preset.reverb.seconds, preset.reverb.decay, Math.random);
    const buf = tableBuffer(ctx, ir);
    conv.buffer = buf;
    const wet = ctx.createGain();
    wet.gain.value = preset.reverb.wet;
    node.connect(conv);
    conv.connect(wet);
    wet.connect(out);
  }
  if (preset.echo) {
    const delay = ctx.createDelay(1);
    delay.delayTime.value = preset.echo.delayS;
    const feedback = ctx.createGain();
    feedback.gain.value = preset.echo.feedback;
    const wet = ctx.createGain();
    wet.gain.value = preset.echo.wet;
    node.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    wet.connect(out);
  }
  return {
    output: out,
    dispose() {
      for (const s of sources) {
        try {
          s.stop();
        } catch {
          // Already stopped.
        }
      }
      input.disconnect();
    },
  };
}

/** Plays one synthesised effect into `dest`. Short lived oscillator and noise nodes clean themselves up. */
export function playSfx(ctx: AudioContext, id: SfxId, dest: AudioNode): void {
  const t0 = ctx.currentTime + 0.01;
  for (const note of SFX_NOTES[id]) {
    const g = ctx.createGain();
    // Envelope sampled into a curve so the tested envelopeGain decides the shape.
    const steps = 16;
    const curve = new Float32Array(steps);
    for (let i = 0; i < steps; i++) curve[i] = note.gain * envelopeGain((i / (steps - 1)) * note.dur * 0.999, note.dur, 0.01);
    g.gain.setValueCurveAtTime(curve, t0 + note.start, note.dur);
    g.connect(dest);
    let src: AudioScheduledSourceNode;
    if (note.kind === 'tone') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.f0, t0 + note.start);
      osc.frequency.linearRampToValueAtTime(note.f1, t0 + note.start + note.dur);
      osc.connect(g);
      src = osc;
    } else {
      const len = Math.max(1, Math.round(ctx.sampleRate * note.dur));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const bs = ctx.createBufferSource();
      bs.buffer = buf;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(note.f0, t0 + note.start);
      lp.frequency.exponentialRampToValueAtTime(Math.max(20, note.f1), t0 + note.start + note.dur);
      bs.connect(lp);
      lp.connect(g);
      src = bs;
    }
    src.start(t0 + note.start);
    src.stop(t0 + note.start + note.dur + 0.02);
    src.onended = () => g.disconnect();
  }
}
