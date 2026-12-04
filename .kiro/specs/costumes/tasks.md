# Extra costumes: tasks

- [x] 1. `HAT_*` and `FOREHEAD_*` tunables in `src/config.ts`.
- [x] 2. Shared art helpers `scripts/lib/doodle-svg.mjs`; `gen-paint.mjs` uses them and adds witch and devil paints.
- [x] 3. `scripts/gen-costumes.mjs`: 8 PNGs and lens.json items, skins, paints.
- [x] 4. Pure logic in `src/lens/accessories.ts` and `src/lens/costumes.ts` with tests.
- [x] 5. Lazy sprite loading in `src/render/costumes.ts`.
- [x] 6. UI: `ui/costume-controls.ts`, scrolling outfit bar, `?costumes=` flag, default off.
- [x] 7. Costume paint auto-select, puppet fallback to the default skin, poof on every switch.
- [x] 8. README and steering updated.
- [ ] 9. Device check: art alignment on a real face, 24+ fps on mid-range Android at 720p, then consider default on.
