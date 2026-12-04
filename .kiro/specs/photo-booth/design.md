# Photo booth: design

## Pure modules (`src/booth/`, no DOM, tested in `tests/booth/`)

- `session.ts`: state machine `idle -> counting -> capture -> (counting | idle)`. `startSession`, `tick`, `countdownValue` (ceil of seconds left), `shotTaken` (next shot of a burst, or finished), `cancel`. Timestamps are passed in.
- `layout.ts`: `frameLayout` (one photo, border, caption band) and `stripLayout` (N photos stacked at the source aspect ratio, gaps, caption band at the bottom). Returns pixel rects.
- `filename.ts`: `boothFilename(kind, costume, date)` and `slug`.
- `share.ts`: `shareMethod(navigator, file)` returns `share` only if `share` and `canShare({ files })` both work, else `download`. `isShareAbort`.

## Wiring (DOM, untested)

- `ui/booth-controls.ts`: toggle, Shutter/Cancel, Burst x4, Save photo, Share, countdown overlay (`.booth-countdown`), key B.
- `render/booth-frame.ts`: `composeBooth` draws the frame, photos, caption and costume name on a canvas, `canvasToPng` wraps `toBlob`.
- `main.ts`: `stepBooth(now)` runs right after `drawLens` in the same task. On capture it copies `lensOut` into a snapshot canvas (so strokes and fx are in, the overlay is not), then composes and encodes after the last shot. The costume name is the manifest label or the extra costume label.
- Tunables are `BOOTH_*` in `src/config.ts`.

## Decisions

- The snapshot uses `drawImage` from the output canvas in the same task as the draw, which avoids the blank frame a deferred `toBlob` can give on a WebGL canvas. Only the composed canvas is encoded.
- Frame is code drawn, so no asset or script is added.
- Booth is lens only. Switching to the puppet or losing the lens cancels a running session.
