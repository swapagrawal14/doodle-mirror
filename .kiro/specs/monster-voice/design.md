# Monster voice and sound fx: design

## Modules (`src/audio`)

- `presets.ts` (pure): voice ids, `?voice=` parsing, preset lookup, `semitonesToRatio`, `sawtoothRate`, `delayRises`.
- `curves.ts` (pure): distortion curve (tanh soft clip), reverb impulse response, sawtooth ramp and crossfade window tables.
- `sfx-tables.ts` (pure): note tables for poof, bats, sparkle, `envelopeGain`, `noteFrequency`.
- `gating.ts` (pure): `previewAllowed`, `recordingNeedsGraph`, `sfxAllowed`.
- `voice-graph.ts`: Web Audio wiring (not unit tested, no audio device in CI).
- `voice-engine.ts`: owns the AudioContext, mic source, live chain and sfx bus.
- `ui/voice-controls.ts`: toggle, voice chips, headphones toggle, Sound fx chip.

Presets and tunables live in `src/config.ts` (`VOICE_*`, `SFX_GAIN`).

## Pitch shifter choice

Dual delay line (two `DelayNode`s whose delay time is swept by looping sawtooth buffers, crossfaded by an equal power sine window half a cycle apart). An AudioWorklet from a Blob URL was considered. It would give better quality, but it needs `worklet-src`/`script-src blob:` under a strict CSP. `vercel.json` sets no CSP today, but the delay line needs no script loading at all, so it works under a strict `default-src 'self'` and `connect-src 'self'` too. Latency is about `VOICE_WINDOW_S` (0.1 s) and the quality is "voice changer", which suits the toy.

For pitch ratio r the ramp has height W (the window) and rate f = |1 - r| / W. A rising delay lowers the pitch, a falling delay raises it.

## Graph

mic -> voice chain -> recording destination (while recording) and -> speakers (only if `previewAllowed`).
sfx bus -> speakers, and -> recording destination while recording (decision: effects you hear are in the clip, so the clip matches the screen).

## Recorder

`Recorder.audioRouter` (optional). If `wants()` is false the original code runs unchanged. Otherwise `attach(mic)` returns the stream to mux and `detach()` runs at stop and stops the mic tracks.

## Gating

The AudioContext is created in click or key handlers, or on the first pointer or key event when `?sfx=1` is on load. `playSfx` is a no-op unless sfx is on and the context state is `running`. Preview opens its own mic only while the panel is on, a voice is chosen and headphones are confirmed.
