# Air Doodle: design

## Modules
- `src/util/flags.ts` (pure): `resolveFlag(name, search, storage, fallback)` reads `?name=1|0`, then localStorage, then the default. Reusable by later features.
- `src/air/pinch.ts` (pure): `pinchRatio` (scale invariant, aspect corrected) and `PinchDetector` (hysteresis).
- `src/air/fist.ts` (pure): `isFist` (fingertips 8, 12, 16, 20 closer to the wrist than their middle joints 6, 10, 14, 18) and `FistHold` (fires once after the hold time).
- `src/air/wobble.ts` (pure): deterministic value-noise offset by stroke seed and arc length, applied at draw time so stored points stay clean.
- `src/air/strokes.ts` (pure): `StrokeStore` (normalised coordinates, arc length, min point distance, caps) and `strokeAlpha` (fade).
- `src/air/pen.ts` (pure): `AirPen` ties landmarks to the store: One Euro smoothing, pinch, fist, fade pruning.
- `src/render/air-doodle.ts`: Canvas2D drawing of strokes, pen cursor and clear ring.
- `src/ui/air-controls.ts`: toggle, colour swatches, brush and Keep chips, added to the control bar.

## Data flow
`Tracker` already runs the hand landmarker (every 2nd frame, mirrored x). In `drawLens`, after the poof and only when Air Doodle is on, `main.ts` passes hand 0 to `AirPen.update` and calls `drawAirDoodle` on `lensCtx`. The recorder captures `lensOut`, so strokes are recorded.

## Decisions
- Points are stored in normalised frame coordinates, so strokes survive lens resolution changes from the fps governor.
- No new model. The existing hand landmarker is reused, so nothing extra loads when the feature is off or on.
- The hand landmarker result is reused on frames it does not run, so duplicate positions are dropped by the minimum point distance.
- Hand 0 is the pen hand. Choosing a hand by handedness is out of scope.
- Wobble is applied at draw time, so changing the amplitude affects old strokes too.

## Not verifiable here
No camera, GPU or phone is available in the build sandbox. Pinch and fist thresholds and the 24 fps target must be checked on a device.
