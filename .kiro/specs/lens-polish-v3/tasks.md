# Lens polish v3: tasks

- [x] 1. Eyes and face: raw pixels in eyes and mouth, weaker smoothing on the face oval, thin eye outline (`lens/face-regions`, `render/lens-math`, `render/lens`, `config.ts`).
- [x] 2. Colours: dark multiplier step (`toeGain`), light grain flecks weaker (`grainAlpha`), mask edge `maskEdge` eroded and feathered 3 px, Medium default look with `smoothRadius` 1 (was 1.5 fixed) (`render/lens-math`, `render/lens`, `lens/intensity`, `config.ts`). Untested on device: real hair, halo against a white wall, clothes smear.
- [x] 3. Full screen: lens canvas fills the viewport (`ui/layout` `coverRect`, CSS `object-fit: cover`), slim dock with costume carousel, record and a More bottom sheet (`ui/controls`), low power only after 5 s under 15 fps with a toast (`tracking/low-power-watch`, `ui/toast`). Untested on device: real layout on Android Chrome, swipe feel, safe-area insets.
- [ ] 4. Item 4.
- [ ] 5. Item 5.
- [ ] 6. Device check (not possible in the sandbox): eyes and mouth look sharp on a real phone, skin texture on the face, region alignment while the head turns.
