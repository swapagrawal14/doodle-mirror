# Doodle Mirror 🎃

**Your hand-drawn doodle twin, in costume, mirroring you live in the browser.**

Kiroween 2026 entry · Costume Contest · by Swapnil Agrawal

Stand in front of your webcam. A hand-drawn doodle character copies your pose, blinks when you blink and moves her mouth when you talk. Switch costumes between doodle, vampire and ghost, then record a 9:16 clip with your voice (or a haunted version of it) and post it.

> Live demo: [https://swapagrawal14.github.io/doodle-mirror/](https://swapagrawal14.github.io/doodle-mirror/)

## Why it's different
Most webcam avatars are puppets: stretchy limbs and visible joints that wobble with every tracking glitch. Doodle Mirror animates **pose first**, the way hand-drawn cartoons are made. Every frame is a complete drawing. Your body only *chooses* which drawing to show (idle, wave, point, thumbs up, hands up, open arms, facepalm, dab), and a calm state machine switches between them with a little squash-and-settle. Eyes and mouth are drawn patches on top, so the doodle still blinks and lip-syncs live.

## Privacy
- **Everything runs on your device.** Face, hand and pose tracking use MediaPipe Tasks Vision in the browser (WebAssembly/WebGL).
- Video, audio and recordings never leave your computer. There is no server, no analytics and no account.
- Model files are served from this site itself; the app makes no third-party requests.
- Clips are saved only when you click download.

## How it works
1. **Track:** MediaPipe Face, Hand and Pose Landmarkers read the webcam frame.
2. **Understand:** landmarks become normalised features (arm angles, wrist height, finger states).
3. **Choose a pose:** a scorer rates all 8 drawn poses; hysteresis and a minimum hold stop flicker.
4. **Draw:** the chosen drawing lands on the beat with an eased squash-and-settle, plus breathing and sway on the whole drawing.
5. **Face:** eye-aspect ratio picks open/half/closed eyes; face blendshapes pick the mouth (A, E, O, M, smile, laugh).
6. **Costume:** each skin is a full pose pack plus face patches, described in `assets/manifest.json`.
7. **Scene and clip:** fog, bats, candle flicker and moon over a haunted background; MediaRecorder captures the 1080x1920 stage with mic audio, optionally through a WebAudio "haunt" voice.

Stack: Vite, TypeScript, Canvas2D, MediaPipe Tasks Vision, WebAudio, MediaRecorder. Static deploy on Vercel.

## Run it
Needs Node 20+ (tested on Node 22) and a webcam. The browser asks for camera access only after you press **Start mirror**.

```bash
npm install
npm run fetch-models   # downloads the MediaPipe models into public/models and copies the WASM into public/wasm
npm run dev            # Vite dev server, usually http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server (serves `assets/`, `public/models`, `public/wasm`) |
| `npm run build` | `fetch-models`, a strict type check, then `vite build` into `dist/` |
| `npm run preview` | Serves the built `dist/` |
| `npm run lint` | ESLint (typescript-eslint, flat config) |
| `npm test` | Vitest unit tests (manifest, classifier, hysteresis, eyes, visemes, transitions, recorder helpers) |

Controls: keys `1` `2` `3` switch costume, `R` records (30 s max, 1080x1920 WebM or MP4 with mic audio), `C` shows the camera picture-in-picture, `D` shows the debug overlay (landmarks, pose scores, EAR, viseme).

Deploy: `vercel.json` is set up for a static Vercel deploy (`npm run build`, output `dist/`). It also sends a `connect-src 'self'` Content-Security-Policy, so the browser blocks any request that is not to this site.

## Art
All character art is Swapnil's doodle character (bold black outlines, big round eyes, pink tulip, hot pink + sunny yellow). Poses and face patches live in `assets/skins/<skin>/`, all on one canvas size and floor line.

| Skin | Poses | Eye patches | Mouth patches |
|---|---|---|---|
| Doodle Swapnil (default) | 8 | open, half, closed | A, E, O, M, smile, laugh |
| Vampire | 8 | open, half, closed | A, E, O, M, smile, laugh (with fangs) |
| Ghost | 8 | open, half, closed | A, E, O, M, smile, laugh |

The art was prepared before the build (AI-assisted drawings of Swapnil's own doodle character from her brand references, keyed, normalised to one floor line and scale, face patches cut from one neutral head per skin). The app code is written in Kiro from the spec.

## Built with Kiro
- **Spec-driven:** `.kiro/specs/doodle-mirror/` (requirements, design, tasks) was the plan. Kiro implemented its 8 tasks in order, one commit per task, ticking the box in `tasks.md` as each finished. The items under "Cut for the deadline" (haunt voice, mic mouth fallback, smear transition) were left out on purpose.
- **Steering:** `product.md`, `tech.md`, `structure.md` and `animation.md` set the rules the code follows: one complete pose drawing at a time (no limb rotation, no puppet joints), art read only through `assets/manifest.json`, everything on device, every tunable number in `src/config.ts`.
- **Hooks:** `.kiro/hooks/lint-and-test.json` runs lint and tests after each task; `.kiro/hooks/validate-manifest.json` re-checks the asset manifest when it changes. The manifest validator in `src/assets/manifest.ts` is covered by tests.
- **Fixtures instead of guessing:** the pose classifier is tested with synthetic landmark fixtures in `tests/fixtures/poses/`, one per pose, and each must score its own pose highest.

## License
MIT © 2026 Swapnil Agrawal. See [LICENSE](LICENSE).
