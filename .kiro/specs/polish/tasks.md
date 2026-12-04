# Polish and robustness: tasks

- [x] 1. Tunables `LOWPOWER_*`, `SW_CACHE_PREFIX`, `POOF_REDUCED_*` in `src/config.ts`.
- [x] 2. Pure modules with tests: `tracking/low-power`, `camera/facing`, `camera/errors`, `util/motion`, `pwa/strategy`; `copyMirrored` mirror flag.
- [x] 3. PWA: `public/manifest.webmanifest`, `scripts/gen-icons.mjs` and `public/icons/`, `src/pwa/sw.ts` built by `vite.config.ts`, `src/pwa/register.ts`, `index.html` links (relative paths).
- [x] 4. Lens: `mirror` flag (shader uniform, paint UVs), complete the context loss rebuild.
- [x] 5. UI: Flip camera button, Low power toggle and badge, Try again button, focus-visible, reduced motion wiring.
- [x] 6. `main.ts`: low power, paint cache, visibility, camera switch, error messages.
- [x] 7. README and steering updated.
- [ ] 8. Device check (not possible in the sandbox): offline reload on a phone, install prompt and maskable icon, camera flip on a phone (mirroring of picture, mask, accessories, face paint), deny and retry flow, hiding and showing the tab, forcing a context loss (`WEBGL_lose_context`), low-power badge on a slow device, reduced motion in OS settings.
