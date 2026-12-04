# Polish and robustness: design

## Pure, tested logic
- `src/tracking/low-power.ts` `LowPower`: smoothed frame time, enters under `LOWPOWER_ENTER_FPS` (20), leaves over `LOWPOWER_EXIT_FPS` (26), minimum dwell `LOWPOWER_DWELL_FRAMES`. `paintNow()` is true every frame normally and every 2nd frame while active.
- `src/camera/facing.ts`: `toggleFacing`, `shouldMirror(facing, source)`, `resolveFacing`, `videoConstraints`, `nextDeviceId`, `canSwitchCamera`.
- `src/camera/errors.ts`: `classifyCameraError(name, secure)` and `cameraMessage(kind, fromFile)`.
- `src/util/motion.ts`: `motionPolicy(reduced)`, `cardOpacity`, `poofLook`.
- `src/pwa/strategy.ts`: cache names, stale cache list, `strategyFor`, `isCacheable`, `precacheLists`.

## Relation to the fps governor
`SegmentGovernor` is untouched. It works from the render loop frame time: under 24 fps (`LENS_MIN_FPS`) segmentation runs every 2nd frame and the shader passes use `LENS_SCALE_LOW`; it recovers above 45 fps. `LowPower` watches the same frame time but reacts later (under 20) and adds: face paint every 2nd frame (the last paint frame is redrawn from a cache canvas on skipped frames, so it does not flicker), `Segmenter.forceHalf` (segmentation every 2nd frame even if the governor has not stepped down) and the badge. The two have different exit points (45 and 26) and each has its own dwell, so neither flip-flops. With the toggle off, none of this runs.

## Mirroring
The mirror was hard coded in three places: the smoothing shader (`cam()`), the mask lookup in the compose shader, and `copyMirrored` for landmarks (plus the face paint UVs). All now follow one flag: `LensRenderer.mirror` (uniform `u_mirror`, paint UVs rebuilt on change) and `Tracker.mirror`. `main.ts applyMirror()` sets both from `shouldMirror(facing, source)`. The facing comes from the running track's `facingMode`, falling back to what was requested.

## Service worker
`src/pwa/sw.ts` is bundled to `dist/sw.js` by the `serviceWorker` plugin in `vite.config.ts` (a nested `vite build` in `closeBundle`, after the art and `public/` are in `dist`). The build bakes in the cache version (hash of all small built files), the install list (page, manifest, icons, bundle, art manifests, background) and the art list. Art not in the install list is fetched when the page posts `precache-assets` after registering. Models and wasm are cached lazily on first fetch. Responses other than a full 200 are never stored (range requests bypass the worker). Scope is `BASE_URL`; registration is in `src/pwa/register.ts`.

## Context loss
`LensRenderer.handleLost` drops every GL handle and the mask; `handleRestored` runs `initGl` (programs, VAO, buffers, textures), re-uploads the background, rebuilds the paint objects and texture, and clears `prepared` so the next `prepare` rebuilds the render targets. `main.ts` resets `lastVideoTime` so that next frame runs the passes, and drops the paint cache.

## Hidden tab
`visibilitychange` sets `hiddenTab`: the video frame callback returns early, the render loop stops requesting frames (`schedule()` resumes it), Runway and the booth stop, a video file pauses. On show the timing state (render ms, particle clock, low-power average) is reset.

## Camera errors
`startCamera` throws `CameraFailure(kind)`. The start screen shows `cameraMessage` plus Try again (not for an insecure page) next to Use a video file. A video that failed to play is dropped so the retry uses the camera.
