# Judge friendly modes: design

- `src/runway/timeline.ts` (pure): `runwayOrder`, `slotSeconds`, `poofTimes`, `cardOpacity`, `runwayFrame(t)` returning the costume, title card text and opacity, progress and `done`. Tunables `RUNWAY_*` in `src/config.ts`.
- `src/video/source.ts` (pure): `resolveSrcParam(search, origin, baseUrl)` returns an absolute same-origin URL or null. `SRC_MAX_LENGTH` in config.
- `src/onboarding/state.ts` (pure): cards, `shouldShowOnboarding(search, storage)`, `markOnboardingDone`, `nextCard`, `prevCard`. Storage is injected (`FlagStorage`).
- `src/ui/runway-controls.ts`, `src/ui/onboarding.ts`, `src/ui/start-screen.ts` (file button and input), `src/ui/camera.ts` (`startVideoFile`): DOM only.
- `main.ts`: the runway loop calls `selectSkin` (same path as the buttons) and does the poof itself for the first look when already wearing it. `begin()` chooses `startVideoFile` or `startCamera`; the rest of the pipeline reads `video` and is unchanged.
- Mirroring: nothing flips the element. The camera feed CSS and the lens shader are the only mirroring, and they apply to both sources.
- Untested here (no camera, GPU, audio): runway on device, video decode and tracking on a real file, focus handling on a real browser.
