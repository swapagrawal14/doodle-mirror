# How Kiro was used

This file only states what the repository shows: `git log`, `.kiro/specs/*`, `.kiro/steering/*` and `.kiro/hooks/*`. Where the repository cannot show who decided something, it says so.

## What the history shows

- Commit authors: `Kiro Agent` wrote 28 commits as of `ed27ea9`, including every feature commit below and the review fix `d78b531` ("address doodle lens review"). `swapagrawal14` and `Swapnil Agrawal` wrote the other commits: the scaffolding commit `e3a1e2f` (steering, spec, hooks, README, license), the spec commit `24202a1` ("deadline sprint"), the art commits `31e6593`, `237ce66` and `3643052`, and the pull request merges.
- Every feature P1 to P9 has its own spec folder with `requirements.md`, `design.md` and `tasks.md`, and its own commit. The feature commits also touch `.kiro/steering/structure.md` and `.kiro/steering/tech.md`, and add Vitest tests.
- Hooks: `lint-and-test.json` (after each spec task) and `validate-manifest.json` (on saving `assets/manifest.json`) came with the scaffolding commit. P9 adds `test-on-save.json`, `check-lens.json` and `readme-features.json`. The repository holds no log of hook runs, so how often a hook fired is unknown.
- Every feature spec ends with an unchecked "Device check" task. Nothing in the repository records a device run.

## What a human tuned

The repository cannot separate a human's tuning from the agent's. Git authorship marks only the commits listed above as human. What is evidenced:

- Art: AI-assisted drawings of the doodle character, prepared by Swapnil before the code (README, "Art"). The generator scripts for later art (`gen-costumes.mjs`, `gen-paint.mjs`, `gen-fx.mjs`, `gen-icons.mjs`) were committed by Kiro Agent.
- Threshold changes in later commits, all committed by Kiro Agent, so whether a human asked for them is unknown: `CONFIRM_FRAMES` 6 to 4, `VISEME_ROUND` replaced by `VISEME_FUNNEL_O` 0.45 (`43983f7`); `RIG_VISIBILITY_MIN` 0.5 to 0.3 and a new `RIG_HOLD_MS` 1000 (`0c1117d`); `LENS_RECOVER_FPS` 40 to 45 with the governor measured on the render loop, and new `COLLAR_FACE_CLIP_RX/RY` (`d78b531`).
- No feature P1 to P8 changed its own `src/config.ts` values after its feature commit (`git log 53ebb03..HEAD -- src/config.ts` lists only the feature commits themselves). Thresholds such as `AIR_PINCH_ON` 0.28 and `AIR_PINCH_OFF` 0.42 are therefore the first values Kiro wrote and have not been checked on a device.
- Review files in `.agents/tasks/*/` exist for the Doodle Lens and live rig tasks. Who wrote them is not recorded in them.

## Per feature

| Feature | Spec | Steering touched | Hooks | Commit | Untested on device |
|---|---|---|---|---|---|
| P1 Air Doodle (`?air=1`) | `.kiro/specs/air-doodle/` | `structure.md`, `tech.md` | none specific | `53ebb03` | 24+ fps on mid-range Android, pinch and fist thresholds |
| P2 Face paint (`?paint=`) | `.kiro/specs/face-paint/` | `structure.md`, `tech.md` | none specific | `ff3f21c` | alignment, mirrored orientation, fps |
| P3 More costumes (`?costumes=1`) | `.kiro/specs/costumes/` | `product.md`, `structure.md`, `tech.md` | `check-lens.json` now covers its `lens.json` entries | `4561581` | art alignment on a real face, fps |
| P4 Spooky fx (`?fx=1`) | `.kiro/specs/triggers/` | `structure.md`, `tech.md` | none specific | `a7717d2` | trigger thresholds on real blendshapes, wave on a phone, fps |
| P5 Photo booth (`?booth=1`) | `.kiro/specs/photo-booth/` | `structure.md`, `tech.md` | none specific | `b85e24e` | countdown and capture on a phone, Share sheet on iOS and Android, fps |
| P6 Monster voice and sound fx (`?voice=`, `?sfx=1`) | `.kiro/specs/monster-voice/` | `structure.md`, `tech.md` | none specific | `e52de52` | all audio: voices, headphone feedback, clip audio, mic release, Safari AudioContext |
| P7 Judge modes (`?runway=1`, `?src=`, `?onboarding=0`) | `.kiro/specs/judge-modes/` | `structure.md`, `tech.md` | none specific | `72d874d` | runway timing, a real video file through the pipeline, onboarding keyboard use, Safari video autoplay |
| P8 Polish (`?lowpower=1`, PWA, camera flip) | `.kiro/specs/polish/` | `structure.md`, `tech.md` | none specific | `adfaa0b` | offline reload, install and maskable icon, camera flip, deny and retry, tab hidden, forced context loss, low-power badge, reduced motion |
| Lens quality (`?look=`, `?debug=1`) | `.kiro/specs/lens-quality/` | `product.md`, `structure.md`, `tech.md` | none specific | commits `00b84af` to the docs commit on branch `fix/lens-quality` | shader look on a phone, steady 30 fps on mid-range Android, 1280x720 negotiation, MediaPipe main thread cost, sticker perspective feel and tuned numbers, head pose constants |
| P9 Kiro showcase | `.kiro/specs/kiro-showcase/` | `structure.md`, `tech.md` | adds the three hooks above | the commit that adds this file | that the three hooks fire inside Kiro |

"None specific" means the existing `lint-and-test.json` hook applies to every spec task, and no hook was written for that feature. Whether it ran is not recorded.

## Steering

`product.md`, `tech.md`, `structure.md` and `animation.md` were written in the scaffolding commit `e3a1e2f`. Later commits by Kiro Agent updated `structure.md` and `tech.md` for each feature (module map, the rule that new features sit behind a toggle and a `?flag=` param and default off).
