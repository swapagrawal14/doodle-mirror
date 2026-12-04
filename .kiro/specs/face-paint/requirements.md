# Face paint: requirements

Paint a texture onto the tracked face in Doodle Lens mode, under the costume accessories and over the doodle shader.

## User stories and acceptance criteria

1. **Paints.** As a user I pick one of 5 paints: skeleton, vampire (pallor with dark eyes), ghost white, pumpkin stripes, sugar skull.
   - 1.1 The textures are drawn in the assets/lens style (thick wobbly ink outline, flat fills, paper grain) and exported to `assets/lens/paint/*.png` by `scripts/gen-paint.mjs`.
   - 1.2 Paint ids are `PAINT_IDS` in `src/lens/paint.ts` and the keys of `assets/lens/paint/paint.json`, so later costume skins can reference them.
2. **Fit.** The texture follows the 468 point face mesh using the MediaPipe canonical face UVs and the face mesh tesselation, so it turns and stretches with the head.
3. **Real eyes and mouth.** The eye and inner lip regions are cut out of the mesh, so blinks and speech show the real doodled camera frame.
4. **Layering.** Paint draws over the doodled person (and the collar's face redraw) and under fangs, hood and hair clips.
5. **Opacity.** An opacity slider (0 to 1, start `PAINT_OPACITY`) changes the paint live.
6. **Mirror aware.** Landmarks arrive mirrored. The paint reads the right way round on the mirrored view (an asymmetric paint is not flipped).
7. **Opt in.** Off by default. The Face paint button, `?paint=1` or `?paint=<id>` (for example `?paint=ghost`) turns it on, `?paint=0` forces it off. The button state is remembered in localStorage. With it off, Doodle Lens is unchanged and the texture is never downloaded.
8. **Performance.** No new model. The GL objects and the PNG load on first use. The fps governor is untouched. Default off until measured at 24+ fps on mid-range Android at 720p.
9. **Scope.** Doodle Lens mode only. Recorded clips include the paint because it is drawn on the lens output.
