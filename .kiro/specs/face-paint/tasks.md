# Face paint: tasks

- [x] 1. `PAINT_*` tunables in `src/config.ts`.
- [x] 2. `scripts/gen-face-mesh.mjs` and `src/lens/face-mesh-data.ts` (UVs, triangles).
- [x] 3. Pure logic `src/lens/face-mesh.ts`, `src/lens/paint.ts` with tests.
- [x] 4. `scripts/gen-paint.mjs` and the 5 PNGs in `assets/lens/paint/`.
- [x] 5. WebGL draw in `src/render/lens.ts`, layering in `main.ts`.
- [x] 6. UI `src/ui/paint-controls.ts`, `?paint=` flag, default off.
- [x] 7. README and steering updated.
- [ ] 8. Device check: alignment, mirrored orientation, 24+ fps on mid-range Android at 720p, then consider default on.
