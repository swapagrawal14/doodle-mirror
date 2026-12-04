<p align="center">
  <img src="docs/banner.png" alt="Doodle Mirror: a Halloween costume lens in your browser" width="100%">
</p>

<p align="center">
  <a href="https://swapagrawal14.github.io/doodle-mirror/?costumes=1&paint=1&fx=1&sfx=1&booth=1&runway=1"><b>🎃 Try it live (all costumes on)</b></a> ·
  <a href="https://swapagrawal14.github.io/doodle-mirror/">Plain version</a> ·
  <a href="#built-with-kiro">Built with Kiro</a>
</p>

<p align="center">
  <img alt="Kiroween 2026" src="https://img.shields.io/badge/Kiroween-2026-ff7a1a">
  <img alt="Category" src="https://img.shields.io/badge/category-Costume%20Contest-b48cff">
  <img alt="Runs on device" src="https://img.shields.io/badge/runs-on%20device-3ddc84">
  <img alt="Built with Kiro" src="https://img.shields.io/badge/built%20with-Kiro-ffd23f">
  <img alt="MIT" src="https://img.shields.io/badge/license-MIT-lightgrey">
</p>

# Doodle Mirror 🎃

**A Halloween costume lens that runs in your phone's browser.** Open the link, allow the camera, and hand-drawn doodle costumes lock onto your face: devil horns, a witch hat, a pumpkin head, a ghost hood, a skeleton with a ribcage and a haunted night behind you. No app, no account, no upload.

Kiroween 2026 entry · Costume Contest · by Swapnil Agrawal

<p align="center">
  <img src="docs/demo.gif" alt="Doodle Mirror switching costumes live" width="300">
</p>

## Costumes

<p align="center"><img src="docs/costumes.jpg" alt="Devil, Witch, Pumpkin, Ghost and Skeleton costumes" width="100%"></p>

| Costume | What you get |
|---|---|
| Doodle Swapnil | Tulip hair clip, the artist's own doodle look |
| Vampire | Collar, bat clip, fangs that show when you talk |
| Ghost | Hood that follows your face, ghost clip |
| Witch | Pointy hat, broom clip, green face paint |
| Pumpkin | Stem and carved pumpkin face paint |
| Skeleton | Bone collar, ribcage on your body, skull paint, haunted background |
| Mummy | Wraps that follow your face, forehead bandage |
| Devil | Horns, tail clip, red face paint |

