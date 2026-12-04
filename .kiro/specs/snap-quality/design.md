# Snap quality: design

All maths is pure TypeScript that mirrors the shader or Canvas2D code, so it is unit tested without a GPU.

- **Clean look.** `CONFIG.LENS_INTENSITY_PRESETS.clean` sets `clean: 1`. In `render/lens.ts` the compose pass returns early with the raw camera colour, skin smoothing weighted by `skinSmoothWeight` (face oval minus eyes, brows, lips, from `lens/face-regions.ts`), the costume grade (`lens/color-lut.ts`: lift, gamma, gain per channel, no texture, cross fade with `LutFader`), bloom and vignette. `main.ts` skips `drawFaceInk` when `params.clean` is set.
- **Camera.** `ui/camera.ts` asks for 1280x720 first, then falls back as before.
- **Paint.** `lens/face-mesh.ts` and `face-mesh-data.ts` hold the mesh, canonical UVs and eye and mouth holes. `lens/paint-blend.ts` has the soft light and multiply formulas. `lens/uv-debug.ts` builds the grid for `?uvdebug=1`.
- **Head accessories.** `lens/matrix-filter.ts` filters the face matrix (One Euro on translation and scale, sign continuous quaternion). `lens/occlusion.ts` plans the draw order: back pieces, head occluder, front pieces. The occluder is the face oval of the picture drawn so far, clipped and redrawn over back pieces. Real depth testing with the face mesh would need a WebGL pass and was not built.
- **Body clip.** `lens/body-clip.ts` samples the mask on a grid under the item (`clipWeight`), with hysteresis. A clipped item is drawn on an offscreen layer, kept where the person layer has alpha, then the person above the chin line is redrawn over it. Only the collar and torso kinds are clipped. No cape item exists. One person mask cannot separate an arm in front of the torso.
- **Schedule.** `tracking/schedule.ts` `trackerNeeds` returns face (always), segment, pose and hand. In lens mode: `pose` only when a collar or ribcage is worn (`needsBodyAnchors`), `hand` only for Air doodle or the wave trigger, `segment` always except in Clean with no body item. `plan` runs the face every frame and pose on every 2nd frame. The segmenter itself runs every 2nd frame (`LENS_SEGMENT_MIN_INTERVAL` 2) and the last mask is reused. When the segmenter is skipped the lens mask is cleared once, so Clean shows the whole camera frame. The wave trigger needs hands, so `?fx=1` still turns hands on; this is unchanged.
- **Debug badge.** `ui/fps-badge.ts` prints render and detect fps, resolution, delegate, yaw and pitch, look and grade id (`lutId`), and the models (`formatModels`).

## Review v1 changes

- Clean always shows the real room on the composite layer. The mask only clips body items (layer 2), so the picture does not depend on the costume.
- The bilateral base pass is skipped in Clean when there is no face (`needsBasePass`). Bloom taps are off in low power (`LensRenderer.bloom`).
- The head occluder restores the picture inside the face oval and inside a head proxy ellipse (`craniumEllipse`, `OCCLUDE_CRANIUM_*`) so hair and skull hide the back band. A WebGL depth pass was not built: it cannot be verified without a GPU.
- `Segmenter.clear()` runs when Clean drops the mask, so body clipping never reads a stale mask.
- Camera rungs are ideal only again (no `min`), which cannot fail on a portrait phone.
