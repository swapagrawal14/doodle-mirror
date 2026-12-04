# Snap quality: requirements

Doodle Lens looks like a clean, real camera picture by default, with costumes that sit on the face and body like a Snapchat lens.

1. **Clean camera by default.** A fourth Look, Clean, is the default: real camera pixels at 1280x720 or better, light skin smoothing that keeps eyes, brows and lips sharp, a colour grade per costume, a slight vignette and bloom. No ink, cel bands, wobble or paper grain. Low, Medium and Strong stay as optional cartoon looks, and a stored choice still wins.
2. **Face paint on the mesh.** Paint textures use MediaPipe's canonical UVs on the 468 point mesh and blend with soft light or multiply so skin texture shows through. `?uvdebug=1` draws a UV grid on the face to check the mapping. Face paint stays off by default.
3. **Head accessories in 3D.** Hats, horns, hoods and stems follow a One Euro filtered face matrix, and the back of a hat is hidden behind the head by a WebGL2 depth test against the face mesh, with a Canvas2D draw order and oval redraw as fallback.
4. **Body costumes on the body.** The vampire collar and skeleton ribcage are clipped by the person mask, and hair above the neck stays over them. Without a mask they draw as before.
5. **Speed.** Target 30 fps on a mid-range Android phone. The face landmarker runs every frame, the segmenter every 2nd frame (and not at all in Clean without a body costume), pose only for body costumes, hands only for Air doodle or the wave trigger (`?fx=1`, kept as is). `?debug=1` shows fps, look, colour grade and the models scheduled.

Out of scope: changing or enabling any flag that is off by default, and any measurement on a device (see the last task).
