# Polish and robustness: requirements

1. **PWA.** The app has a web manifest (name, theme colours, 192, 512 and maskable icons) and a service worker so it opens offline after one visit. All URLs work under the GitHub Pages base `/doodle-mirror/` (`import.meta.env.BASE_URL`).
2. **Offline cache.** Models, wasm and art are cached cache-first, stored the first time they are fetched (they are tens of MB, so they are not precached). The page is network-first with the cache as fallback. Old caches are deleted on activate. The worker registers in production builds only, not in dev and not for `?src=` runs.
3. **Low-power mode.** Below 20 fps the app updates segmentation and face paint on every 2nd frame and shows a small badge. It ends only above 26 fps. Off by default (`?lowpower=1` or the Low power toggle). The existing fps governor stays unchanged.
4. **Camera denied.** A friendly message by cause (blocked, in use, none found, not https) with a Try again button and the Use a video file fallback.
5. **Tab hidden.** Rendering, tracking and segmentation pause while the tab is hidden and resume cleanly. Runway and the photo booth stop.
6. **WebGL context loss.** On restore the lens rebuilds its shader programs, textures, buffers, render targets, background and face paint. Until then the puppet shows.
7. **Front/back camera.** A Flip camera button (shown with 2 or more cameras) switches with `facingMode` and falls back to cycling `deviceId`. The selfie mirror applies to the front camera and video files only; the back camera is not mirrored (picture and landmarks).
8. **Accessibility.** Every button has an `aria-label`, toggles have `aria-pressed`, focus is visible, and `prefers-reduced-motion` disables particles, the hat bounce, the moon pulse and the runway card fade, and turns the poof into a short fade.
9. Current Lens mode behaves as before with the new options off, on a front camera.
