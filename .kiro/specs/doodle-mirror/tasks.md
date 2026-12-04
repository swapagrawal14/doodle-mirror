# Implementation Plan — Deadline sprint (Kiroween closes Dec 4, 2:00 pm PT)

Eight tasks, in order. Each one ends with `npm run lint` and `npm test` passing (the lint-and-test hook runs them) and a commit.
Scope cuts for the deadline are listed at the bottom; do not build them unless every task below is done.

- [x] 1. Scaffold, config and manifest
  - `npm create vite@latest . -- --template vanilla-ts` (keep `assets/`, `.kiro/`, README, LICENSE), strict `tsconfig.json`, folders from `structure.md`
  - ESLint flat config (typescript-eslint) + Vitest; scripts `dev`, `build`, `preview`, `lint`, `test`, `fetch-models`; serve `assets/` so `/assets/manifest.json` resolves in dev and build
  - `src/config.ts` with every tunable number (hysteresis, idle threshold, EAR and viseme thresholds, transition mode default `cut`, breathing/sway amplitudes)
  - `src/assets/manifest.ts` loader + validator with precise error strings; tests: committed manifest passes, a missing pose / missing mouth / head anchor outside the image fails clearly
  - `easeOutBack`, `easeInOutCubic`, `smoothstep`, `lerp`, EMA, seeded PRNG with tests
  - _Requirements: 4.1, 4.2, 5.2, 6.1, 7.2, 12.1, 12.2, 14.1_

- [x] 2. Models, tracker and start screen
  - `scripts/fetch-models.mjs` downloads face/hand/pose (lite) landmarkers + tasks-vision WASM into `public/` (gitignored)
  - `src/tracking/tracker.ts`: three landmarkers, GPU then CPU fallback, `VIDEO` mode, hands every 2nd frame, mirrored x, reused result object
  - Start screen: idle character, privacy line, "Start mirror"; camera only on click; denied/unavailable message; loading indicator
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 2.1, 2.2, 2.3, 2.4, 2.5_

- [x] 3. Features, pose classifier and hysteresis
  - `src/tracking/features.ts` (normalised by shoulder width, wrist-speed ring buffer, finger extension)
  - One smoothstep scoring function per pose + idle fallback; synthetic fixtures in `tests/fixtures/poses/`, each fixture scores its own pose highest
  - Hysteresis: switch margin + confirm frames, minimum hold, lost person → idle after 0.5 s; tests: jitter never flips, steady candidate switches, response within 400 ms at 30 fps
  - _Requirements: 3.1–3.10, 4.1–4.4_

- [x] 4. Stage, character renderer and transitions
  - `render/stage.ts`: 1080x1920 canvas, CSS fit, DPR aware; `AssetStore` decodes a skin to `ImageBitmap`s via the manifest
  - Draw the current pose on one shared floor line and scale; breath/sway on the whole drawing only (no puppet limbs)
  - Transition `cut` default (anticipation squash → cut → eased warp); `crossfade` kept as a config option only
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 8.3, 12.1_

- [x] 5. Eyes and lip-sync
  - `face/eyes.ts` EAR + smoothing + fallbacks; `face/visemes.ts` blendshape mapping, 2-frame hold; draw patches at the head anchor; tests for both mappings
  - Check the mouth patch covers the drawn mouth on every pose and skin (adjust manifest rects if not)
  - _Requirements: 6.1, 6.2, 6.3, 7.1, 7.2, 7.4_

- [x] 6. Costume skins and spooky background
  - Skin chips + keys 1–3; swap pose pack + face patches keeping the current pose; fog "poof"; keep old skin until the new one is decoded
  - Background plate + parallax fog, bats, candle flicker, moon glow; seeded; reduced-motion support
  - _Requirements: 8.1, 8.2, 8.4, 9.1, 9.2, 9.3_

- [x] 7. Controls, record and debug
  - Control bar (skin, Record, camera PiP), keyboard shortcuts, ARIA labels, focus styles
  - `record/recorder.ts`: `canvas.captureStream(30)` + mic audio, mime fallback, 30 s cap, countdown, download
  - `D` debug overlay: landmarks, pose scores, current pose, EAR, viseme
  - _Requirements: 10.1, 10.3, 10.4, 10.5, 13.1, 13.2, 13.3_

- [x] 8. Tune live and deploy
  - Try all 8 poses on camera with the debug overlay; tune thresholds in `config.ts` only
  - `vercel.json`; build runs `fetch-models` then `vite build`; deploy on Vercel; test the HTTPS URL on desktop and phone; add the live link to README
  - _Requirements: 4.4, 14.1, 14.2_
  - _Still to do by hand: live tuning on a camera, the Vercel deploy and phone test, and the live link in the README. The code side (vercel.json, build script) is done._

## Cut for the deadline (only if time is left)
- Haunt voice effect and mic-RMS mouth fallback (Req 7.3, 10.2, 11.x)
- `smear` transition mode
- Replacing synthetic fixtures with recorded ones (old task 19)
- Full privacy/performance audit (old task 20); keep the "no network requests" rule anyway
