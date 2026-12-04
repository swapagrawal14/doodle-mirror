---
inclusion: always
---

# Project structure

```
doodle-mirror/
├─ .kiro/                  steering, specs and hooks (committed; this is how the app was built)
├─ assets/                 hand-drawn art, read via manifest.json (Vite serves it as static)
│  ├─ manifest.json        poses, head anchors, skins, face patch rects
│  ├─ skins/<skin>/poses/<pose>.png        full-body poses, transparent, one shared canvas size
│  ├─ skins/<skin>/face/eyes_<state>.png   eye patches   (open | half | closed)
│  ├─ skins/<skin>/face/mouth_<shape>.png  mouth patches (A | E | O | M | smile | laugh)
│  ├─ lens/                lens.json + costume PNGs for Doodle Lens (fangs, collar, hood, clips, plus the extra witch, pumpkin, skeleton, mummy and devil pieces)
│  └─ bg/                  background plate(s), haunted.png is the lens background
├─ public/models, public/wasm   MediaPipe files fetched by `npm run fetch-models` (gitignored)
├─ src/
│  ├─ main.ts              bootstraps: permissions screen, loads manifest, starts loop
│  ├─ assets/manifest.ts   types + loader + validator for manifest.json
│  ├─ tracking/            tracker.ts (MediaPipe setup + loop), features.ts (landmarks → features), segmenter.ts + segment-governor.ts (person mask, fps governor)
│  ├─ pose/                classifier.ts (features → scores), hysteresis.ts (stable pose state)
│  ├─ face/                eyes.ts (EAR → open/half/closed), visemes.ts (blendshapes/audio → mouth)
│  ├─ rig/                 solver.ts (landmarks → bone angles, lean, bob), mesh.ts (arm skinning), face.ts (mouth/eye mapping), manifest.ts (rig.json)
│  ├─ lens/                accessories.ts (landmarks to costume placement, One Euro smoothing, fang gate), costumes.ts (lens.json parse and extra costume ids, puppet fallback, validation), face-mesh.ts + face-mesh-data.ts (face paint UVs, triangles, holes), paint.ts (paint ids). No DOM.
│  ├─ runway/              Runway show timeline (costume and title card at time t). No DOM.
│  ├─ video/               source.ts (?src= same-origin validation). No DOM.
│  ├─ onboarding/          First-run cards state with injected storage. No DOM.
│  ├─ booth/               Photo booth pure logic (session, layout, filename, share). No DOM.
│  ├─ triggers/            Expression and gesture triggers (blink, level, wave, triggers, particles, emitters, bounce). No DOM.
│  ├─ air/                 Air Doodle logic (pinch.ts, fist.ts, wobble.ts, strokes.ts, pen.ts). No DOM.
│  ├─ render/              fx.ts (trigger particle sprites), booth-frame.ts (photo booth frame drawn in code), air-doodle.ts (Air Doodle strokes on the lens output), lens.ts (default Doodle Lens WebGL2 renderer), lens-math.ts, costumes.ts (loads and draws accessory sprites), stage.ts, rig.ts (puppet rig renderer), character.ts (legacy pose mode), background.ts
│  ├─ audio/               Monster voice: presets, curves, sfx-tables, gating (pure, tested); voice-graph.ts, voice-engine.ts (Web Audio)
│  ├─ record/              recorder.ts
│  ├─ ui/                  controls.ts (outfits, Puppet toggle), air-controls.ts (Air Doodle toggle and pickers), costume-controls.ts (More costumes toggle), fx-controls.ts (Spooky fx toggle), booth-controls.ts (Photo booth toggle, shutter, save, share), voice-controls.ts (Monster voice, headphones, Sound fx), runway-controls.ts (Runway toggle, title card), onboarding.ts (first-run dialog), paint-controls.ts (face paint toggle, picker, opacity), lens-sliders.ts, debug.ts, styles.css
│  └─ util/                easing.ts, math.ts, oneEuro.ts, flags.ts (?flag= URL params plus persisted toggles)
├─ tests/                  Vitest specs mirroring src/
├─ scripts/                fetch-models.mjs, gen-paint.mjs (face paint PNGs), gen-costumes.mjs (extra costume PNGs and lens.json entries), lib/doodle-svg.mjs (shared art helpers), gen-face-mesh.mjs (canonical UV data)
├─ index.html, vite.config.ts, tsconfig.json, eslint.config.js, vercel.json
```

## Conventions
- File names kebab-case or single words; exported types PascalCase; functions camelCase.
- One responsibility per module. DOM and canvas code only in `render/`, `ui/`, `record/`, `audio/`, `main.ts`.
- Pose ids and skin ids are string unions generated from the manifest types: `PoseId = 'idle' | 'wave' | 'point' | 'thumbs_up' | 'hands_up' | 'open_arms' | 'facepalm' | 'dab'`, `SkinId = 'default' | 'vampire' | 'ghost'`. `CostumeId` (lens/costumes.ts) adds the lens only `witch | pumpkin | skeleton | mummy | devil`, which the puppet shows as the default skin.
- Every tunable number (thresholds, hold frames, fade ms) lives in `src/config.ts`, with a comment saying what it does.
- New features sit behind a UI toggle and a `?flag=` param read with `resolveFlag` (`src/util/flags.ts`), default off until measured at 24+ fps on mid-range Android at 720p.
- Tests go in `tests/<same path>.test.ts`.
