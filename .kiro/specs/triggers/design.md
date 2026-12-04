# Expression and gesture triggers: design

## Modules (`src/triggers/`, pure, no DOM, tested in `tests/triggers/`)

- `blink.ts` `BlinkDetector`: both `eyeBlinkLeft/Right` above `FX_BLINK_CLOSE`, then both below `FX_BLINK_OPEN`. Fires on reopening if the closed time is within `FX_BLINK_MIN_MS`..`FX_BLINK_MAX_MS`, then a cooldown.
- `level.ts` `LevelTrigger`: rising edge above `on`, re-arms below `off`, with a cooldown. Used for `jawOpen`, brows (`browRaise`: mean of `browInnerUp` and the outer brow mean) and smile (`smileAmount`).
- `wave.ts` `WaveDetector`: ring buffer of (time, x) for the last `FX_WAVE_WINDOW_MS`. Counts direction reversals of at least `FX_WAVE_AMPLITUDE` from the last extreme. `FX_WAVE_REVERSALS` reversals fire, then a cooldown. Cleared while blocked or without a hand. `nextCostume` cycles the order.
- `triggers.ts` `Triggers`: runs all detectors per tracker frame. The wave is blocked while `pinchRatio` is under `FX_WAVE_PINCH_BLOCK` (0.42, the Air Doodle pen off threshold).
- `particles.ts` `ParticlePool`: typed arrays sized 40, no allocation after construction. `cap` limits live particles; lowering it lets live ones expire. `particleCap(interval)` returns 40 or 16.
- `emitters.ts`: bat, puff and sparkle spawn patterns.
- `bounce.ts` `BounceSpring`: damped spring, kicked by raised brows. `bounceShift` turns the offset into a pixel shift along the face up axis, applied to hat and hood kinds at draw time only (the smoothed placement is untouched).

## Wiring (DOM, untested)

- `render/fx.ts` `FxSprites`: lazy loads `assets/lens/fx/*.png` (made by `scripts/gen-fx.mjs`), draws the pool. Bats are drawn between the background and the person (behind the head), the rest after the accessories.
- `ui/fx-controls.ts`: the toggle. `main.ts` `stepFx` runs once per new tracking result inside `drawLens`, and the wave calls `selectSkin(nextCostume(...))` (the extra costumes join the cycle while More costumes is on).
- The cap follows `segmenter.interval` (the existing `SegmentGovernor`). The governor itself is unchanged.

## Decisions

- Natural blinks fire the bats too (cooldown 1.5 s). The cooldown keeps it from becoming constant.
- No new model: blendshapes and hands come from the existing landmarkers.
