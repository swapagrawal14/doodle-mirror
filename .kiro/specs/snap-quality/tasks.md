# Snap quality: tasks

- [x] 1. Clean look by default: `clean` preset, shader path, skin smoothing, per-costume LUT, vignette, bloom, 1280x720 camera request (`lens/intensity`, `lens/color-lut`, `lens/face-regions`, `render/lens`, `ui/camera`, `config.ts`).
- [x] 2. Face paint on the mesh: soft light and multiply blend, canonical UV tests, `?uvdebug=1` (`lens/paint-blend`, `lens/uv-debug`, `lens/face-mesh`, `scripts/gen-paint.mjs`).
- [x] 3. Head accessories: One Euro matrix filter and draw order with a Canvas2D head occluder (`lens/matrix-filter`, `lens/occlusion`, `render/costumes`). Review v1 follow-up: WebGL2 depth pass against the face mesh (`render/head-3d`, `lens/head-3d-math`) with the Canvas2D occluder as fallback (context loss, no WebGL2, low power). Axis signs and z scale untested on device.
- [x] 4. Body clip: collar and ribcage clipped by the person mask, hair stays over them (`lens/body-clip`, `main.ts`). No cape item exists.
- [x] 5. Speed and debug: face every frame, segmenter every 2nd frame and skipped in Clean without a body item, pose only for body costumes, hands only for Air doodle or the wave trigger; badge shows fps, look, grade and models (`tracking/schedule`, `ui/fps-badge`, `main.ts`).
- [ ] 6. Device check (not possible in the sandbox): skin smoothing on real skin, LUT colours, paint blend on real faces, 3D head depth pass (axis signs, z scale, ring) with yaw, mask clip on hair and arms, 30 fps on mid-range Android.
