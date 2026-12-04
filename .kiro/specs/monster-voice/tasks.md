# Monster voice and sound fx: tasks

- [x] 1. `VOICE_*` and `SFX_GAIN` tunables in `src/config.ts`.
- [x] 2. Pure `presets`, `curves`, `sfx-tables`, `gating` with tests.
- [x] 3. `voice-graph.ts`, `voice-engine.ts`, `ui/voice-controls.ts`, `Recorder.audioRouter`, `?voice=` and `?sfx=` flags, sfx hooks in `main.ts`.
- [x] 4. README and steering updated.
- [ ] 5. Device check (untested here, no audio device): the three voices sound right, no feedback with headphones on, clip has the processed voice and sfx, mic released after stopping, sfx start after the first gesture, Safari AudioContext, then consider default on.
