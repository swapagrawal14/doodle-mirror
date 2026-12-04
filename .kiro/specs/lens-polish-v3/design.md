# Lens polish v3: design

Item 1 fits four rotated ellipses (right eye, left eye, inner mouth, face oval) to MediaPipe landmark rings each frame in `lens/face-regions.ts`, with no allocation. The weights are pure helpers in `render/lens-math.ts` (`regionWeight`, `preserveWeight`, `faceSmoothScale`, `smoothingScale`) and the compose shader in `render/lens.ts` mirrors them through the `u_reg` uniform.

- Inside an eye or the mouth the shader outputs the raw camera pixel from `u_video` and the ink strength is multiplied by zero.
- Inside the face oval the cel colour is mixed with the raw pixel by `LENS_FACE_SMOOTH`, so skin keeps texture.
- The canvas face ink (`render/face-ink-draw.ts`) only strokes paths, with the eye stroke at `FACE_INK_EYE_WIDTH` (thin).
- Tunables: `LENS_PRESERVE_EYE_GROW`, `LENS_PRESERVE_MOUTH_GROW`, `LENS_PRESERVE_FEATHER`, `LENS_FACE_SMOOTH`, `LENS_FACE_FEATHER` in `config.ts`.