## How to use it
1. Open the [live link](https://swapagrawal14.github.io/doodle-mirror/?costumes=1&paint=1&fx=1&sfx=1&booth=1&runway=1) on your phone (Chrome on Android works best) and tap **Start mirror**.
2. Swipe the costume bar at the bottom and tap a costume.
3. Tap **More** for face paint (sugar skull, skeleton, witch green and more), spooky effects, monster voice, the photo booth and **Runway**, a 30 second show of every costume.
4. Tap **Record** to save a clip with your voice.

## Features and controls
<!-- features:start -->
- **Air Doodle** (`.kiro/specs/air-doodle/`): Draw in the air with your index finger on top of the Doodle Lens output, Snapchat-lens style.
- **Extra costumes** (`.kiro/specs/costumes/`): Five more Doodle Lens costumes: witch, pumpkin, skeleton, mummy, devil.
- **Doodle Mirror** (`.kiro/specs/doodle-mirror/`): Doodle Mirror is a client-side web app in which Swapnil Agrawal's hand-drawn doodle character mirrors the person in front of the webcam.
- **Face paint** (`.kiro/specs/face-paint/`): Paint a texture onto the tracked face in Doodle Lens mode, under the costume accessories and over the doodle shader.
- **Judge friendly modes** (`.kiro/specs/judge-modes/`): Runway mode. A 30 second auto show cycles every costume (default, vampire, ghost, witch, pumpkin, skeleton, mummy, devil) in equal slots.
- **Kiro showcase** (`.kiro/specs/kiro-showcase/`): Show how the app was built with Kiro: hooks, checks, a generated README feature list and an honest usage log.
- **Lens polish v3** (`.kiro/specs/lens-polish-v3/`): Doodle Lens keeps real eyes and mouths and fixes five visible rough edges found in review of the lens quality pass.
- **Lens quality** (`.kiro/specs/lens-quality/`): Doodle Lens looks like a bold cartoon filter and runs smoothly on a mid-range Android phone in Chrome.
- **Monster voice and sound fx** (`.kiro/specs/monster-voice/`): Voices. Recordings can use Off, Vampire (pitch down, slight reverb), Ghost (pitch up, echo) or Monster (deep, distortion).
- **Photo booth** (`.kiro/specs/photo-booth/`): A framed photo of the Doodle Lens output.
- **Polish and robustness** (`.kiro/specs/polish/`): PWA. The app has a web manifest (name, theme colours, 192, 512 and maskable icons) and a service worker so it opens offline after one visit.
- **Snap quality** (`.kiro/specs/snap-quality/`): Doodle Lens looks like a clean, real camera picture by default, with costumes that sit on the face and body like a Snapchat lens.
- **Expression and gesture triggers** (`.kiro/specs/triggers/`): Spooky effects in Doodle Lens fired by the face and hands.
<!-- features:end -->

All features after the base lens are **off by default**. Turn them on with their button or the URL param. A `?flag=0` forces it off, `?flag=1` forces it on, and the button state is remembered in localStorage.

| Flag or key | What it does |
|---|---|
| `?air=1` | Air doodle: pinch to draw in the air, fist for 1 s clears |
| `?paint=1` or `?paint=<id>` | Face paint (skeleton, vampire, ghost, pumpkin, sugar-skull, witch, devil) |
| `?uvdebug=1` | Dev page: draws a UV grid (lines every 0.1, landmark ids 1, 10, 33, 152, 234, 263, 454) on the face mesh instead of the paint. Needs lens mode. Never stored |
| `?costumes=1` | More costumes: witch, pumpkin, skeleton, mummy, devil |
| `?fx=1` | Spooky fx: blink bats, breath puff, brow bounce, smile sparkles, wave to switch costume |
| `?booth=1` | Photo booth: shutter, burst x4, save, share |
| `?voice=vampire`, `ghost`, `monster` (`?voice=off`) | Monster voice in recordings |
| `?sfx=1` | Synthesised sound fx (poof, bats, sparkle) |
| `?runway=1` | 30 second auto runway show of every costume |
| `?src=<url>` | Run a same-origin video file instead of the camera |
| `?onboarding=0` | Skip the first-run cards |
| `?lowpower=1` | Low power mode: cut-out and face paint update every 2nd frame |
| `?look=clean`, `low`, `medium`, `strong` | Doodle Lens look (default `clean`: real camera pixels, no ink. Low, Medium and Strong are the optional cartoon looks. Also remembered in localStorage and set by the Look buttons) |
| `?head3d=0` | Dev switch: force the Canvas2D head occluder instead of the WebGL2 depth pass for hats, hood, horns and stem (default on, URL only, never stored). Use it to tell whether a wrong hat comes from the unverified 3D pass |
| `?debug=1` | Small fps badge top right: render fps, detect fps, resolution scale, output size, delegate, current look, colour grade id and which models are scheduled (face, seg, pose, hand) |
| keys `1` `2` `3` | Switch costume (default, vampire, ghost) |
| `P` | Toggle Puppet mode |
| `R` | Record (30 s max) |
| `C` | Camera picture-in-picture |
| `D` | Debug panel |
| `B` | Photo booth shutter (booth on) |
| any key or tap | Stops the runway show |

<details>
<summary><b>Device test notes</b> (what was built in a sandbox without a phone)</summary>

### Device test notes
Everything below was built and unit tested in a sandbox without a camera, microphone or phone. The unit tests cover the pure logic only.

- Snap quality pass (`.kiro/specs/snap-quality/`), all unit tested as pure logic only, none seen on a device:
  - Skin smoothing on real skin (strength `CLEAN_SKIN_SMOOTH`, whether eyes, brows and lips stay sharp).
  - The per-costume LUT colours and the bloom and vignette amounts.
  - Face paint soft light blend on real faces, and the UV mapping seen through `?uvdebug=1`.
  - 3D head accessories: the WebGL2 depth pass (`render/head-3d.ts`, maths in `lens/head-3d-math.ts`) has never run on a GPU or a camera. Untested on device: the matrix axis signs and mirror handling (`axesFromMatrix`), the landmark z scale (`HEAD3D_Z_SCALE`), the cranium ring size and depth (`HEAD3D_RING_*`), the depth bias per kind (`HEAD3D_BIAS*`, hoods cover the face), sprite texture upload and premultiplied alpha, and the context loss fallback. The depth comparison, the quad placement and the landmark to depth mapping are unit tested only. The Canvas2D occluder (face oval, head proxy ellipse `OCCLUDE_CRANIUM_*`, brim split) is the fallback when WebGL2 setup fails, on context loss and in low power, and is also untested on real heads.
  - Mask clip of the collar and ribcage on hair and arms (one person mask: an arm in front of the torso is not separated).
  - 30 fps on a mid-range Android phone with the new schedule. A target, not a measurement.
- Frame rate: 24+ fps on a mid-range Android phone at 720p is not measured for Air doodle, Face paint, More costumes, Spooky fx or the Photo booth. This is why they are off by default.
- Alignment of face paint and the new costume art on a real face, and mirrored orientation.
- Pinch and fist thresholds, and expression thresholds (blink, mouth open, brows, smile, wave) on real tracking data.
- All audio: the three voices, no feedback with headphones on, processed voice and sfx in the clip, mic release, Safari AudioContext.
- Photo booth countdown on a phone and the Share sheet on iOS Safari and Android Chrome.
- Runway timing, a real video file through the pipeline, onboarding keyboard use, Safari video autoplay.
- PWA offline reload, install prompt and maskable icon, camera flip, camera deny and retry, tab hidden, forced WebGL context loss, the low power badge, reduced motion in OS settings.
- Lens quality (all of it is new and was built in a sandbox with no GPU, WebGL, camera or phone):
  - The shader look on a real phone: cel bands, ink width, wobble, skin tone, paper grain and vignette at Low, Medium and Strong, and the tuned numbers (strong = 3 bands, low and medium = 4, ink 2, 3 and 3.5 css px).
  - A steady 30 fps on a mid-range Android phone, and how the resolution governor (1, 0.875, 0.75) behaves there.
  - 1280x720 negotiation and the 960x540 and 640x480 fallbacks on a real camera.
  - MediaPipe still runs on the main thread. It is staggered (face, then segmenter, hand, pose, each in its own task) and the hand, pose and segmenter models load lazily, but a worker is not attempted. Whether Start mirror stays responsive and what the GPU delegate costs on a phone is unmeasured.
  - Sticker perspective: how it feels and looks (per slice triangles, seams), the assumed axis signs of the MediaPipe face matrix (flip in `src/lens/head-pose.ts` if yaw is inverted), `HEAD_PITCH_NEUTRAL_T` 0.45 and `HEAD_PITCH_GAIN` 1.6 for the landmark fallback, and the tuned One Euro numbers (`ACCESSORY_MIN_CUTOFF` 1.4, `ACCESSORY_BETA` 0.04, head 1.2 and 0.02).
  - Cost of tilted stickers (20 clipped draws each per frame, no cache or slice reduction yet), possible doubled alpha on translucent sprite edges where slices overlap, and band edge shimmer in dim light (the band edge has a minimum softness of 0.01 luma). Read yaw and pitch in the `?debug=1` badge to check the head pose signs.
  - The bottom dock, safe-area insets, `dvh` and the bottom sheet onboarding on small screens, and the selfie mirror with a real raised right hand (the mapping and the stylesheet are unit tested).
- Lens polish v3 (also all built without a GPU, camera or phone):
  - Eye and mouth preserve shader look (raw pixels inside the eye and mouth ellipses, edge feather 0.25), the thin eye outline, and the weaker smoothing on the face oval.
  - Dark tone preserve (`LENS_DARK_LUMA` 0.19, `LENS_DARK_MUL` 0.3), the lighter paper grain, and the 3 px mask feather with no white halo against a bright wall.
  - Full screen on Android Chrome: `object-fit: cover` crop, safe-area insets, the slim dock, the More sheet focus, the swipe carousel feel, and the auto low power toast (under 15 fps for 5 s). The puppet canvas is still letterboxed.
  - 30 fps on a mid-range Android phone is a target, not a measurement. Nothing here was timed on a device. The new schedule (face every frame, segmenter every 2nd frame, pose only for the collar or ribcage, hands only with Air doodle or the wave trigger, and no segmenter in Clean unless a collar or ribcage is worn), the 28 fps drop point and the 720 px long side cap are unit tested as logic only. The 9 fps puppet and booth figure was reported by the user and the effect of pose on alternate frames and the `DetectGate` rest in puppet mode is unmeasured. Booth runs on the lens path, so it gets the lens schedule.
  - Skeleton ribcage fit on a moving body (pose indices 11, 12, 23, 24, hips estimated when out of frame), the pumpkin head frame while the head turns, and the costume switch fade, pop and poof timing.
- That the Kiro hooks in `.kiro/hooks/` fire on save inside Kiro.

</details>

## Built with Kiro
All app code was written by Kiro from specs: **13 specs** in `.kiro/specs/`, **4 steering docs** in `.kiro/steering/` and **5 hooks** in `.kiro/hooks/`.

- **Spec-driven:** `.kiro/specs/doodle-mirror/` (requirements, design, tasks) was the plan. Kiro implemented its 8 tasks in order, one commit per task, ticking the box in `tasks.md` as each finished. The items under "Cut for the deadline" (haunt voice, mic mouth fallback, smear transition) were left out on purpose.
- **Steering:** `product.md`, `tech.md`, `structure.md` and `animation.md` set the rules the code follows: one complete pose drawing at a time (no limb rotation, no puppet joints), art read only through `assets/manifest.json`, everything on device, every tunable number in `src/config.ts`.
- **Hooks:** `lint-and-test.json` runs lint and tests after each task; `validate-manifest.json` re-checks the asset manifest when it changes; `test-on-save.json` runs the tests when a file in `src/` is saved; `check-lens.json` runs `npm run check:lens` (`scripts/check-lens.mjs`) when `lens.json` or a lens PNG is saved; `readme-features.json` runs `npm run readme:features` (`scripts/gen-readme-features.mjs`) to rewrite the feature list above when a spec's `requirements.md` is saved.
- **Usage log:** `.kiro/KIRO_USAGE.md` lists per feature the spec, steering, hooks, commit and what is untested on device, and says where the repository cannot show what a human tuned.
- **Fixtures instead of guessing:** the pose classifier is tested with synthetic landmark fixtures in `tests/fixtures/poses/`, one per pose, and each must score its own pose highest.

## Privacy
- **Everything runs on your device.** Face, hand and pose tracking use MediaPipe Tasks Vision in the browser (WebAssembly/WebGL).
- Video, audio and recordings never leave your computer. There is no server, no analytics and no account.
- Model files are served from this site itself; the app makes no third-party requests.
- Clips are saved only when you click download.

## How the lens works
1. **Camera:** the browser asks for 1280x720 at 30 fps, only after you tap Start mirror.
2. **Track:** MediaPipe Face Landmarker finds 478 face points; the selfie segmenter cuts you out when a costume needs the haunted background, and pose runs only for the collar and ribcage.
3. **Place:** each costume piece is anchored to face landmarks, turned with your head and smoothed with a One Euro filter so it does not jitter.
4. **Draw:** WebGL2 draws the camera picture with light skin smoothing and a colour grade per costume, then the paint, stickers and effects on top.
5. **Record:** MediaRecorder saves the lens output (never the raw camera) with your voice or a monster voice.

## How puppet mode works
1. **Track:** MediaPipe Face, Hand and Pose Landmarkers read the webcam frame.
2. **Understand:** landmarks become normalised features (arm angles, wrist height, finger states).
3. **Choose a pose:** a scorer rates all 8 drawn poses; hysteresis and a minimum hold stop flicker.
4. **Draw:** the chosen drawing lands on the beat with an eased squash-and-settle, plus breathing and sway on the whole drawing.
5. **Face:** eye-aspect ratio picks open/half/closed eyes; face blendshapes pick the mouth (A, E, O, M, smile, laugh).
6. **Costume:** each skin is a full pose pack plus face patches, described in `assets/manifest.json`.
7. **Scene and clip:** fog, bats, candle flicker and moon over a haunted background; MediaRecorder captures the 1080x1920 stage with mic audio, optionally through a WebAudio "haunt" voice.

Stack: Vite, TypeScript, Canvas2D, MediaPipe Tasks Vision, WebAudio, MediaRecorder. Static deploy on GitHub Pages (a push to `main` deploys).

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
| `npm test` | Vitest unit tests (manifest, classifier, hysteresis, eyes, visemes, transitions, recorder helpers, rig solver, lens math, accessory placement, lens.json, and more per feature) |
| `npm run check:lens` | Checks `assets/lens/lens.json` against the PNG files (sizes, anchors, skins, paints) |
| `npm run readme:features` | Rewrites the feature list in this README from `.kiro/specs/*/requirements.md` (`-- --check` only verifies) |

Controls: keys `1` `2` `3` switch costume, `P` toggles Puppet mode, `R` records (30 s max, WebM or MP4 with mic audio; the lens canvas size in lens mode, 1080x1920 in puppet mode), `C` shows the camera picture-in-picture, `D` shows the debug overlay (landmarks, pose scores, EAR, viseme).

Deploy: a push to `main` builds and publishes the site to GitHub Pages (`.github/workflows/pages.yml`). `vercel.json` is also set up for a static Vercel deploy (`npm run build`, output `dist/`). It also sends a `connect-src 'self'` Content-Security-Policy, so the browser blocks any request that is not to this site.

<details>
<summary><b>Technical deep dive: Doodle Lens, Puppet rig and pose mode</b></summary>

## Doodle Lens (default)
A Snapchat-lens style mode: your live camera is the animation, so every gesture and expression is 1:1.

- **Clean look (default)** (`src/render/lens.ts`, `src/lens/color-lut.ts`): real camera pixels with light skin smoothing on the face (eyes, brows and lips kept sharp), a colour grade per costume (vampire cool red, ghost cool blue, witch purple, pumpkin warm orange, others neutral), a slight vignette and bloom. No ink, bands, wobble or grain. The camera asks for 1280x720 first. The collar and ribcage are clipped to the person mask, and head pieces use a filtered face matrix and a draw order that hides the back of a hat behind the head. See `.kiro/specs/snap-quality/`.
- **Cartoon look** (`src/render/lens.ts`, WebGL2), selected with Low, Medium or Strong: a small edge-preserving blur removes sensor noise, then each colour is cel shaded into flat tone bands (3 on Strong, 4 on Low and Medium) with a saturated palette. Skin is detected and kept warm with a brighter darkest band, and near black hair stays dark. Thick black ink outlines (2, 3 and 3.5 css px for Low, Medium, Strong) follow the face, eyes, lips, hair and the body silhouette from the person mask, and they wobble: the line field changes 4 times a second (boil). It is never a blurred photo, even on Low.
- **Face ink** (`src/lens/face-ink.ts`, `src/render/face-ink-draw.ts`): extra hand-drawn strokes for the eyebrows, eye outlines, nose line, lip line and jaw line are drawn from the face landmarks (One Euro smoothed, same wobble), so the face still looks drawn in bad light. They fade with the face.
- **Paper:** a paper grain and a soft vignette overlay is rendered once per canvas size and look, then drawn over the finished frame. Your Air doodle strokes and fx stay on top of it.
- **Look control:** the **Look: Clean | Low | Medium | Strong** buttons in the bottom dock, or `?look=clean|low|medium|strong`. The choice is remembered. Default Clean.
- **Sharp and sized for the screen:** the camera asks for 1280x720, then 960x540, then 640x480, at 30 fps. The canvas backing size follows `devicePixelRatio` capped at 2, the long side is at most 1280 (`LENS_MAX_SIDE`), and the picture is fitted into the area above the bottom dock so the dock never covers your face.
- **Background:** the MediaPipe multiclass selfie segmenter (`selfie_multiclass_256x256.tflite`, self-hosted) cuts you out and `assets/bg/haunted.png` goes behind you. The mask edge is feathered.
- **Costumes** (`assets/lens/lens.json`, `src/lens/accessories.ts`) are placed from the 478 face landmarks and smoothed with a One Euro filter, and fade out when no face is found:
  - Fangs hang from the upper lip and show only while `jawOpen` is above 0.15 (they peek out when you talk), at 1.15 x the mouth width.
  - The vampire collar sits under the chin, 2.4 x shoulder width when both shoulders are visible, else 3.2 x face width. It is drawn over your body and under your face (the face oval of the person layer is redrawn on top of it).
  - The ghost hood is scaled so its face oval is 1.15 x your face width and centred on your face oval.
  - Hair clips sit above your screen-left temple at 0.35 x face width. All pieces rotate with the roll of your eye line.
  - Stickers turn with your head: yaw and pitch come from the face transformation matrix (landmark fallback) and hats, hood, horns, clips and the collar are drawn in perspective, as 10 vertical slices of two triangles each, once the head is turned more than 1.5 degrees. Hats also shift with the turning skull. Fangs anchor to upper lip landmarks and scale with the mouth width. Placement is tuned for low jitter (`ACCESSORY_MIN_CUTOFF` 1.4, `ACCESSORY_BETA` 0.04). When the face is lost the stickers hold for 150 ms, then fade out over 250 ms.
  - Layer order: background, doodled person, collar, face oval of the person, face ink, everything else, then the paper overlay.
- **Outfit buttons and the fog poof** change the accessory set (default: tulip clip, vampire: collar, fangs, bat clip, ghost: hood, ghost clip).
- **Puppet** button (or `P`) switches to the puppet rig and back. The costume stays in sync.
- **Recording** captures the lens composite (never the raw webcam image) in lens mode and the rig stage in puppet mode.
- **Smooth on a phone:** in lens mode the face runs every frame, pose only when a costume needs shoulders (the vampire collar), hands only when Air doodle or the wave trigger is on, and the segmenter at most every 2nd frame with the last mask reused. Hand, pose and segmenter models are created lazily, one per task, so Start mirror does not freeze the page, and detection is staggered so a pending render can run between models. MediaPipe still runs on the main thread (no worker yet). Detection is skipped while one is running or after one took longer than 40 ms.
- **Frame rate governors:** segmentation runs every 2nd frame at most (every 2nd frame is the floor in lens mode, low power adds more). A resolution governor steps the output scale 1, 0.875, 0.75 (never below 0.75, so it stays sharp) when the smoothed rate is under 28 fps for 60 frames (target 30), and back up above 50 fps after 240 frames. While it is under full scale the internal long side is also capped at 720 px (`LENS_RES_CAP_SIDE`); the canvas still covers the full screen through CSS. Pose runs only for the collar and the skeleton ribcage (body anchors 11, 12, 23, 24), hands only with Air doodle (or the wave trigger), and in puppet mode pose runs every 2nd frame on the frames the hand pass skips, behind the same `DetectGate` as the lens. The existing segment and low power governors (24 and 45 fps) stay. See `LENS_*` in `src/config.ts`.
- **FPS counter:** add `?debug=1` for a small badge with render fps, detect fps, resolution scale, output size, delegate, look, colour grade and the models scheduled. It does not need the D panel.
- **Bottom dock and text:** costume, look and feature buttons sit in one bottom dock that is visible as soon as the mirror runs. Status and error text is 18px bold on a dark pill (contrast at least 7:1). Onboarding is a bottom sheet that leaves your face visible.
- **Debug sliders:** press `D` for the debug panel. The Doodle lens group has live sliders for the look (bands, saturation, ink width, ink strength, wobble, grain, vignette, skin warmth) and edge feather.
- **Models:** face, hand and pose landmarkers plus the selfie segmenter, all fetched by `npm run fetch-models` and served from this site.
- **Air doodle** (off by default): the **Air doodle** button, or `?air=1` in the URL (`?air=0` forces it off), lets you draw in the air in lens mode. Pinch your thumb and index finger to put the pen down (the index fingertip draws), open your hand to lift it. Strokes use the same dark ink as the lens lines with a slight wobble, in 5 spooky colours (pumpkin, slime, witch, blood, ghost) and an ink or glow brush. Hold a fist for 1 second to clear. Strokes fade 8 seconds after you lift the pen unless **Keep** is on. They are drawn on the lens output, so recorded clips include them. It reuses the hand landmarker and adds no model. It stays off by default until it is measured at 24+ fps on a mid-range Android phone. See `.kiro/specs/air-doodle/` and `AIR_*` in `src/config.ts`.
- **Spooky fx** (off by default): the **Spooky fx** button, or `?fx=1` (`?fx=0` forces off), turns face and hand moves into doodle effects in lens mode. Blink both eyes: bats flap out from behind your head. Open your mouth wide (`jawOpen` above 0.5): a ghostly breath puff. Raise your eyebrows: your hat or hood bounces. Smile: candy-corn sparkles. Wave a hand side to side: the next costume (not while pinching, so it cannot clash with the Air doodle pen). At most 40 sprites are alive, and the fps governor lowers that to 16 when it drops to every 2nd segmentation frame. The sprites load the first time it is switched on, there is no new model, and the effects appear in recorded clips. Off by default until it is measured at 24+ fps on a mid-range Android phone. Sprites come from `node scripts/gen-fx.mjs`. See `.kiro/specs/triggers/` and `FX_*` in `src/config.ts`.
- **Photo booth** (off by default): the **Photo booth** button, or `?booth=1` (`?booth=0` forces off), adds a **Shutter** (key B), **Burst x4**, **Save photo** and **Share**. A 3, 2, 1 countdown (a DOM overlay, so not in the picture) captures the lens output, with Air doodle strokes and fx, into a spooky frame captioned `Doodle Mirror · Kiroween 2026` plus the costume name. Burst stacks 4 shots into one strip. Save downloads a PNG. Share shows only where `navigator.canShare({ files })` accepts the file. Lens mode only, no new model or asset. See `.kiro/specs/photo-booth/` and `BOOTH_*` in `src/config.ts`.
- **Judge modes** (all off by default): **Runway** (button or `?runway=1`) runs a 30 second auto show of every costume with a fog poof and a title card each; any key or tap stops it. **Use a video file** (start screen button, or `?src=path/to/clip.mp4`, same origin or relative to the app base only) runs a local video through the full pipeline instead of the camera, mirrored exactly like the camera. First run shows 3 onboarding cards (allow camera, pick a costume, pinch to doodle); `?onboarding=0` skips them. See `.kiro/specs/judge-modes/` and `RUNWAY_*` in `src/config.ts`.
- **Polish and robustness**: installable PWA (manifest, icons from `scripts/gen-icons.mjs`, service worker in production builds: page network-first, models, wasm and art cache-first and cached on first fetch, so it works offline after one visit). **Low power** (toggle or `?lowpower=1`, off by default): under 20 fps it updates the cut-out and face paint every 2nd frame and shows a badge, until above 26 fps; it extends the existing fps governor (24/45 fps) and does not replace it. Friendly camera errors with Try again and Use a video file, pause while the tab is hidden, full lens rebuild after a WebGL context loss, and a Flip camera button (back camera is not mirrored). Buttons are labelled, focus is visible, and `prefers-reduced-motion` turns off particles, hat bounce, moon pulse and the runway card fade, and makes the poof a short fade. See `.kiro/specs/polish/`. Not tested on a device yet: see the last task there.
- **Monster voice** (off by default): the **Monster voice** button, or `?voice=vampire|ghost|monster` (`?voice=off` forces off), changes your voice in recordings: Vampire (pitch down, slight reverb), Ghost (pitch up, echo), Monster (deep, distortion). The recorder muxes the changed audio with the lens video. **I am wearing headphones** lets you hear the changed voice live; it is never on by default and needs that explicit confirmation because speakers would feed back into the mic. **Sound fx** (`?sfx=1`) adds synthesised poof (costume switch), bats (blink) and sparkle (smile), heard live and included in recordings. No audio files, no AudioWorklet. The audio graph has not been tried on a real device yet. See `.kiro/specs/monster-voice/` and `VOICE_*` in `src/config.ts`.
- **More costumes** (off by default): the **More costumes** button, or `?costumes=1` (`?costumes=0` forces it off), adds Witch (hat, broom clip, green paint), Pumpkin (stem, pumpkin paint), Skeleton (bone collar, skeleton paint), Mummy (wrap that follows the face oval, forehead bandage) and Devil (horns, tail clip on the right, red paint) to the outfit bar, which scrolls sideways. Picking one selects its paint in the Face paint picker; the paint shows only while **Face paint** is on. These costumes are Doodle Lens only: in Puppet mode they show the default puppet skin. Art comes from `node scripts/gen-costumes.mjs`. It stays off by default until measured at 24+ fps on a mid-range Android phone. See `.kiro/specs/costumes/`.
- **Face paint** (off by default): the **Face paint** button, or `?paint=1` (or `?paint=<id>`, for example `?paint=ghost`; `?paint=0` forces it off), paints your face in lens mode. Pick skeleton, vampire, ghost, pumpkin, sugar skull, witch green or devil red and set the opacity with the slider. The texture is mapped onto the 468 point face mesh with MediaPipe's canonical UVs, drawn over the doodle and under the costume pieces. It is blended with soft light (or multiply, `CONFIG.PAINT_BLEND`) plus a weaker plain pass (`PAINT_SOLID_SHARE`), so skin texture shows through; the formulas are in `src/lens/paint-blend.ts`. `?uvdebug=1` shows the UV grid on the face to check the mapping. Eyes and the mouth opening are cut out, so blinks and speech stay real. It adds no model and loads its PNG on first use. It stays off by default until it is measured at 24+ fps on a mid-range Android phone. The textures come from `node scripts/gen-paint.mjs`, the mesh data from `node scripts/gen-face-mesh.mjs`. See `.kiro/specs/face-paint/` and `PAINT_*` in `src/config.ts`.
- If WebGL2 or the lens art is unavailable, the app starts in Puppet mode. Set `LENS_MODE: false` in `src/config.ts` to start there on purpose.

## Puppet mode: rig
Puppet mode is a live 1:1 mirror. The character is cut into a body, two arms and two sleeve overlays (`assets/rig/`, described by `assets/rig/rig.json`). Each arm is a textured mesh skinned to two bones (shoulder to elbow, elbow to wrist) with an 80 px smoothstep blend around the elbow, so it bends in one smooth curve with no visible joint.

- Arm angles come from MediaPipe pose landmarks every frame, mirrored like a selfie (your right hand moves the arm on the right of the screen), smoothed with a One Euro filter (min cutoff 1.0, beta 0.02). A bone whose elbow or wrist is not visible eases back to rest over 300 ms.
- The body leans up to 8 degrees with your shoulder line (pivot at the feet) and bobs with your shoulder height. If your shoulders are out of frame (close-up selfie) the arms rest and only the face drives.
- The face is continuous: the mouth opens with `jawOpen`, switches to O for `mouthFunnel` above 0.45 and to a smile for `mouthSmile` above 0.45, and each eye blinks on its own.
- All three skins work in puppet mode, with the same outfit buttons and fog poof. Arms are drawn with WebGL; if WebGL or the rig art cannot load, the app falls back to the pose mode below.
- Set `RIG_MODE: false` in `src/config.ts` to use the original pose mode. Its code (`src/pose`, `src/tracking/features.ts`, `src/render/character.ts`) is kept.

## Pose mode (legacy)
Pose mode was the first version. Most webcam avatars are puppets: stretchy limbs and visible joints that wobble with every tracking glitch. Doodle Mirror animates **pose first**, the way hand-drawn cartoons are made. Every frame is a complete drawing. Your body only *chooses* which drawing to show (idle, wave, point, thumbs up, hands up, open arms, facepalm, dab), and a calm state machine switches between them with a little squash-and-settle. Eyes and mouth are drawn patches on top, so the doodle still blinks and lip-syncs live.

</details>

## Art
All character art is Swapnil's doodle character (bold black outlines, big round eyes, pink tulip, hot pink + sunny yellow). Doodle Lens costume pieces live in `assets/lens/` (read through `lens.json`) and the background in `assets/bg/haunted.png`. Poses and face patches live in `assets/skins/<skin>/`, all on one canvas size and floor line. Rig cut-outs live in `assets/rig/` (`<skin>_body.png`, `<skin>_armL/R.png`, `<skin>_sleeveL/R.png`, `rig.json`).

| Skin | Poses | Eye patches | Mouth patches |
|---|---|---|---|
| Doodle Swapnil (default) | 8 | open, half, closed | A, E, O, M, smile, laugh |
| Vampire | 8 | open, half, closed | A, E, O, M, smile, laugh (with fangs) |
| Ghost | 8 | open, half, closed | A, E, O, M, smile, laugh |

The art was prepared before the build (AI-assisted drawings of Swapnil's own doodle character from her brand references, keyed, normalised to one floor line and scale, face patches cut from one neutral head per skin). The app code is written in Kiro from the spec.

## Credits
- Doodle character, costume art and idea: Swapnil Agrawal.
- Face, hand, pose and segmentation models: Google MediaPipe Tasks Vision (Apache 2.0).
- The face in the README images and the demo video is a free stock clip from Pexels (Pexels license), run through the live app with a fake camera.

## License
MIT © 2026 Swapnil Agrawal. See [LICENSE](LICENSE).
